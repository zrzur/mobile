import { i18n } from "@lingui/core";
import { ApiError } from "@zrzur/sdk";

import { describeError } from "@/auth/errorText";

import {
  acceptInvite,
  changeState,
  checkIn,
  createTournament,
  discoverSummary,
  discoverTournaments,
  disqualify,
  fetchLog,
  fetchMatches,
  fetchParticipants,
  fetchServerTournaments,
  fetchSettings,
  inviteToTeam,
  profileTournaments,
  register,
  reportScore,
  resolveMatch,
  saveSettings,
  setReferees,
  setSeeds,
  setStream,
  withdraw,
} from "../api";
import { getMatches, getParticipants, getSettings, getTournament, keepParticipant, keepTournament, resetTournamentStore } from "../store";
import { getPerks, resetPerks } from "@/ui/server/perks";

jest.mock("@/client/ClientProvider", () => ({ useClient: () => ({}) }));

const client = { api: { baseURL: "https://api.test", config: { headers: { "X-Session-Token": "tok" } } } } as never;

type Call = { url: string; method: string; body?: unknown };
let calls: Call[] = [];
let answers: { status?: number; body?: unknown }[] = [];

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(() => {
  calls = [];
  answers = [];
  resetTournamentStore();
  resetPerks();
  global.fetch = jest.fn(async (url: string, init: { method: string; body?: string }) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
    const next = answers.shift() ?? {};
    const status = next.status ?? 200;
    return { ok: status < 400, status, text: async () => (next.body === undefined ? "" : JSON.stringify(next.body)) };
  }) as never;
});

const T = { _id: "T1", server: "S1", name: "Cup", status: "Registration", starts_at: "2026-12-10T18:00:00Z" };
const P = { _id: "P1", tournament: "T1", server: "S1", name: "Falcons", captain: "me", members: ["me"], invited: [], status: "Registered", created_at: "2026-12-01T00:00:00Z" };
const M = { _id: "M1", tournament: "T1", bracket: "Winners", round: 0, position: 0, best_of: 3, status: "Ready", reports: {} };

