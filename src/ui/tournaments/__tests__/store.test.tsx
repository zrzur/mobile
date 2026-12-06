import { act, renderHook } from "@testing-library/react-native";

import { getPerks, resetPerks } from "@/ui/server/perks";

import {
  applyTournamentEvent,
  attachTournaments,
  getMatches,
  getSettings,
  getTournament,
  keepMatch,
  keepParticipant,
  keepServerList,
  readTournamentEvent,
  resetTournamentStore,
  useParticipants,
  useServerTournaments,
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
