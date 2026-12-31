import { cleanStatus, maySetStatus, NO_LIVE, offeredReactions, probeRoomRoutes, readLiveEvent, resetRoomLive, type RoomLive, roomRoutes, setRoomStatus, watchersOf, WatchingReport } from "../roomLive";

const nobody = () => true;
const somebody = () => false;
const read = (live: RoomLive, event: unknown, emptied: () => boolean = somebody) => readLiveEvent(live, event, emptied, 1000);

describe("the live parts of a voice room", () => {
  afterEach(resetRoomLive);

  it("follows a room's status line from Ready, a change, and the last person leaving", () => {
    let live = read(NO_LIVE, { type: "Ready", voice_states: [{ id: "R", status: "Ranked", participants: [{ id: "a", watching: ["b"] }, { id: "b" }] }] });
    expect(live.status).toEqual({ R: "Ranked" });
    expect(watchersOf(live, "R", "b")).toEqual(["a"]);
    live = read(live, { type: "VoiceStatusUpdate", id: "R", status: "Chess", user: "a" });
    expect(live.status.R).toBe("Chess");
    live = read(live, { type: "VoiceChannelLeave", id: "R", user: "a" });
    expect(live.status.R).toBe("Chess");
    expect(watchersOf(live, "R", "b")).toEqual([]);
    live = read(live, { type: "VoiceChannelLeave", id: "R", user: "b" }, nobody);
    expect(live.status).toEqual({});
    live = read(read(live, { type: "VoiceStatusUpdate", id: "R", status: "x" }), { type: "VoiceStatusUpdate", id: "R" });
    expect(live.status).toEqual({});
  });

  it("knows who has whose screen open, never the person sharing", () => {
    let live = read(NO_LIVE, { type: "VoiceChannelJoin", id: "R", state: { id: "a" } });
    expect(live).toBe(NO_LIVE);
    live = read(live, { type: "UserVoiceStateUpdate", channel_id: "R", id: "a", data: { watching: ["s"] } });
    live = read(live, { type: "UserVoiceStateUpdate", channel_id: "R", id: "s", data: { watching: ["s"] } });
    live = read(live, { type: "UserVoiceStateUpdate", channel_id: "R", id: "a", data: { camera: true } });
    expect(watchersOf(live, "R", "s")).toEqual(["a"]);
    expect(watchersOf(live, "other", "s")).toEqual([]);
    live = read(live, { type: "UserVoiceStateUpdate", channel_id: "R", id: "a", data: { watching: [] } });
    expect(watchersOf(live, "R", "s")).toEqual([]);
  });

  it("keeps one reaction for each person, the newest", () => {
    let live = read(NO_LIVE, { type: "VoiceReaction", channel_id: "R", user: "a", emoji: "👍" });
    live = read(live, { type: "VoiceReaction", channel_id: "R", user: "a", emoji: "🎉" });
    expect(live.reactions.a).toEqual({ channel: "R", emoji: "🎉", at: 1000, serial: 2 });
  });

  it("offers yours first and none twice", () => {
    const list = offeredReactions(["🔥", "❤"]);
    expect(list).toHaveLength(8);
    expect(list.slice(0, 3)).toEqual(["🔥", "❤", "👍"]);
    expect(list.filter((e) => e.startsWith("❤"))).toHaveLength(1);
  });

  it("lets the people in the room, or who manages it, set the status", () => {
    const room = { voice: true, stage: false, people: 2, inRoom: true, manage: false, speak: true };
    expect(maySetStatus(room)).toBe(true);
    expect(maySetStatus({ ...room, inRoom: false })).toBe(false);
    expect(maySetStatus({ ...room, inRoom: false, manage: true })).toBe(true);
    expect(maySetStatus({ ...room, stage: true })).toBe(false);
    expect(maySetStatus({ ...room, manage: true, people: 0 })).toBe(false);
    expect(cleanStatus("  two\n lines ")).toBe("two lines");
  });

  it("shows the buttons only where the server knows the routes", async () => {
    const client = (error: unknown) => ({ api: { post: jest.fn(async () => Promise.reject(error)), put: jest.fn(async () => Promise.reject(error)) } });
    await probeRoomRoutes(client({ status: 404, type: "NotFound" }) as never, "R");
    await probeRoomRoutes(client({ status: 404, type: "Unknown" }) as never, "R");
    await probeRoomRoutes(client(new TypeError("offline")) as never, "R");
    expect(roomRoutes.get()).toEqual({ reactions: false, status: false });
    const known = client({ status: 400, type: "InvalidOperation" });
    await probeRoomRoutes(known as never, "R");
    await probeRoomRoutes(known as never, "R");
    expect(known.api.post).toHaveBeenCalledTimes(1);
    expect(roomRoutes.get()).toEqual({ reactions: true, status: true });
    // gone again (another server version): away without a word
    await setRoomStatus(client({ status: 404, type: "NotFound" }) as never, "R", "x");
    expect(roomRoutes.get().status).toBe(false);
    await expect(setRoomStatus(client({ status: 403, type: "MissingPermission" }) as never, "R", "x")).rejects.toMatchObject({ type: "MissingPermission" });
  });

  it("reports the open screens once, when they settled", () => {
    jest.useFakeTimers();
    const told: string[][] = [];
    const report = new WatchingReport((ids) => told.push(ids));
    report.set(["b", "a", "b"]);
    jest.advanceTimersByTime(600);
    report.set([]);
    jest.advanceTimersByTime(100);
    report.set(["a", "b"]);
    jest.advanceTimersByTime(5000);
    report.set(["b", "a"]);
    jest.advanceTimersByTime(5000);
    report.set([]);
    jest.advanceTimersByTime(5000);
    expect(told).toEqual([["a", "b"], []]);
    jest.useRealTimers();
  });
});