describe("tournament routes", () => {
  it("lists a server's tournaments with the query, 50 a page until an empty page, and keeps them", async () => {
    answers.push({ body: [T] });
    await fetchServerTournaments(client, "S1", { status: "Registration" });
    expect(calls[0]).toMatchObject({ url: "https://api.test/servers/S1/tournaments?status=Registration&limit=50", method: "GET" });
    expect(calls[1].url).toBe("https://api.test/servers/S1/tournaments?status=Registration&before=T1&limit=50");
    expect(calls).toHaveLength(2);
    expect(getTournament("T1")?.name).toBe("Cup");
  });

  it("reads every page of a long list; a newer list drops only what a list brought", async () => {
    const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ ...T, _id: `T${from + i}` }));
    answers.push({ body: page(0, 50) }, { body: page(50, 50) }, { body: page(100, 3) }, { body: [] });
    const all = await fetchServerTournaments(client, "S1");
    expect(all).toHaveLength(103);
    expect(calls.map((c) => new URL(c.url).searchParams.get("before"))).toEqual([null, "T49", "T99", "T102"]);
    // a tournament opened by a link stays when a list does not have it; one the list brought and lost goes
    keepTournament({ ...T, _id: "linked" } as never);
    answers.push({ body: page(0, 1) }, { body: [] });
    await fetchServerTournaments(client, "S1");
    expect(getTournament("linked")).toBeDefined();
    expect(getTournament("T5")).toBeUndefined();
    expect(getTournament("T0")).toBeDefined();
  });

  it("also reads a list wrapped in its name", async () => {
    answers.push({ body: { tournaments: [T] } });
    expect(await fetchServerTournaments(client, "S1")).toHaveLength(1);
  });

  it("creates with the body as given", async () => {
    answers.push({ body: T });
    await createTournament(client, "S1", { name: "Cup", format: "SingleElimination" });
    expect(calls[0]).toEqual({ url: "https://api.test/servers/S1/tournaments", method: "POST", body: { name: "Cup", format: "SingleElimination" } });
  });

  it("reads a TournamentView: counts on the tournament, your entry in the store", async () => {
    answers.push({ body: { tournament: T, registered: 7, waitlisted: 2, entry: P, organiser: false, referee: false } });
    await createTournament(client, "S1", { name: "Cup" });
    expect(getTournament("T1")).toMatchObject({ participant_count: 7, waitlist_count: 2 });
    expect(getParticipants("T1").map((p) => p._id)).toEqual(["P1"]);
  });

  it("drops a removed field when the whole tournament comes again", async () => {
    answers.push({ body: { tournament: { ...T, prize: "Badge" }, registered: 3, waitlisted: 0, organiser: true, referee: true } }, { body: [T] });
    await createTournament(client, "S1", { name: "Cup" });
    await fetchServerTournaments(client, "S1");
    expect(getTournament("T1")?.prize).toBeUndefined();
    expect(getTournament("T1")?.participant_count).toBe(3);
  });

  it("changes the state with { to }", async () => {
    answers.push({ body: { ...T, status: "Running" } });
    await changeState(client, "S1", "T1", "start");
    expect(calls[0]).toMatchObject({ url: "https://api.test/servers/S1/tournaments/T1/state", method: "POST", body: { to: "start" } });
    expect(getTournament("T1")?.status).toBe("Running");
  });

  it("fetches the tournament again when an answer carries nothing", async () => {
    answers.push({}, { body: T });
    await setReferees(client, "S1", "T1", ["u1"]);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(["PUT https://api.test/servers/S1/tournaments/T1/referees", "GET https://api.test/servers/S1/tournaments/T1"]);
    expect(calls[0].body).toEqual({ referees: ["u1"] });
  });

  it("registers solo with an empty body and a team with its name", async () => {
    answers.push({ body: P }, { body: P });
    await register(client, "S1", "T1");
    await register(client, "S1", "T1", "  Falcons ");
    // the backend reads a JSON body on every registration: {} when nothing is asked
    expect(calls[0].body).toEqual({});
    expect(calls[1].body).toEqual({ team_name: "Falcons" });
    expect(getParticipants("T1")[0].name).toBe("Falcons");
  });

  it("withdraws, then fetches the list again (the waitlist moves up)", async () => {
    keepParticipant(P as never);
    answers.push({}, { body: [] });
    await withdraw(client, "S1", "T1", "P1");
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(["DELETE https://api.test/servers/S1/tournaments/T1/register", "GET https://api.test/servers/S1/tournaments/T1/participants?limit=100"]);
  });

  it("uses the team, check-in and organiser routes", async () => {
    answers.push({ body: P }, { body: P }, { body: P }, { body: { ...P, status: "Disqualified", dq_reason: "Cheating" } }, {});
    await inviteToTeam(client, "S1", "T1", "P1", "u2");
    await acceptInvite(client, "S1", "T1", "P1");
    await checkIn(client, "S1", "T1");
    await disqualify(client, "S1", "T1", "P1", " Cheating ");
    await setSeeds(client, "S1", "T1", ["P1"]);
    expect(calls.map((c) => `${c.method} ${c.url.replace("https://api.test/servers/S1/tournaments/T1", "")}`)).toEqual([
      "POST /teams/P1/invite",
      "POST /teams/P1/accept",
      "POST /checkin",
      "POST /participants/P1/disqualify",
      "PUT /seeds",
    ]);
    expect(calls[0].body).toEqual({ user: "u2" });
    // joining a team accepts the rules (shown next to Join)
    expect(calls[1].body).toEqual({ accept_rules: true });
    expect(calls[3].body).toEqual({ reason: "Cheating" });
    expect(calls[4].body).toEqual({ order: ["P1"] });
    expect(getParticipants("T1")[0]).toMatchObject({ status: "Disqualified", seed: 1 });
  });

  it("pages through participants with after until an empty page (a short page is not the end)", async () => {
    const page = Array.from({ length: 100 }, (_, i) => ({ ...P, _id: `P${i}` }));
    answers.push({ body: page }, { body: [{ ...P, _id: "short" }] }, { body: [{ ...P, _id: "last" }] }, { body: [] });
    const all = await fetchParticipants(client, "S1", "T1");
    expect(all).toHaveLength(102);
    expect(calls.map((c) => c.url.replace("https://api.test/servers/S1/tournaments/T1/participants", ""))).toEqual(["?limit=100", "?after=P99&limit=100", "?after=short&limit=100", "?after=last&limit=100"]);
  });

  it("pages the log with before, 100 at a time, and a profile 30 at a time", async () => {
    answers.push({ body: [] }, { body: { entries: [], trophies: [] } });
    await fetchLog(client, "S1", "T1", "L9");
    await profileTournaments(client, "U1", "P3");
    expect(calls[0].url).toBe("https://api.test/servers/S1/tournaments/T1/log?before=L9&limit=100");
    expect(calls[1].url).toBe("https://api.test/users/U1/tournaments?after=P3&limit=30");
  });

  it("reports, resolves and links a stream", async () => {
    answers.push({ body: [M] }, { body: { ...M, status: "Disputed" } }, { body: { ...M, status: "Done" } }, { body: { ...M, stream_url: "https://x.tv" } });
    await fetchMatches(client, "S1", "T1");
    await reportScore(client, "S1", "T1", "M1", { score_a: 2, score_b: 1, evidence: [] });
    await resolveMatch(client, "S1", "T1", "M1", { score_a: 2, score_b: 1, winner: "P1", reason: " Screenshot " });
    await setStream(client, "S1", "T1", "M1", " https://x.tv ");
    expect(calls[1]).toMatchObject({ url: "https://api.test/servers/S1/tournaments/T1/matches/M1/report", body: { score_a: 2, score_b: 1 } });
    expect(calls[2].body).toEqual({ score_a: 2, score_b: 1, winner: "P1", reason: "Screenshot" });
    expect(calls[3].body).toEqual({ url: "https://x.tv" });
    expect(getMatches("T1")[0].stream_url).toBe("https://x.tv");
  });

  it("throws the SDK's ApiError, so the server's own sentence shows", async () => {
    answers.push({ status: 403, body: { type: "TournamentsDisabled" } }, { status: 403, body: { type: "LevelRequired", level: 3, feature: "tournament_formats" } });
    const off = await fetchServerTournaments(client, "S1").catch((err: unknown) => err);
    expect(off).toBeInstanceOf(ApiError);
    expect(describeError(off)).toBe("Tournaments are off in this server. Someone with Manage server can turn them on in Server settings.");
    const level = await createTournament(client, "S1", { name: "Cup" }).catch((err: unknown) => err);
    expect(describeError(level)).toBe("This needs a Level 3 server. Wings on the website unlock it; everything saved stays as it is.");
  });
});

