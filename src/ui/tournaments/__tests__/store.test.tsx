import { act, renderHook } from "@testing-library/react-native";

import { forgetAccountData } from "@/lib/signOut";
import { getPerks, keepPerks, resetPerks } from "@/ui/server/perks";

import {
  applyTournamentEvent,
  askedSettings,
  attachTournaments,
  forgetTournamentData,
  getMatches,
  getSettings,
  getTournament,
  keepMatch,
  keepParticipant,
  keepServerList,
  keepStandings,
  keepTournament,
  readTournamentEvent,
  resetTournamentStore,
  useParticipants,
  useRefreshTick,
  useServerLoaded,
  useServerTournaments,
  useStandings,
} from "../store";

jest.mock("@/client/ClientProvider", () => ({ useClient: () => ({}) }));

const T = { _id: "T1", server: "S1", name: "Cup", status: "Registration", starts_at: "2026-12-10T18:00:00Z" } as never;

beforeEach(() => {
  resetTournamentStore();
  resetPerks();
});

describe("gateway events", () => {
  it("reads a whole tournament in each usual shape", () => {
    expect(readTournamentEvent({ type: "TournamentUpdate", ...(T as object) })).toMatchObject({ kind: "tournament", id: "T1", full: { name: "Cup" } });
    expect(readTournamentEvent({ type: "TournamentUpdate", tournament: T })).toMatchObject({ kind: "tournament", full: { _id: "T1" } });
    expect(readTournamentEvent({ type: "TournamentUpdate", id: "T1", data: { status: "Running" }, clear: ["AnnounceChannel"] })).toEqual({
      kind: "tournament",
      id: "T1",
      data: { status: "Running" },
      clear: ["AnnounceChannel"],
    });
    expect(readTournamentEvent({ type: "TournamentDelete", id: "T1" })).toEqual({ kind: "delete", id: "T1" });
    expect(readTournamentEvent({ type: "Message" })).toBeUndefined();
  });

  it("applies updates, clears and deletes", () => {
    keepServerList("S1", [{ ...(T as object), announce_channel: "C1" } as never]);
    applyTournamentEvent(readTournamentEvent({ type: "TournamentUpdate", id: "T1", data: { status: "Running" }, clear: ["AnnounceChannel"] })!);
    expect(getTournament("T1")).toMatchObject({ status: "Running" });
    expect(getTournament("T1")).not.toHaveProperty("announce_channel");
    applyTournamentEvent({ kind: "delete", id: "T1" });
    expect(getTournament("T1")).toBeUndefined();
  });

  it("keeps participants and matches from their events", () => {
    const p = { _id: "P1", tournament: "T1", members: ["u"], status: "Registered" };
    applyTournamentEvent(readTournamentEvent({ type: "TournamentParticipantUpdate", participant: p })!);
    keepMatch({ _id: "M1", tournament: "T1", round: 0, position: 0, status: "Ready", reports: {} } as never);
    applyTournamentEvent(readTournamentEvent({ type: "TournamentMatchUpdate", id: "M1", data: { status: "Done" } })!);
    expect(getMatches("T1")[0].status).toBe("Done");
  });

  it("listens once per client and reads settings and perks from Ready and ServerUpdate", () => {
    const handlers: ((e: unknown) => void)[] = [];
    const client = { events: { on: (_: string, fn: (e: unknown) => void) => handlers.push(fn) } };
    attachTournaments(client);
    attachTournaments(client);
    expect(handlers).toHaveLength(1);
    handlers[0]({ type: "Ready", servers: [{ _id: "S1", tournaments: { enabled: true, referees: [], public_by_default: false }, perks: { level: 3 } }, { _id: "S2" }] });
    expect(getSettings("S1")?.enabled).toBe(true);
    expect(getSettings("S2")).toBeNull();
    expect(getPerks("S1")?.level).toBe(3);
    handlers[0]({ type: "ServerUpdate", id: "S1", data: {}, clear: ["Tournaments"] });
    expect(getSettings("S1")).toBeNull();
    handlers[0]({ type: "TournamentUpdate", ...(T as object) });
    expect(getTournament("T1")).toBeDefined();
  });
});

describe("hooks", () => {
  it("hand out the same list while nothing changed, and follow changes", async () => {
    const { result, rerender } = await renderHook(() => useServerTournaments("S1"));
    const empty = result.current;
    await rerender({});
    expect(result.current).toBe(empty);
    await act(async () => keepServerList("S1", [T]));
    expect(result.current.map((t) => t._id)).toEqual(["T1"]);
  });

  it("follow a tournament's participants", async () => {
    const { result } = await renderHook(() => useParticipants("T1"));
    expect(result.current).toEqual([]);
    await act(async () => keepParticipant({ _id: "P1", tournament: "T1", members: [], invited: [], status: "Registered" } as never));
    expect(result.current).toHaveLength(1);
  });
});

describe("review fixes (store)", () => {
  const P = { _id: "P1", tournament: "T1", server: "S1", name: "A", captain: "u", members: ["u"], invited: [], status: "Registered", created_at: "" } as never;
  it("the gateway's Ready fetches the lists again and bumps what screens show", async () => {
    const handlers: ((e: unknown) => void)[] = [];
    const client = { events: { on: (_: string, f: (e: unknown) => void) => handlers.push(f) } };
    keepServerList("S1", [T]);
    const tick = await renderHook(() => useRefreshTick());
    const loaded = await renderHook(() => useServerLoaded("S1"));
    const before = tick.result.current;
    attachTournaments(client);
    await act(async () => handlers[0]({ type: "Ready", servers: [] }));
    expect(tick.result.current).toBe(before + 1);
    expect(loaded.result.current).toBe(false);
    // the list itself stays on screen while it is fetched again
    expect(getTournament("T1")).toBeDefined();
  });
  it("a whole participant replaces the old one; answers alone stay", async () => {
    keepParticipant({ ...(P as object), dq_reason: "x", answers: [{ question: "q", value: "v" }] } as never);
    keepParticipant(P);
    const list = (await renderHook(() => useParticipants("T1"))).result.current;
    expect(list[0].dq_reason).toBeUndefined();
    expect(list[0].answers).toEqual([{ question: "q", value: "v" }]);
  });
  it("a new result makes the server's table old", async () => {
    const M = { _id: "M1", tournament: "T1", bracket: "League", round: 0, position: 0, best_of: 1, status: "Running", reports: {} } as never;
    keepMatch(M);
    keepStandings("T1", [[{ participant: "P1", played: 1, wins: 1, losses: 0, score_for: 2, score_against: 0 }]]);
    const tables = await renderHook(() => useStandings("T1"));
    expect(tables.result.current[0]).toHaveLength(1);
    await act(async () => keepMatch({ ...(M as object), status: "Done", result: { score_a: 1, score_b: 0, winner: "P1", decided: "Agreed" } } as never));
    expect(tables.result.current.some((rows: unknown[]) => rows.length)).toBe(false);
  });
  it("sign-out forgets the tournaments, the settings asked for and the perks", async () => {
    keepTournament(T);
    askedSettings.add("S1");
    keepPerks("S1", { level: 3 });
    forgetTournamentData();
    expect(getTournament("T1")).toBeUndefined();
    expect(askedSettings.size).toBe(0);
    expect(getPerks("S1")).toBeUndefined();
  });
});

describe("sign-out", () => {
  it("the store forgets itself when the account signs out", () => {
    keepTournament(T);
    askedSettings.add("S1");
    forgetAccountData();
    expect(getTournament("T1")).toBeUndefined();
    expect(askedSettings.size).toBe(0);
  });
});
