/**
 * The tournament routes (proposal 0006, "API"). The SDK's API drops query
 * parameters of routes missing from its route table, so the requests are
 * built here with the same base address and session headers (as Discover's
 * are). Every answer is kept in the store; a failure throws the server's
 * error body, which `describeError` reads like any other.
 */
import { ApiError } from "@zrzur/sdk";
import type { Client } from "@zrzur/sdk/solid";

import { queryString } from "@/ui/discover/logic";
import { keepPerks } from "@/ui/server/perks";

import {
  keepMatch,
  keepMatches,
  keepParticipant,
  keepParticipants,
  keepServerList,
  keepSettings,
  keepStandings,
  keepTournament,
  getParticipants,
  patchParticipant,
} from "./store";
import type {
  DiscoverSummary,
  DiscoverTournament,
  Match,
  Participant,
  ProfileEntry,
  ProfileTournaments,
  StateChange,
  Tournament,
  TournamentAnswer,
  TournamentChanges,
  TournamentLogEntry,
  TournamentMvp,
  TournamentRegion,
  TournamentSettings,
  TournamentStatus,
  TournamentView,
} from "./types";

type RawApi = { baseURL: string; config: { headers?: Record<string, string> } };
type Query = Record<string, string | number | boolean | undefined>;
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export async function request<T>(client: Client, method: Method, path: string, query: Query = {}, body?: unknown): Promise<T> {
  const api = client.api as unknown as RawApi;
  const response = await fetch(`${api.baseURL}${path}${queryString(query as never)}`, {
    method,
    headers: { ...(api.config.headers ?? {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // not JSON: the plain text stays the error
    }
    // the SDK's own error, so describeError reads the server's type and body like any other
    const body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : { type: response.status === 404 ? "NotFound" : "Unknown", error: text };
    const retry = Number(response.headers?.get?.("retry-after"));
    throw new ApiError(response.status, method, path, body, Number.isFinite(retry) && retry > 0 ? retry * 1000 : undefined);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

/** A list answer: the array itself, or `{ <name>: [...] }` */
function listOf<T>(answer: unknown, name: string): T[] {
  if (Array.isArray(answer)) return answer as T[];
  const inner = answer && typeof answer === "object" ? (answer as Record<string, unknown>)[name] : undefined;
  return Array.isArray(inner) ? (inner as T[]) : [];
}

/** One object answer: itself, or `{ <name>: {...} }` */
function oneOf<T extends { _id: string }>(answer: unknown, name: string): T | undefined {
  if (!answer || typeof answer !== "object") return undefined;
  if (typeof (answer as { _id?: unknown })._id === "string") return answer as T;
  const inner = (answer as Record<string, unknown>)[name];
  return inner && typeof inner === "object" && typeof (inner as { _id?: unknown })._id === "string" ? (inner as T) : undefined;
}

const base = (server: string) => `/servers/${encodeURIComponent(server)}/tournaments`;
const one = (server: string, t: string) => `${base(server)}/${encodeURIComponent(t)}`;

/**
 * The tournament of an answer: a Tournament, or a TournamentView
 * `{ tournament, registered, waitlisted, entry, organiser, referee }` whose
 * counts are kept on the tournament and whose own entry goes to the store.
 */
function tournamentOf(answer: unknown): Tournament | undefined {
  const t = oneOf<Tournament>(answer, "tournament");
  if (!t || t === answer) return t;
  const view = answer as Partial<TournamentView>;
  if (view.entry && typeof view.entry === "object" && typeof view.entry._id === "string") keepParticipant({ ...view.entry, tournament: view.entry.tournament ?? t._id });
  return {
    ...t,
    ...(typeof view.registered === "number" ? { participant_count: view.registered } : {}),
    ...(typeof view.waitlisted === "number" ? { waitlist_count: view.waitlisted } : {}),
    ...(typeof view.organiser === "boolean" || typeof view.referee === "boolean" ? { viewer: { organiser: !!view.organiser, referee: !!view.referee } } : {}),
  };
}

/** Keep a tournament an answer carries; without one, fetch it again */
async function keptTournament(client: Client, server: string, id: string, answer: unknown): Promise<Tournament> {
  const t = tournamentOf(answer);
  if (t) {
    keepTournament(t);
    return t;
  }
  return fetchTournament(client, server, id);
}

/** Keep a participant an answer carries; without one, fetch the list again */
async function keptParticipant(client: Client, server: string, tournament: string, answer: unknown): Promise<Participant | undefined> {
  const p = oneOf<Participant>(answer, "participant");
  if (p) {
    keepParticipant({ ...p, tournament: p.tournament ?? tournament });
    return p;
  }
  await fetchParticipants(client, server, tournament);
  return undefined;
}

async function keptMatch(client: Client, server: string, tournament: string, answer: unknown): Promise<Match | undefined> {
  const m = oneOf<Match>(answer, "match");
  if (m) {
    keepMatch({ ...m, tournament: m.tournament ?? tournament });
    return m;
  }
  await fetchMatches(client, server, tournament);
  return undefined;
}

// ----- tournaments -----------------------------------------------------------

/** Page sizes the backend allows (its own caps) */
export const PAGE = { server: 50, participants: 100, log: 100, discover: 50, profile: 30 } as const;
/** At most this many pages in one go (a guard against a server that keeps answering) */
const MOST_PAGES = 40;

/** Read pages until an empty one: `cursor` gives the next page's cursor from a page */
async function allPages<T>(page: (cursor: string | undefined) => Promise<T[]>, cursor: (list: T[]) => string | undefined): Promise<T[]> {
  const all: T[] = [];
  let at: string | undefined;
  for (let n = 0; n < MOST_PAGES; n++) {
    const list = await page(at);
    if (!list.length) break;
    all.push(...list);
    const next = cursor(list);
    if (!next || next === at) break;
    at = next;
  }
  return all;
}

/** A server's tournaments, every page (`status`: one list; `before`: from an older page on) */
export async function fetchServerTournaments(client: Client, server: string, query: { status?: TournamentStatus; before?: string } = {}): Promise<Tournament[]> {
  const first = query.before;
  const list = await allPages(
    async (before) => listOf<Tournament>(await request(client, "GET", base(server), { ...query, before: before ?? first, limit: PAGE.server }), "tournaments"),
    (page) => page[page.length - 1]?._id,
  );
  if (first) for (const t of list) keepTournament(t);
  else keepServerList(server, list, query.status ? [query.status] : undefined);
  return list;
}

export async function fetchTournament(client: Client, server: string, id: string): Promise<Tournament> {
  const answer = await request<unknown>(client, "GET", one(server, id));
  const t = tournamentOf(answer);
  if (!t) throw new ApiError(404, "GET", one(server, id), { type: "NotFound" });
  keepTournament(t);
  // an answer may carry the lists too
  const ps = listOf<Participant>(answer, "participants");
  if (ps.length) keepParticipants(id, ps, true);
  const ms = listOf<Match>(answer, "matches");
  if (ms.length) keepMatches(id, ms);
  return t;
}

export async function createTournament(client: Client, server: string, body: TournamentChanges): Promise<Tournament> {
  const t = tournamentOf(await request(client, "POST", base(server), {}, body));
  if (!t) throw new ApiError(500, "POST", base(server), { type: "Unknown" });
  keepTournament(t);
  return t;
}

export async function editTournament(client: Client, server: string, id: string, body: TournamentChanges): Promise<Tournament> {
  return keptTournament(client, server, id, await request(client, "PATCH", one(server, id), {}, body));
}

/** Open registration, open check-in, start, finish or cancel by hand */
export async function changeState(client: Client, server: string, id: string, to: StateChange): Promise<Tournament> {
  return keptTournament(client, server, id, await request(client, "POST", `${one(server, id)}/state`, {}, { to }));
}

export async function setReferees(client: Client, server: string, id: string, referees: string[]): Promise<Tournament> {
  return keptTournament(client, server, id, await request(client, "PUT", `${one(server, id)}/referees`, {}, { referees }));
}

/** Point the commentary at another match (organiser or a commentator) */
export async function setCommentaryMatch(client: Client, server: string, id: string, match: string): Promise<Tournament> {
  return keptTournament(client, server, id, await request(client, "POST", `${one(server, id)}/commentary/match`, {}, { match }));
}

/** Open the commentary room again after the time limit closed it (organisers, referees, commentators) */
export async function openCommentary(client: Client, server: string, id: string): Promise<Tournament> {
  return keptTournament(client, server, id, await request(client, "POST", `${one(server, id)}/commentary/open`));
}

/** One page of the log, newest first (`before`: the oldest entry shown so far) */
export async function fetchLog(client: Client, server: string, id: string, before?: string): Promise<TournamentLogEntry[]> {
  return listOf<TournamentLogEntry>(await request(client, "GET", `${one(server, id)}/log`, { before, limit: PAGE.log }), "log");
}

// ----- taking part -----------------------------------------------------------

export type RegisterExtras = { answers?: TournamentAnswer[]; acceptRules?: boolean };

/** Sign up alone, or with `teamName` as the captain of a new team; with the answers to the questions and "I accept the rules" */
export async function register(client: Client, server: string, id: string, teamName?: string, extras: RegisterExtras = {}): Promise<Participant | undefined> {
  const name = teamName?.trim();
  const answers = (extras.answers ?? []).map((a) => ({ question: a.question, value: a.value.trim() })).filter((a) => a.value);
  const body: Record<string, unknown> = {};
  if (name) body.team_name = name;
  if (answers.length) body.answers = answers;
  if (extras.acceptRules) body.accept_rules = true;
  return keptParticipant(client, server, id, await request(client, "POST", `${one(server, id)}/register`, {}, body));
}

// ----- substitutes -------------------------------------------------------------

const teamPath = (server: string, id: string, team: string) => `${one(server, id)}/teams/${encodeURIComponent(team)}`;

/**
 * A captain asks someone to be a substitute (up to 2, invitations
 * included): they show in `invited_substitutes` until they accept with
 * `acceptInvite` (the rules with it) or say no
 */
export async function addSubstitute(client: Client, server: string, id: string, team: string, user: string) {
  return keptParticipant(client, server, id, await request(client, "POST", `${teamPath(server, id, team)}/substitutes`, {}, { user }));
}

/** The answer is empty (204): the person goes from the team's lists here, the gateway's update follows */
function dropFromTeam(tournament: string, team: string, user: string) {
  const p = getParticipants(tournament).find((x) => x._id === team);
  if (!p) return;
  const out = (list: string[] | undefined) => (list ?? []).filter((u) => u !== user);
  patchParticipant(tournament, team, { invited: out(p.invited), substitutes: out(p.substitutes), invited_substitutes: out(p.invited_substitutes) });
}

/**
 * The captain takes a substitute off, or withdraws an invitation to be one;
 * a substitute steps down, or the invited person says no
 */
export async function removeSubstitute(client: Client, server: string, id: string, team: string, user: string) {
  await request(client, "DELETE", `${teamPath(server, id, team)}/substitutes/${encodeURIComponent(user)}`);
  dropFromTeam(id, team, user);
}

/** The captain withdraws an invitation to the team, or the invited person declines it */
export async function withdrawInvite(client: Client, server: string, id: string, team: string, user: string) {
  await request(client, "DELETE", `${teamPath(server, id, team)}/invites/${encodeURIComponent(user)}`);
  dropFromTeam(id, team, user);
}

/** A player sits out and a substitute plays (the captain stays) */
export async function swapPlayer(client: Client, server: string, id: string, team: string, out: string, into: string) {
  return keptParticipant(client, server, id, await request(client, "POST", `${teamPath(server, id, team)}/swap`, {}, { out, in: into }));
}

// ----- after the tournament ------------------------------------------------------

/** Run again: a new draft with the same settings (default start: a week later) */
export async function cloneTournament(client: Client, server: string, id: string, startsAt?: Date): Promise<Tournament> {
  const t = tournamentOf(await request(client, "POST", `${one(server, id)}/clone`, {}, startsAt ? { starts_at: startsAt.toISOString() } : {}));
  if (!t) throw new ApiError(500, "POST", `${one(server, id)}/clone`, { type: "Unknown" });
  keepTournament(t);
  return t;
}

function mvpOf(answer: unknown): TournamentMvp {
  const a = (answer && typeof answer === "object" ? answer : {}) as Partial<TournamentMvp>;
  return {
    counts: Array.isArray(a.counts) ? a.counts.filter((c) => c && typeof c.user === "string").map((c) => ({ user: c.user, votes: Number(c.votes) || 0 })) : [],
    mine: a.mine ?? null,
    closes_at: typeof a.closes_at === "string" ? a.closes_at : "",
    mvp: a.mvp ?? null,
  };
}

/** Where the MVP vote stands */
export async function fetchMvp(client: Client, server: string, id: string): Promise<TournamentMvp> {
  return mvpOf(await request(client, "GET", `${one(server, id)}/mvp`));
}

/** Vote for the most valuable player (anyone who played, not yourself; a new vote replaces yours) */
export async function voteMvp(client: Client, server: string, id: string, user: string): Promise<TournamentMvp> {
  return mvpOf(await request(client, "POST", `${one(server, id)}/mvp`, {}, { user }));
}

/** "Add to calendar": the address of the tournament's iCalendar file */
export function calendarUrl(client: Client, server: string, id: string): string {
  return `${(client.api as unknown as RawApi).baseURL}${one(server, id)}/calendar.ics`;
}

/**
 * The calendar file's text: it needs your session (your own matches are in
 * it), so it is fetched here and handed to the system as a file.
 */
export async function fetchCalendar(client: Client, server: string, id: string): Promise<string> {
  const api = client.api as unknown as RawApi;
  const response = await fetch(calendarUrl(client, server, id), { headers: { ...(api.config.headers ?? {}) } });
  if (!response.ok) throw new ApiError(response.status, "GET", `${one(server, id)}/calendar.ics`, { type: response.status === 404 ? "NotFound" : "Unknown" });
  return response.text();
}

/** Withdraw your entry (a captain withdraws the team) */
export async function withdraw(client: Client, server: string, id: string, entry?: string): Promise<void> {
  const answer = await request<unknown>(client, "DELETE", `${one(server, id)}/register`);
  const p = oneOf<Participant>(answer, "participant");
  if (p) keepParticipant({ ...p, tournament: p.tournament ?? id });
  else if (entry) patchParticipant(id, entry, { status: "Withdrawn" });
  // a withdrawal moves the first on the waiting list in: the list is fetched again
  await fetchParticipants(client, server, id).catch(() => undefined);
}

export async function inviteToTeam(client: Client, server: string, id: string, team: string, user: string) {
  return keptParticipant(client, server, id, await request(client, "POST", `${one(server, id)}/teams/${encodeURIComponent(team)}/invite`, {}, { user }));
}

/**
 * Join a team you were invited to, as a player or as a substitute, accepting
 * the rules with it (the screen shows them next to Join)
 */
export async function acceptInvite(client: Client, server: string, id: string, team: string) {
  return keptParticipant(client, server, id, await request(client, "POST", `${one(server, id)}/teams/${encodeURIComponent(team)}/accept`, {}, { accept_rules: true }));
}

export async function leaveTeam(client: Client, server: string, id: string, team: string) {
  return keptParticipant(client, server, id, await request(client, "POST", `${one(server, id)}/teams/${encodeURIComponent(team)}/leave`));
}

export async function checkIn(client: Client, server: string, id: string) {
  return keptParticipant(client, server, id, await request(client, "POST", `${one(server, id)}/checkin`));
}

/** Every participant, page by page (`after` the last one) */
export async function fetchParticipants(client: Client, server: string, id: string, status?: Participant["status"]): Promise<Participant[]> {
  // until an empty page: a short page is not proof of the end
  const all = await allPages(
    async (after) => listOf<Participant>(await request(client, "GET", `${one(server, id)}/participants`, { status, after, limit: PAGE.participants }), "participants"),
    (page) => page[page.length - 1]?._id,
  );
  keepParticipants(id, all, !status);
  return all;
}

export async function approve(client: Client, server: string, id: string, participant: string) {
  return keptParticipant(client, server, id, await request(client, "POST", `${one(server, id)}/participants/${encodeURIComponent(participant)}/approve`));
}

export async function reject(client: Client, server: string, id: string, participant: string) {
  return keptParticipant(client, server, id, await request(client, "POST", `${one(server, id)}/participants/${encodeURIComponent(participant)}/reject`));
}

export async function disqualify(client: Client, server: string, id: string, participant: string, reason: string) {
  return keptParticipant(client, server, id, await request(client, "POST", `${one(server, id)}/participants/${encodeURIComponent(participant)}/disqualify`, {}, { reason: reason.trim() }));
}

/** The organiser's seeding: participant ids, first seed first */
export async function setSeeds(client: Client, server: string, id: string, order: string[]): Promise<void> {
  await request(client, "PUT", `${one(server, id)}/seeds`, {}, { order });
  order.forEach((pid, i) => {
    if (getParticipants(id).some((p) => p._id === pid)) patchParticipant(id, pid, { seed: i + 1 });
  });
}

// ----- matches -----------------------------------------------------------------

export async function fetchMatches(client: Client, server: string, id: string): Promise<Match[]> {
  const answer = await request<unknown>(client, "GET", `${one(server, id)}/matches`);
  const list = listOf<Match>(answer, "matches").map((m) => ({ ...m, tournament: m.tournament ?? id }));
  keepMatches(id, list);
  // the final table (league and group play), which an archived tournament keeps
  if (answer && typeof answer === "object" && !Array.isArray(answer)) keepStandings(id, (answer as { standings?: unknown }).standings);
  return list;
}

const matchPath = (server: string, id: string, match: string) => `${one(server, id)}/matches/${encodeURIComponent(match)}`;

/** Say your side is here (no-show check) */
export async function markReady(client: Client, server: string, id: string, match: string) {
  return keptMatch(client, server, id, await request(client, "POST", `${matchPath(server, id, match)}/ready`));
}

export async function reportScore(client: Client, server: string, id: string, match: string, score: { score_a: number; score_b: number; evidence?: string[] }) {
  const body = score.evidence?.length ? score : { score_a: score.score_a, score_b: score.score_b };
  return keptMatch(client, server, id, await request(client, "POST", `${matchPath(server, id, match)}/report`, {}, body));
}

/** Referees and organisers: set the result (logged with the reason) */
export async function resolveMatch(client: Client, server: string, id: string, match: string, result: { score_a: number; score_b: number; winner: string; reason: string }) {
  return keptMatch(client, server, id, await request(client, "POST", `${matchPath(server, id, match)}/resolve`, {}, { ...result, reason: result.reason.trim() }));
}

export async function setStream(client: Client, server: string, id: string, match: string, url: string) {
  return keptMatch(client, server, id, await request(client, "POST", `${matchPath(server, id, match)}/stream`, {}, { url: url.trim() }));
}

/** The captain whose turn it is bans or picks a map */
export async function vetoStep(client: Client, server: string, id: string, match: string, map: string) {
  return keptMatch(client, server, id, await request(client, "POST", `${matchPath(server, id, match)}/veto`, {}, { map }));
}

/** League and group play: a captain proposes (the same time from the other captain agrees it); a referee sets it */
export async function scheduleMatch(client: Client, server: string, id: string, match: string, at: Date) {
  return keptMatch(client, server, id, await request(client, "POST", `${matchPath(server, id, match)}/schedule`, {}, { at: at.toISOString() }));
}

// ----- Discover and profiles ---------------------------------------------------

export type DiscoverTournamentQuery = { game?: string; region?: TournamentRegion; status?: TournamentStatus; after?: string };

export type DiscoverPage = { list: Tournament[]; next?: string };

/**
 * One page of public tournaments on Discover (`{tournaments, next?}`), each
 * with its server's name and icon and the counts. Public cards are stripped
 * (no creator, referees, commentators, MVP, channels or questions), so they
 * stay out of the store: the full tournament is fetched when it opens.
 */
export async function discoverTournaments(client: Client, query: DiscoverTournamentQuery = {}): Promise<DiscoverPage> {
  const answer = await request<unknown>(client, "GET", "/discover/tournaments", { ...query, region: query.region === "All" ? undefined : query.region, limit: PAGE.discover });
  const rows = listOf<DiscoverTournament | Tournament>(answer, "tournaments");
  const list = rows.map((row): Tournament => {
    if (!("tournament" in row) || !row.tournament || typeof row.tournament !== "object") return { ...(row as Tournament), referees: (row as Tournament).referees ?? [] };
    return {
      ...row.tournament,
      referees: row.tournament.referees ?? [],
      server_name: row.server_name,
      server_icon: row.server_icon ?? null,
      participant_count: row.registered,
      ...(typeof row.waitlisted === "number" ? { waitlist_count: row.waitlisted } : {}),
      featured: !!row.featured,
    };
  });
  const next = answer && typeof answer === "object" && !Array.isArray(answer) ? (answer as { next?: unknown }).next : undefined;
  return { list, next: typeof next === "string" && next ? next : undefined };
}

export async function discoverSummary(client: Client): Promise<DiscoverSummary> {
  const s = await request<Partial<DiscoverSummary>>(client, "GET", "/discover/tournaments/summary");
  return { starting_today: Number(s?.starting_today ?? 0), open_registration: Number(s?.open_registration ?? 0), live_now: Number(s?.live_now ?? 0) };
}

/** A user's entries and trophies, 30 a page (`after`: the last entry's id) */
export async function profileTournaments(client: Client, user: string, after?: string): Promise<ProfileTournaments> {
  const answer = await request<unknown>(client, "GET", `/users/${encodeURIComponent(user)}/tournaments`, { after, limit: PAGE.profile });
  const ok = (e: ProfileEntry) => !!e && typeof e === "object" && !!e.tournament && typeof e.tournament._id === "string";
  return { entries: listOf<ProfileEntry>(answer, "entries").filter(ok), trophies: listOf<ProfileEntry>(answer, "trophies").filter(ok) };
}

// ----- server settings ---------------------------------------------------------

/** The server's tournament settings (the SDK does not keep them) */
export async function fetchSettings(client: Client, server: string): Promise<TournamentSettings | null> {
  const raw = await request<{ tournaments?: TournamentSettings | null; perks?: unknown }>(client, "GET", `/servers/${encodeURIComponent(server)}`);
  const value = raw?.tournaments ?? null;
  if (raw && "perks" in raw) keepPerks(server, raw.perks);
  keepSettings(server, value);
  return value;
}

export async function saveSettings(client: Client, server: string, tournaments: TournamentSettings): Promise<TournamentSettings> {
  const answer = await request<{ tournaments?: TournamentSettings | null } | undefined>(client, "PATCH", `/servers/${encodeURIComponent(server)}`, {}, { tournaments });
  const value = answer && "tournaments" in answer && answer.tournaments ? answer.tournaments : tournaments;
  keepSettings(server, value);
  return value;
}

