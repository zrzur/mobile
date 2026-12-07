/**
 * The team routes (proposal 0008). The SDK does not know them yet, so the
 * requests are built here with the client's base address and session
 * headers, as Discover's are. A failure throws the SDK's ApiError with the
 * server's body, which `describeError` reads like any other.
 */
import { ApiError } from "@zrzur/sdk";
import type { Client } from "@zrzur/sdk/solid";

import { queryString } from "@/ui/discover/logic";

import { createBody, listOf, teamOf } from "./logic";
import { noteShownTeam, noteTeam } from "./store";
import type { Team, TeamDraft, TeamMember, TeamRequest, TeamRole, TeamUser } from "./types";

type RawApi = { baseURL: string; config: { headers?: Record<string, string> } };
type Method = "GET" | "POST" | "PATCH" | "DELETE";
type Query = Record<string, string | number | undefined>;

export async function request<T>(client: Client, method: Method, path: string, body?: unknown, query: Query = {}): Promise<T> {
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
    const error = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : { type: response.status === 404 ? "NotFound" : "Unknown", error: text };
    throw new ApiError(response.status, method, path, error, undefined);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

const keep = (raw: unknown) => {
  const team = teamOf(raw);
  noteTeam(team);
  return team;
};

export const fetchTeam = async (client: Client, id: string) => keep(await request(client, "GET", `/teams/${id}`));

export async function createTeam(client: Client, draft: TeamDraft): Promise<Team> {
  return keep(await request(client, "POST", "/teams", createBody(draft)));
}

export async function fetchMembers(client: Client, team: string): Promise<{ members: TeamMember[]; users: TeamUser[] }> {
  const answer = await request<unknown>(client, "GET", `/teams/${team}/members`);
  return {
    members: listOf<TeamMember & { _id?: { team: string; user: string } }>(answer, "members").map((m) => ({
      team: m.team ?? m._id?.team ?? team,
      user: m.user ?? m._id?.user ?? "",
      role: m.role,
      joined_at: m.joined_at,
    })),
    users: listOf<TeamUser>(answer, "users"),
  };
}

/** Leave (your own id) or remove someone */
export const removeMember = (client: Client, team: string, user: string) => request(client, "DELETE", `/teams/${team}/members/${user}`);

export const apply = (client: Client, team: string, message: string, answers: string[]) =>
  request<TeamRequest>(client, "POST", `/teams/${team}/apply`, { message: message.trim() || undefined, answers });

/** My pending invites and applications, with the teams they are for */
export async function myRequests(client: Client): Promise<{ requests: TeamRequest[]; teams: Team[]; users: TeamUser[] }> {
  const answer = await request<unknown>(client, "GET", "/users/@me/team-requests");
  const teams = listOf<unknown>(answer, "teams").map(keep);
  return { requests: listOf<TeamRequest>(answer, "requests"), teams, users: listOf<TeamUser>(answer, "users") };
}

export const acceptInvite = (client: Client, request_: string) => request(client, "POST", `/team-requests/${request_}/accept`);
export const declineInvite = (client: Client, request_: string) => request(client, "POST", `/team-requests/${request_}/decline`);
export const withdraw = (client: Client, request_: string) => request(client, "DELETE", `/team-requests/${request_}`);

/** A person's teams with their role in each (kept to their profile's privacy) */
export async function userTeams(client: Client, user: string): Promise<{ team: Team; role: TeamRole }[]> {
  const answer = await request<unknown>(client, "GET", `/users/${user}/teams`);
  const teams = listOf<unknown>(answer, "teams").map(keep);
  const memberships = listOf<TeamMember>(answer, "memberships");
  return teams.map((team) => ({ team, role: memberships.find((m) => m.team === team._id)?.role ?? "Member" }));
}

export type DiscoverTeamQuery = { game?: string; region?: string; language?: string; after?: string };

export async function discoverTeams(client: Client, query: DiscoverTeamQuery): Promise<{ teams: Team[]; next?: string }> {
  const answer = await request<{ next?: string | null }>(client, "GET", "/discover/teams", undefined, { ...query, limit: 20 });
  return { teams: listOf<unknown>(answer, "teams").map(keep), next: answer?.next ?? undefined };
}

/** The team whose tag shows beside your name (null: none) */
export async function setShownTeam(client: Client, me: string, team: Team | null) {
  await request(client, "PATCH", "/users/@me", team ? { shown_team: team._id } : { remove: ["ShownTeam"] });
  noteShownTeam(me, team ? { id: team._id, tag: team.tag } : null);
}
