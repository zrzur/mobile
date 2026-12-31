/**
 * What a server may do at its level (proposal 0007, "Free limits and Level 3
 * perks"): the API sends the effective limits from GET /servers/<id>/perks
 * as `{ level, limits: { <key>: value } }` (read flat here; a `perks`
 * object on the Ready event's servers or a ServerUpdate is read too), so
 * the app never hard-codes a number. A server the API sends no perks for (an
 * older node, or billing switched off) is not limited by the app: the
 * server still refuses with LevelRequired, which has its own sentence.
 */
import type { Client } from "@zrzur/sdk/solid";
import { useEffect, useSyncExternalStore } from "react";

import { useClient } from "@/client/ClientProvider";

export type ServerPerks = {
  /** the server's level (0 = none); level-3 perks unlock at 3 */
  level?: number;
  /** what Level 3 gives (the route's `top`), for the hints */
  top?: Record<string, unknown>;
  tournaments_active?: number;
  tournament_participants?: number;
  tournament_team_size?: number;
  tournament_referees?: number;
  tournament_waitlist?: number;
  tournament_commentary?: boolean;
  tournament_commentators?: number;
  tournament_listeners?: number;
  /** the commentators' screen share: 720 (720p, 30 fps) or 1080 (1080p, 60 fps) */
  tournament_screen_quality?: number;
  /** hours a broadcast stays on air (0 = no limit) */
  tournament_commentary_hours?: number;
  /** days a finished tournament keeps its whole history (0 = kept) */
  tournament_history_days?: number;
  tournament_formats?: string[];
  tournament_match_rooms?: boolean;
  tournament_featured?: boolean;
  /** "Repeat weekly" (proposal 0006, "What Discord communities ask for") */
  tournament_repeat?: boolean;
  ticket_panels?: number;
  ticket_types?: number;
  ticket_forms?: boolean;
  ticket_custom_messages?: boolean;
  ticket_bot?: boolean;
  ticket_archive?: boolean;
};

/*
 * Every limit comes from the server (proposal 0007, final 2026-12-07): the
 * free version has a maximum for everything (tournaments at once, players,
 * team size, referees, waitlist places), plus the level-3-only formats,
 * match rooms and the featured row.
 */

/** The level that unlocks the perks (proposal 0007) */
export const PERK_LEVEL = 3;

const perks = new Map<string, ServerPerks | null>();
const asked = new Set<string>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The API's `{ level, limits: {...} }` as one flat object (a flat object stays as it is) */
export function flatPerks(value: unknown): ServerPerks | null {
  if (!value || typeof value !== "object") return null;
  const { limits, ...rest } = value as { limits?: unknown } & Record<string, unknown>;
  return (limits && typeof limits === "object" && !Array.isArray(limits) ? { ...(limits as object), ...rest } : rest) as ServerPerks;
}

/** Keep a server's perks from any answer that carries them (`undefined`: not in the answer) */
export function keepPerks(serverId: string, value: unknown) {
  if (value === undefined) return;
  perks.set(serverId, flatPerks(value));
  emit();
}

export const getPerks = (serverId: string) => perks.get(serverId);

export function resetPerks() {
  perks.clear();
  asked.clear();
  emit();
}

/** Read `perks` from the Ready event's servers and from ServerUpdate */
export function readPerksEvent(raw: unknown) {
  if (!raw || typeof raw !== "object") return;
  const event = raw as Record<string, unknown>;
  if (event.type === "Ready" && Array.isArray(event.servers)) {
    for (const s of event.servers as Record<string, unknown>[]) if (s && typeof s._id === "string" && "perks" in s) keepPerks(s._id, s.perks);
  } else if (event.type === "ServerUpdate" && typeof event.id === "string") {
    const data = event.data as Record<string, unknown> | undefined;
    if (data && "perks" in data) keepPerks(event.id, data.perks);
  }
}

/** Fetch a server's perks once (GET /servers/<id>/perks; an older API without the route: no limits) */
export async function fetchPerks(client: Client, serverId: string): Promise<ServerPerks | null> {
  let raw: unknown = null;
  try {
    raw = await client.api.get(`/servers/${serverId as ""}/perks` as never);
  } catch (err) {
    // a node without the route answers 404: nothing is limited by the app then
    if ((err as { response?: { status?: number }; status?: number })?.response?.status !== 404 && (err as { status?: number })?.status !== 404) throw err;
  }
  keepPerks(serverId, raw);
  return getPerks(serverId) ?? null;
}

/** A server's perks: undefined while unknown, null when the API sends none */
export function usePerks(serverId: string | undefined): ServerPerks | null | undefined {
  const client = useClient();
  const value = useSyncExternalStore(
    subscribe,
    () => (serverId ? perks.get(serverId) : undefined),
    () => (serverId ? perks.get(serverId) : undefined),
  );
  useEffect(() => {
    if (!serverId || value !== undefined || asked.has(serverId)) return;
    asked.add(serverId);
    void fetchPerks(client, serverId).catch(() => asked.delete(serverId));
  }, [client, serverId, value]);
  return value;
}

export type NumberPerk = "tournaments_active" | "tournament_participants" | "tournament_team_size" | "tournament_referees" | "tournament_waitlist" | "tournament_commentators" | "tournament_listeners" | "ticket_panels" | "ticket_types";

/** A number limit: the perk, else the contract's own maximum */
export function perkLimit(p: ServerPerks | null | undefined, key: NumberPerk, fallback: number): number {
  const v = p?.[key];
  return typeof v === "number" && v >= 0 ? Math.min(v, fallback) : fallback;
}

/**
 * A "0 = no limit" number perk (`tournament_commentary_hours`,
 * `tournament_history_days`): the number when it limits, else undefined
 * (no limit, or not sent: the app limits nothing and the server decides).
 */
export function perkSpan(p: ServerPerks | null | undefined, key: "tournament_commentary_hours" | "tournament_history_days"): number | undefined {
  const v = p?.[key];
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined;
}

/** A number Level 3 gives (the route's `top`), else the contract's own maximum */
export function perkTop(p: ServerPerks | null | undefined, key: NumberPerk, fallback: number): number {
  const v = p?.top?.[key];
  return typeof v === "number" && v > 0 ? v : fallback;
}

/** A yes/no perk: missing means allowed (the server refuses if not) */
export function perkOn(p: ServerPerks | null | undefined, key: "tournament_match_rooms" | "tournament_featured" | "tournament_repeat" | "tournament_commentary" | "ticket_forms" | "ticket_custom_messages" | "ticket_bot" | "ticket_archive"): boolean {
  const v = p?.[key];
  return typeof v === "boolean" ? v : true;
}

/** A format is allowed: the perk's list when sent, else every format */
export function formatAllowed(p: ServerPerks | null | undefined, format: string): boolean {
  return Array.isArray(p?.tournament_formats) ? p.tournament_formats.includes(format) : true;
}

/** A limit lower than the most there is, on a server under the perk level: show the lock */
export function limitLocked(p: ServerPerks | null | undefined, key: NumberPerk, most: number): boolean {
  return lockedByLevel(p) && perkLimit(p, key, most) < most;
}

/** Whether a missing perk can be had by levelling up (the server is below the perk level) */
export function lockedByLevel(p: ServerPerks | null | undefined): boolean {
  return !!p && (typeof p.level !== "number" || p.level < PERK_LEVEL);
}