describe("Discover and settings", () => {
  it("leaves out the All region, unwraps {tournaments, next} and reads the summary; the cards stay out of the store", async () => {
    answers.push({ body: { tournaments: [{ tournament: T, server_name: "Falcon House", registered: 9, waitlisted: 2, featured: true }], next: "C1" } }, { body: { starting_today: 2, open_registration: 5, live_now: 1 } }, { body: { tournaments: [] } });
    const page = await discoverTournaments(client, { region: "All", game: "Chess" });
    const summary = await discoverSummary(client);
    expect(calls[0].url).toBe("https://api.test/discover/tournaments?game=Chess&limit=50");
    expect(summary).toEqual({ starting_today: 2, open_registration: 5, live_now: 1 });
    expect(page.next).toBe("C1");
    expect(page.list[0]).toMatchObject({ name: "Cup", server_name: "Falcon House", participant_count: 9, waitlist_count: 2, featured: true, referees: [] });
    // a stripped public card never replaces the full tournament
    expect(getTournament("T1")).toBeUndefined();
    const last = await discoverTournaments(client, { after: "C1" });
    expect(calls[2].url).toBe("https://api.test/discover/tournaments?after=C1&limit=50");
    expect(last).toEqual({ list: [], next: undefined });
  });

  it("reads and saves a server's settings and keeps its perks", async () => {
    const settings = { enabled: true, referees: [], public_by_default: false };
    answers.push({ body: { _id: "S1", tournaments: settings, perks: { level: 0, tournaments_active: 1 } } }, { body: { _id: "S1", tournaments: { ...settings, enabled: false } } });
    await fetchSettings(client, "S1");
    expect(getSettings("S1")?.enabled).toBe(true);
    expect(getPerks("S1")?.tournaments_active).toBe(1);
    await saveSettings(client, "S1", { ...settings, enabled: false });
    expect(calls[1]).toMatchObject({ method: "PATCH", url: "https://api.test/servers/S1", body: { tournaments: { enabled: false } } });
    expect(getSettings("S1")?.enabled).toBe(false);
  });
});
