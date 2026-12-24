/**
 * What the phone knows of tournaments: each tournament, its participants
 * and its matches, filled from the REST routes (api.ts) and kept current by
 * the gateway's TournamentUpdate, TournamentDelete,
 * TournamentParticipantUpdate, TournamentMatchUpdate and
 * TournamentCommentaryClosing (proposal 0006, "Server integration"). The SDK on npm does not know these events: the
 * client's raw `event` stream is read here, as the interactions store does.
 */
import { useSyncExternalStore } from "react";

import { onSignOut } from "@/lib/signOut";
import { readPerksEvent, resetPerks } from "@/ui/server/perks";

import type { Match, Participant, StandingRow, Tournament, TournamentSettings } from "./types";

const tournaments = new Map<string, Tournament>();
const participants = new Map<string, Map<string, Participant>>();
const matches = new Map<string, Map<string, Match>>();
/** which match belongs to which tournament (a match screen opened by id) */
const matchTournament = new Map<string, string>();
/** servers whose list was fetched once */
const loadedServers = new Set<string>();
/** tournaments a server list brought (only those a newer list may drop; one opened by a link stays) */
const listed = new Set<string>();
/** tournaments the gateway said were deleted (an open page leaves) */
const deleted = new Set<string>();
/** servers whose settings were asked for once (hooks.ts) */
export const askedSettings = new Set<string>();
/** goes up on the gateway's Ready and when the app comes back: screens fetch what they show again */
let refreshTick = 0;
/** tournaments whose participants / matches were fetched once */
const loadedParticipants = new Set<string>();
const loadedMatches = new Set<string>();
/** each server's tournament settings (null: never set, so off) */
const settings = new Map<string, TournamentSettings | null>();
/** the final tables the server sent with the matches (a league's, or one per group; kept when archived) */
const standingRows = new Map<string, StandingRow[][]>();
/** when a free broadcast closes, from TournamentCommentaryClosing (ms) */
const closing = new Map<string, number>();

let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version++;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ----- writes ------------------------------------------------------------------

export function keepTournament(t: Tournament, quiet = false) {
  // a whole tournament replaces the old one (the API leaves removed fields out);
  // only what answers add beside it (counts, Discover's server) carries over
  const old = tournaments.get(t._id);
  const extra: Partial<Tournament> = {};
  for (const key of ["participant_count", "waitlist_count", "server_name", "server_icon", "featured", "viewer"] as const) {
    if (t[key] === undefined && old?.[key] !== undefined) (extra as Record<string, unknown>)[key] = old[key];
  }
  tournaments.set(t._id, { ...t, ...extra });
  if (!quiet) emit();
}

/**
 * A server's whole list as fetched (every page): what a list brought before
 * and this one no longer has (of those statuses) goes; a tournament opened
 * by a link that no list brought stays.
 */
export function keepServerList(serverId: string, list: Tournament[], statuses?: Tournament["status"][]) {
  const now = new Set(list.map((t) => t._id));
  for (const [id, t] of tournaments) {
    if (t.server === serverId && listed.has(id) && !now.has(id) && (!statuses || statuses.includes(t.status))) {
      tournaments.delete(id);
      listed.delete(id);
    }
  }
  for (const t of list) {
    keepTournament(t, true);
    listed.add(t._id);
  }
  loadedServers.add(serverId);
  emit();
}

export function patchTournament(id: string, data: Partial<Tournament>, clear: string[] = []) {
  const known = tournaments.get(id);
  if (!known) return;
  const next = { ...known, ...data } as Record<string, unknown>;
  for (const key of clear) delete next[clearKey(key)];
  tournaments.set(id, next as Tournament);
  emit();
}

/** The API names a cleared field in PascalCase (`AnnounceChannel`) or as the field itself */
function clearKey(key: string): string {
  return /^[A-Z]/.test(key) ? key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase() : key;
}

export function forgetTournament(id: string, wasDeleted = false) {
  if (wasDeleted && tournaments.has(id)) deleted.add(id);
  tournaments.delete(id);
  listed.delete(id);
  standingRows.delete(id);
  closing.delete(id);
  participants.delete(id);
  matches.delete(id);
  emit();
}

export function keepParticipant(p: Participant, quiet = false) {
  let map = participants.get(p.tournament);
  if (!map) participants.set(p.tournament, (map = new Map()));
  const old = map.get(p._id);
  // a whole entry replaces the old one, so a cleared field drops; empty lists are left out
  // (no substitutes or invitations means none any more); answers are left out of gateway events (only
  // lists for organisers carry them), so they are the one thing that stays
  map.set(p._id, { ...p, substitutes: p.substitutes ?? [], invited_substitutes: p.invited_substitutes ?? [], answers: p.answers ?? old?.answers });
  if (!quiet) emit();
}

