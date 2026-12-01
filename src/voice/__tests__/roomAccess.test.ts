import { canJoinVoice, canLetIn, foundState, isLetIn, isRemoved, isRoomMuted, joinRefusal, mayMoveOut, roomActions, roomGuests, roomRemoved, roomRole, type RoomChannel } from "../roomAccess";

const CONNECT = 1n << 30n;
const SPEAK = 1n << 31n;

function channel(opts: {
  id?: string;
  name?: string;
  perms?: string[];
  serverPerms?: string[];
  members?: Record<string, { a: bigint; d: bigint }>;
  inside?: string[];
}): RoomChannel {
  const perms = new Set(opts.perms ?? ["Connect", "ViewChannel"]);
  const serverPerms = new Set(opts.serverPerms ?? []);
  return {
    id: opts.id ?? "room",
    name: opts.name,
    isVoice: true,
    memberPermissions: opts.members,
    voiceParticipants: new Set(opts.inside ?? []),
    havePermission: ((p: string) => perms.has(p)) as never,
    server: { havePermission: ((p: string) => serverPerms.has(p)) as never },
  };
}

const members = {
  owner: { a: CONNECT, d: 0n },
  guest: { a: CONNECT, d: 0n },
  out: { a: 0n, d: CONNECT },
  quiet: { a: 0n, d: SPEAK },
};

describe("room overrides", () => {
  const c = channel({ members });
  it("reads let in, removed and muted from the member's own bits", () => {
    expect(isLetIn(c, "guest")).toBe(true);
    expect(isLetIn(c, "quiet")).toBe(false);
    expect(isRemoved(c, "out")).toBe(true);
    expect(isRemoved(c, "guest")).toBe(false);
    expect(isRoomMuted(c, "quiet")).toBe(true);
    expect(isRoomMuted(c, "nobody")).toBe(false);
  });
  it("lists only allow-Connect people as let in, never the owner or the removed and muted", () => {
    expect(roomGuests(c, { temporaryFor: "owner" })).toEqual(["guest"]);
    expect(roomRemoved(c, { temporaryFor: "owner" })).toEqual(["out"]);
  });
  it("takes numbers and strings for the bits too", () => {
    const loose = channel({ members: { x: { a: Number(CONNECT), d: 0 } as never, y: { a: "0", d: String(SPEAK) } as never } });
    expect(isLetIn(loose, "x")).toBe(true);
    expect(isRoomMuted(loose, "y")).toBe(true);
  });
});

describe("roomRole", () => {
  it("is the owner's, a moderator's (Manage Permissions) or nobody's", () => {
    expect(roomRole(channel({}), { temporaryFor: "me" }, "me")).toBe("owner");
    expect(roomRole(channel({ perms: ["ManagePermissions"] }), { temporaryFor: "owner" }, "me")).toBe("moderator");
    expect(roomRole(channel({}), { temporaryFor: "owner" }, "me")).toBeUndefined();
    expect(roomRole(channel({ perms: ["ManagePermissions"] }), {}, "me")).toBeUndefined();
  });
});

describe("canJoinVoice / joinRefusal", () => {
  const locked = { temporaryFor: "owner", locked: true };
  it("needs Connect", () => {
    expect(joinRefusal(channel({ perms: [] }), undefined, "me")).toBe("permission");
    expect(canJoinVoice(channel({ perms: [] }), undefined, "me")).toBe(false);
  });
  it("lets everyone into an open room or a plain channel", () => {
    expect(joinRefusal(channel({}), { temporaryFor: "owner" }, "me")).toBeUndefined();
    expect(joinRefusal(channel({}), undefined, "me")).toBeUndefined();
  });
  it("keeps others out of a locked or hidden room", () => {
    expect(joinRefusal(channel({}), locked, "me")).toBe("locked");
    expect(joinRefusal(channel({}), { temporaryFor: "owner", hidden: true }, "me")).toBe("locked");
  });
  it("lets the owner, the people let in and server moderators in", () => {
    expect(canJoinVoice(channel({ members }), locked, "owner")).toBe(true);
    expect(canJoinVoice(channel({ members }), locked, "guest")).toBe(true);
    expect(canJoinVoice(channel({ serverPerms: ["MoveMembers"] }), locked, "me")).toBe(true);
  });
  it("keeps a removed person out even as a moderator", () => {
    expect(canJoinVoice(channel({ members, serverPerms: ["MoveMembers"] }), locked, "out")).toBe(false);
  });
});

describe("foundState", () => {
  const room = { temporaryFor: "owner" };
  const here = channel({ id: "room", members, inside: ["inside"] });
  const other = channel({ id: "other", name: "Lounge", inside: ["away"] });
  const hiddenOther = channel({ id: "secret", name: "Secret", perms: [], inside: ["ghost"] });
  it("names the owner, who is here, removed, let in, elsewhere or free", () => {
    expect(foundState(here, room, "owner", [])).toEqual({ kind: "owner" });
    expect(foundState(here, room, "inside", [])).toEqual({ kind: "here" });
    expect(foundState(here, room, "out", [])).toEqual({ kind: "removed" });
    expect(foundState(here, room, "guest", [])).toEqual({ kind: "letIn" });
    expect(foundState(here, room, "away", [here, other])).toEqual({ kind: "elsewhere", room: "Lounge" });
    expect(foundState(here, room, "free", [here, other])).toEqual({ kind: "free" });
  });
  it("never names a room this user can't see", () => {
    expect(foundState(here, room, "ghost", [hiddenOther])).toEqual({ kind: "free" });
  });
  it("offers Let in to the free, the elsewhere and the removed", () => {
    expect(canLetIn({ kind: "free" })).toBe(true);
    expect(canLetIn({ kind: "elsewhere", room: "x" })).toBe(true);
    expect(canLetIn({ kind: "removed" })).toBe(true);
    expect(canLetIn({ kind: "letIn" })).toBe(false);
    expect(canLetIn({ kind: "here" })).toBe(false);
    expect(canLetIn({ kind: "owner" })).toBe(false);
  });
});

describe("mayMoveOut", () => {
  it("needs server Move Members out of a temporary room", () => {
    expect(mayMoveOut(true, false, false)).toBe(true);
    expect(mayMoveOut(true, true, false)).toBe(false);
    expect(mayMoveOut(true, true, true)).toBe(true);
    expect(mayMoveOut(false, true, true)).toBe(false);
  });
});

describe("roomActions", () => {
  it("calls the room routes", async () => {
    const calls: string[] = [];
    const api = {
      patch: async (path: string, body: unknown) => calls.push(`PATCH ${path} ${JSON.stringify(body)}`),
      put: async (path: string) => calls.push(`PUT ${path}`),
      delete: async (path: string) => calls.push(`DELETE ${path}`),
    };
    const actions = roomActions(api, "c1");
    await actions.edit({ locked: true });
    await actions.letIn("u");
    await actions.takeBack("u");
    await actions.remove("u");
    await actions.mute("u");
    await actions.unmute("u");
    expect(calls).toEqual([
      'PATCH /channels/c1/room {"locked":true}',
      "PUT /channels/c1/room/guests/u",
      "DELETE /channels/c1/room/guests/u",
      "PUT /channels/c1/room/removed/u",
      "PUT /channels/c1/room/muted/u",
      "DELETE /channels/c1/room/muted/u",
    ]);
  });
});
