/**
 * What the app knows of teams outside any screen: the tag each person shows
 * beside their name (`shown_team: {id, tag}` on the user, proposal 0008) and
 * the teams fetched so far. Fed by the gateway (Ready, UserUpdate and the
 * Team* events) and by every user the SDK takes in.
 */
import type { Client } from "@zrzur/sdk/solid";
import { useSyncExternalStore } from "react";

import { teamOf } from "./logic";
import type { Team } from "./types";

export type ShownTeam = { id: string; tag: string; colour?: string };

const shown = new Map<string, ShownTeam | null>();
const teams = new Map<string, Team>();
const listeners = new Set<() => void>();
let version = 0;

function changed() {
  version++;
  for (const listener of listeners) listener();
}

/** Read `shown_team` in any of its shapes: `{id, tag}`, an id, or a whole team */
function shownOf(raw: unknown): ShownTeam | null | undefined {
  if (raw === undefined) return undefined;
  if (!raw) return null;
  if (typeof raw === "string") {
    const team = teams.get(raw);
    return { id: raw, tag: team?.tag ?? "", colour: team?.tag_colour ?? undefined };
  }
  const r = raw as { id?: string; _id?: string; tag?: string; tag_colour?: string | null };
  const id = r.id ?? r._id;
  if (!id) return null;
  return { id, tag: r.tag ?? teams.get(id)?.tag ?? "", colour: r.tag_colour ?? teams.get(id)?.tag_colour ?? undefined };
}

/** Note a user object as the server sent it; true when something changed */
export function noteUser(raw: unknown, notify = true): boolean {
  const u = raw as { _id?: string; shown_team?: unknown } | null;
  if (!u?._id || !("shown_team" in u)) return false;
  const next = shownOf(u.shown_team);
  if (next === undefined) return false;
  const old = shown.get(u._id);
  if (old?.id === next?.id && old?.tag === next?.tag && old?.colour === next?.colour && shown.has(u._id)) return false;
  shown.set(u._id, next);
  if (notify) changed();
  return true;
}

export function noteShownTeam(user: string, team: ShownTeam | null) {
  shown.set(user, team);
  changed();
}

/** Keep a team; its tag and colour reach everyone who shows it */
export function noteTeam(team: Team) {
  teams.set(team._id, team);
  for (const [user, value] of shown) {
    if (value?.id === team._id) shown.set(user, { id: team._id, tag: team.tag, colour: team.tag_colour ?? undefined });
  }
  changed();
}

export const knownTeam = (id: string) => teams.get(id);
export const shownTeamOf = (user: string) => shown.get(user);

/** A gateway event; true when it was about teams or tags */
export function readTeamEvent(event: unknown): boolean {
  const e = event as { type?: string; id?: string; users?: unknown[]; data?: Record<string, unknown>; clear?: string[]; team?: string; user?: string; member?: unknown } | null;
  if (!e || typeof e !== "object") return false;
  switch (e.type) {
    case "Ready": {
      let any = false;
      for (const user of e.users ?? []) any = noteUser(user, false) || any;
      if (any) changed();
      return any;
    }
    case "UserUpdate": {
      if (!e.id) return false;
      if (e.clear?.includes("ShownTeam")) {
        noteShownTeam(e.id, null);
        return true;
      }
      return e.data && "shown_team" in e.data ? noteUser({ _id: e.id, shown_team: e.data.shown_team }) : false;
    }
    case "TeamUpdate": {
      const raw = event as Record<string, unknown>;
      const id = (raw._id ?? raw.id) as string | undefined;
      if (!id) return false;
      const old = teams.get(id);
      const data = (raw.data as Record<string, unknown> | undefined) ?? raw;
      noteTeam(teamOf({ ...(old ?? {}), ...data, _id: id }));
      return true;
    }
    case "TeamDelete": {
      if (!e.id) return false;
      teams.delete(e.id);
      for (const [user, value] of shown) if (value?.id === e.id) shown.set(user, null);
      changed();
      return true;
    }
    case "TeamMemberUpdate": {
      // no member: they left or were removed, and no longer show the tag
      if (e.team && e.user && !e.member && shown.get(e.user)?.id === e.team) noteShownTeam(e.user, null);
      else changed();
      return true;
    }
    case "TeamRequestUpdate":
      changed();
      return true;
    default:
      return false;
  }
}

const attached = new WeakSet<object>();

/**
 * Read `shown_team` from every user the client takes in (the SDK drops
 * fields it does not know) and the team events, once per client; call as
 * early as the client exists, before the first Ready.
 */
export function attachTeams(client: Client) {
  if (attached.has(client)) return;
  attached.add(client);
  const users = client.users as unknown as {
    getOrCreate?: (id: string, data: unknown, ...rest: unknown[]) => unknown;
    hydrateIfNotHas?: (id: string, data: unknown, ...rest: unknown[]) => unknown;
  };
  if (typeof users?.getOrCreate === "function") {
    const original = users.getOrCreate.bind(users);
    users.getOrCreate = (id, data, ...rest) => {
      noteUser(data);
      return original(id, data, ...rest);
    };
  }
  if (typeof users?.hydrateIfNotHas === "function") {
    const original = users.hydrateIfNotHas.bind(users);
    users.hydrateIfNotHas = (id, data, ...rest) => {
      noteUser(data);
      return original(id, data, ...rest);
    };
  }
  const events = client.events as unknown as { on?: (name: "event", listener: (event: unknown) => void) => void } | undefined;
  events?.on?.("event", (event) => void readTeamEvent(event));
}

export const teamStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  version: () => version,
};

/** Re-render on any team change; returns a number that moves with them */
export function useTeamsVersion() {
  return useSyncExternalStore(teamStore.subscribe, teamStore.version, teamStore.version);
}

/** The tag a person shows beside their name, live */
export function useShownTeam(user: string | undefined): ShownTeam | undefined {
  useTeamsVersion();
  const value = user ? shown.get(user) : undefined;
  return value && value.tag ? value : undefined;
}

/** Tests only */
export function resetTeams() {
  shown.clear();
  teams.clear();
  version = 0;
}