export function patchParticipant(tournament: string, id: string, data: Partial<Participant>) {
  const known = participants.get(tournament)?.get(id);
  if (!known) return;
  participants.get(tournament)!.set(id, { ...known, ...data });
  emit();
}

export function keepParticipants(tournament: string, list: Participant[], whole: boolean) {
  if (whole) participants.set(tournament, new Map());
  for (const p of list) keepParticipant({ ...p, tournament: p.tournament ?? tournament }, true);
  loadedParticipants.add(tournament);
  emit();
}

export function keepMatch(m: Match, quiet = false) {
  let map = matches.get(m.tournament);
  if (!map) matches.set(m.tournament, (map = new Map()));
  // a new result makes the server's table old: the one worked out here stands in until the next fetch
  const before = map.get(m._id);
  if (m.status === "Done" && JSON.stringify(before?.result ?? null) !== JSON.stringify(m.result ?? null)) standingRows.delete(m.tournament);
  // a whole match replaces the old one: a field it leaves out is cleared (an accepted proposal, a new veto)
  map.set(m._id, { ...m, veto: m.veto ?? [], proposal: m.proposal ?? null, scheduled_at: m.scheduled_at ?? null });
  matchTournament.set(m._id, m.tournament);
  if (!quiet) emit();
}

export function patchMatch(tournament: string | undefined, id: string, data: Partial<Match>) {
  const t = tournament ?? matchTournament.get(id);
  const known = t ? matches.get(t)?.get(id) : undefined;
  if (!t || !known) return;
  matches.get(t)!.set(id, { ...known, ...data });
  emit();
}

export function keepMatches(tournament: string, list: Match[]) {
  matches.set(tournament, new Map());
  for (const m of list) keepMatch({ ...m, tournament: m.tournament ?? tournament }, true);
  loadedMatches.add(tournament);
  emit();
}

/** The server's final tables of a tournament (rows it cannot read are left out) */
export function keepStandings(tournament: string, raw: unknown) {
  const tables = standingsOf(raw);
  if (!tables.length && !standingRows.has(tournament)) return;
  standingRows.set(tournament, tables);
  emit();
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** One row: `{ participant, played, wins, losses, score_for, score_against }` (older names as a fallback) */
function standingRowOf(item: unknown): StandingRow | undefined {
  const o = obj(item);
  const participant = str(o?.participant) ?? str(o?._id) ?? str(o?.id);
  if (!o || !participant) return undefined;
  const scored = num(o.score_for) ?? num(o.scored);
  const conceded = num(o.score_against) ?? num(o.conceded);
  const diff = scored !== undefined && conceded !== undefined ? scored - conceded : (num(o.diff) ?? 0);
  return { participant, played: num(o.played) ?? 0, wins: num(o.wins) ?? 0, losses: num(o.losses) ?? 0, diff };
}

/**
 * `standings` of GET /<t>/matches: a list of tables, one for a league and
 * one per group (index = group). A flat list of rows reads as one table.
 */
export function standingsOf(raw: unknown): StandingRow[][] {
  if (!Array.isArray(raw)) return [];
  const rows = (list: unknown[]) => list.map(standingRowOf).filter((r): r is StandingRow => !!r);
  if (raw.some((t) => Array.isArray(t))) return raw.map((t) => (Array.isArray(t) ? rows(t) : []));
  const one = rows(raw);
  return one.length ? [one] : [];
}

/** A free broadcast will close at `at` (TournamentCommentaryClosing) */
export function keepCommentaryClosing(tournament: string, at: number) {
  closing.set(tournament, at);
  emit();
}

/** A server's settings as the API sent them (`undefined` in an answer: unchanged) */
export function keepSettings(serverId: string, value: TournamentSettings | null) {
  settings.set(serverId, value ? { ...value, referees: value.referees ?? [] } : null);
  emit();
}

export const getSettings = (serverId: string) => settings.get(serverId);

/** The gateway's Ready or the app coming back: lists are fetched again, open screens refetch */
export function refreshTournaments() {
  loadedServers.clear();
  refreshTick++;
  emit();
}

/** Sign-out: forget everything, the settings asked for and the servers' perks */
export function forgetTournamentData() {
  resetTournamentStore();
  askedSettings.clear();
  resetPerks();
}
onSignOut(forgetTournamentData);

/** For tests and sign-out: forget everything */
export function resetTournamentStore() {
  listed.clear();
  deleted.clear();
  settings.clear();
  standingRows.clear();
  closing.clear();
  tournaments.clear();
  participants.clear();
  matches.clear();
  matchTournament.clear();
  loadedServers.clear();
  loadedParticipants.clear();
  loadedMatches.clear();
  emit();
}

// ----- reads -------------------------------------------------------------------

export const getTournament = (id: string) => tournaments.get(id);
export const getParticipants = (tournament: string) => [...(participants.get(tournament)?.values() ?? [])];
export const getMatches = (tournament: string) => [...(matches.get(tournament)?.values() ?? [])];
export const tournamentOfMatch = (id: string) => matchTournament.get(id);

/**
 * Arrays handed to React keep their identity while nothing in them changed
 * (useSyncExternalStore compares snapshots by reference).
 */
const memo = new Map<string, { version: number; value: unknown[] }>();
function stable<T>(key: string, compute: () => T[]): T[] {
  const hit = memo.get(key);
  if (hit && hit.version === version) return hit.value as T[];
  const value = compute();
  const same = hit && hit.value.length === value.length && value.every((v, i) => v === hit.value[i]);
  const kept = same ? (hit.value as T[]) : value;
  memo.set(key, { version, value: kept });
  return kept;
}

function useStore<T>(read: () => T): T {
  return useSyncExternalStore(subscribe, read, read);
}

/** A server's tournament settings: undefined until known, null when never set */
export function useSettings(serverId: string | undefined): TournamentSettings | null | undefined {
  return useStore(() => (serverId ? settings.get(serverId) : undefined));
}

export function useTournament(id: string | undefined): Tournament | undefined {
  return useStore(() => (id ? tournaments.get(id) : undefined));
}

/** A server's tournaments (every status) */
export function useServerTournaments(serverId: string): Tournament[] {
  return useStore(() => stable(`server:${serverId}`, () => [...tournaments.values()].filter((t) => t.server === serverId)));
}

/** Goes up when what is on screen should be fetched again (Ready, app resumed) */
export function useRefreshTick(): number {
  return useStore(() => refreshTick);
}

/** The gateway said this tournament was deleted */
export function useTournamentDeleted(id: string | undefined): boolean {
  return useStore(() => !!id && deleted.has(id));
}

export function useServerLoaded(serverId: string): boolean {
  return useStore(() => loadedServers.has(serverId));
}

export function useParticipants(tournament: string | undefined): Participant[] {
  return useStore(() => (tournament ? stable(`p:${tournament}`, () => getParticipants(tournament)) : NONE_P));
}

export function useParticipantsLoaded(tournament: string | undefined): boolean {
  return useStore(() => !!tournament && loadedParticipants.has(tournament));
}

export function useMatches(tournament: string | undefined): Match[] {
  return useStore(() => (tournament ? stable(`m:${tournament}`, () => getMatches(tournament)) : NONE_M));
}

export function useMatchesLoaded(tournament: string | undefined): boolean {
  return useStore(() => !!tournament && loadedMatches.has(tournament));
}

export function useMatch(tournament: string | undefined, id: string | undefined): Match | undefined {
  return useStore(() => (tournament && id ? matches.get(tournament)?.get(id) : undefined));
}

/** The server's final tables (empty when it sent none) */
export function useStandings(tournament: string | undefined): StandingRow[][] {
  return useStore(() => (tournament ? (standingRows.get(tournament) ?? NONE_S) : NONE_S));
}

/** When the gateway said this tournament's broadcast closes (ms), if it did */
export function useCommentaryClosing(tournament: string | undefined): number | undefined {
  return useStore(() => (tournament ? closing.get(tournament) : undefined));
}

const NONE_S: StandingRow[][] = [];
const NONE_P: Participant[] = [];
const NONE_M: Match[] = [];

// ----- the gateway -------------------------------------------------------------

export type TournamentEvent =
  | { kind: "tournament"; id: string; full?: Tournament; data?: Partial<Tournament>; clear?: string[] }
  | { kind: "delete"; id: string }
  | { kind: "participant"; tournament?: string; id: string; full?: Participant; data?: Partial<Participant> }
  | { kind: "match"; tournament?: string; id: string; full?: Match; data?: Partial<Match> }
  | { kind: "closing"; id: string; closesAt: number };

const TYPES = new Set(["TournamentUpdate", "TournamentDelete", "TournamentParticipantUpdate", "TournamentMatchUpdate", "TournamentCommentaryClosing"]);

/** An ISO date or a number of ms (or seconds) as ms */
function timeOf(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v < 1e12 ? v * 1000 : v;
  if (typeof v === "string") {
    const at = Date.parse(v);
    return Number.isFinite(at) ? at : undefined;
  }
  return undefined;
}

const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

/** The whole object an event carries, under its own name, as `data`, or as the event itself */
function carried(event: Record<string, unknown>, name: string, isWhole: (o: Record<string, unknown>) => boolean): Record<string, unknown> | undefined {
  for (const candidate of [obj(event[name]), obj(event.data), event]) {
    if (candidate && str(candidate._id) && isWhole(candidate)) {
      const { type: _type, ...rest } = candidate;
      void _type;
      return rest;
    }
  }
  return undefined;
}

/**
 * Read one gateway event of tournaments, whichever of the usual shapes it
 * comes in: the whole object (as itself, under its name or as `data`), or
 * `{ id, data, clear }` with the changed fields. Other events: undefined.
 */
export function readTournamentEvent(raw: unknown): TournamentEvent | undefined {
  const event = obj(raw);
  const type = str(event?.type);
  if (!event || !type || !TYPES.has(type)) return undefined;
  switch (type) {
    case "TournamentDelete": {
      const id = str(event.id) ?? str(event._id) ?? str(event.tournament);
      return id ? { kind: "delete", id } : undefined;
    }
    case "TournamentUpdate": {
      const full = carried(event, "tournament", (o) => !!str(o.server) && !!str(o.name) && !!str(o.status));
      if (full) return { kind: "tournament", id: full._id as string, full: full as unknown as Tournament };
      const id = str(event.id) ?? str(event._id);
      if (!id) return undefined;
      return { kind: "tournament", id, data: (obj(event.data) ?? {}) as Partial<Tournament>, clear: Array.isArray(event.clear) ? (event.clear as string[]) : [] };
    }
    case "TournamentParticipantUpdate": {
      const full = carried(event, "participant", (o) => Array.isArray(o.members) && !!str(o.status));
      if (full) return { kind: "participant", tournament: str(full.tournament) ?? str(event.tournament), id: full._id as string, full: full as unknown as Participant };
      const id = str(event.id) ?? str(event._id);
      return id ? { kind: "participant", tournament: str(event.tournament), id, data: (obj(event.data) ?? {}) as Partial<Participant> } : undefined;
    }
    case "TournamentCommentaryClosing": {
      const id = str(event.id) ?? str(event.tournament);
      const closesAt = timeOf(event.closes_at);
      return id && closesAt !== undefined ? { kind: "closing", id, closesAt } : undefined;
    }
    case "TournamentMatchUpdate": {
      const full = carried(event, "match", (o) => o.round !== undefined && !!str(o.status));
      if (full) return { kind: "match", tournament: str(full.tournament) ?? str(event.tournament), id: full._id as string, full: full as unknown as Match };
      const id = str(event.id) ?? str(event._id);
      return id ? { kind: "match", tournament: str(event.tournament), id, data: (obj(event.data) ?? {}) as Partial<Match> } : undefined;
    }
  }
  return undefined;
}

/** Apply one gateway event to the store */
export function applyTournamentEvent(event: TournamentEvent) {
  switch (event.kind) {
    case "delete":
      forgetTournament(event.id, true);
      break;
    case "tournament":
      if (event.full) keepTournament(event.full);
      else patchTournament(event.id, event.data ?? {}, event.clear);
      break;
    case "participant":
      if (event.full && event.full.tournament) keepParticipant(event.full);
      else if (event.tournament) patchParticipant(event.tournament, event.id, event.data ?? event.full ?? {});
      break;
    case "match":
      if (event.full && event.full.tournament) keepMatch(event.full);
      else patchMatch(event.tournament, event.id, event.data ?? event.full ?? {});
      break;
    case "closing":
      keepCommentaryClosing(event.id, event.closesAt);
      break;
  }
}

const attached = new WeakSet<object>();

/** Listen to the gateway once per client */
export function attachTournaments(client: object) {
  if (attached.has(client)) return;
  attached.add(client);
  const events = (client as { events?: { on: (name: "event", listener: (event: unknown) => void) => void } }).events;
  events?.on("event", (raw) => {
    // a new session (or a reconnect): what was missed while away is fetched again
    if ((raw as { type?: unknown } | undefined)?.type === "Ready") refreshTournaments();
    readServerSettings(raw);
    readPerksEvent(raw);
    const event = readTournamentEvent(raw);
    if (event) applyTournamentEvent(event);
  });
}

/**
 * The SDK drops a server's `tournaments` field: read it from the Ready
 * event's servers and from ServerUpdate (its data, or "Tournaments" in clear).
 */
export function readServerSettings(raw: unknown) {
  const event = obj(raw);
  if (!event) return;
  if (event.type === "Ready" && Array.isArray(event.servers)) {
    for (const server of event.servers as unknown[]) {
      const s = obj(server);
      const id = str(s?._id);
      if (s && id) settings.set(id, (obj(s.tournaments) as TournamentSettings | undefined) ?? null);
    }
    emit();
  } else if (event.type === "ServerUpdate") {
    const id = str(event.id);
    if (!id) return;
    const data = obj(event.data);
    const cleared = Array.isArray(event.clear) && (event.clear as unknown[]).includes("Tournaments");
    if (data && "tournaments" in data) keepSettings(id, (obj(data.tournaments) as TournamentSettings | undefined) ?? null);
    else if (cleared) keepSettings(id, null);
  }
}
