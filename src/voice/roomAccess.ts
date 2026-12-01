/**
 * Who may do what in a member's temporary room, as the server decides it
 * (`crates/delta/src/routes/channels/voice_rooms.rs`; web roomAccess.ts):
 *
 * - its owner (`voice.temporary_for`, which moves with a hand-over) controls it
 * - a moderator, someone who manages permissions in it, controls it too
 * - everyone else, also the people inside, controls nothing
 *
 * A locked room takes Connect from every role, a hidden one View as well;
 * only the owner, the people let in, and moderators (Move Members in the
 * server) still get in. The SDK's calculator does not know that rule, and
 * the SDK this app ships does not read the room fields either, so they are
 * passed in (`RoomFacts`, from `useRoomInfo` or the channel list's marks).
 *
 * Someone's own override in the room says the rest:
 * let in = allow Connect, removed = deny Connect, muted here = deny Speak.
 */

const CONNECT = 1n << 30n;
const SPEAK = 1n << 31n;

/** The room fields the SDK leaves out (see `RoomInfo`) */
export type RoomFacts = { temporaryFor?: string; locked?: boolean; hidden?: boolean };

/** The parts of a channel these rules read (the SDK's `Channel`) */
export type RoomChannel = {
  id: string;
  name?: string;
  isVoice?: boolean;
  memberPermissions?: Record<string, { a: bigint | number | string; d: bigint | number | string }>;
  voiceParticipants: { has(id: string): boolean };
  havePermission(...permission: never[]): boolean;
  server?: { havePermission(...permission: never[]): boolean } | undefined;
};

const has = (target: { havePermission(...permission: never[]): boolean } | undefined, permission: string) =>
  !!target && (target.havePermission as (...p: string[]) => boolean)(permission);

/** The owner's say, a moderator's, or none */
export type RoomRole = "owner" | "moderator";

export function roomRole(channel: RoomChannel | undefined, room: RoomFacts | undefined, userId: string | undefined): RoomRole | undefined {
  if (!channel || !room?.temporaryFor || !userId) return;
  if (room.temporaryFor === userId) return "owner";
  if (has(channel, "ManagePermissions")) return "moderator";
}

function toBig(value: bigint | number | string | undefined): bigint {
  try {
    return BigInt(value ?? 0);
  } catch {
    return 0n;
  }
}

/** Someone's own override in the room, as bits */
function overrideOf(channel: RoomChannel, userId: string) {
  const entry = channel.memberPermissions?.[userId];
  return { a: toBig(entry?.a), d: toBig(entry?.d) };
}

/** Let in: may see and join the room while it is locked or hidden */
export function isLetIn(channel: RoomChannel, userId: string) {
  return (overrideOf(channel, userId).a & CONNECT) !== 0n;
}

/** Removed by the room's owner: kept out until let in again */
export function isRemoved(channel: RoomChannel, userId: string) {
  return (overrideOf(channel, userId).d & CONNECT) !== 0n;
}

/** Muted in this room only */
export function isRoomMuted(channel: RoomChannel, userId: string) {
  return (overrideOf(channel, userId).d & SPEAK) !== 0n;
}

/** Everyone the room was opened to, its owner aside */
export function roomGuests(channel: RoomChannel, room: RoomFacts | undefined): string[] {
  return Object.keys(channel.memberPermissions ?? {}).filter((id) => id !== room?.temporaryFor && isLetIn(channel, id));
}

/** Everyone removed from the room */
export function roomRemoved(channel: RoomChannel, room: RoomFacts | undefined): string[] {
  return Object.keys(channel.memberPermissions ?? {}).filter((id) => id !== room?.temporaryFor && isRemoved(channel, id));
}

/**
 * Whether this user can join the voice channel. For a temporary room the
 * server's lock rule is applied on top of what the SDK works out.
 */
export function canJoinVoice(channel: RoomChannel, room: RoomFacts | undefined, userId: string | undefined) {
  if (!has(channel, "Connect")) return false;
  if (!room?.temporaryFor || !userId || !(room.locked || room.hidden)) return true;
  if (room.temporaryFor === userId) return true;
  if (isRemoved(channel, userId)) return false;
  if (isLetIn(channel, userId)) return true;
  // the server's owner, administrators and moderators still get in
  return has(channel.server, "MoveMembers");
}

/**
 * Why this user can't join: no Connect at all, or a room its owner locked
 * (and did not let them into). Nothing when they can.
 */
export function joinRefusal(channel: RoomChannel, room: RoomFacts | undefined, userId: string | undefined): "permission" | "locked" | undefined {
  if (!has(channel, "Connect")) return "permission";
  if (!canJoinVoice(channel, room, userId)) return "locked";
}

/** What a person found by the room's search is, seen from this room */
export type FoundState = { kind: "owner" } | { kind: "here" } | { kind: "letIn" } | { kind: "removed" } | { kind: "elsewhere"; room: string } | { kind: "free" };

/**
 * Where someone is, for the search in the room's controls. Only rooms this
 * user can see are named: a hidden room another member is in stays unnamed.
 */
export function foundState(channel: RoomChannel, room: RoomFacts | undefined, userId: string, others: RoomChannel[]): FoundState {
  if (userId === room?.temporaryFor) return { kind: "owner" };
  if (channel.voiceParticipants.has(userId)) return { kind: "here" };
  if (isRemoved(channel, userId)) return { kind: "removed" };
  const elsewhere = others.find((other) => other.id !== channel.id && other.isVoice && has(other, "ViewChannel") && other.voiceParticipants.has(userId));
  if (elsewhere) return { kind: "elsewhere", room: elsewhere.name ?? "" };
  if (isLetIn(channel, userId)) return { kind: "letIn" };
  return { kind: "free" };
}

/** Whether the search offers to let this person in (again) */
export function canLetIn(state: FoundState) {
  return state.kind === "free" || state.kind === "elsewhere" || state.kind === "removed";
}

/**
 * Moving someone out of a voice channel: Move Members there, and out of a
 * member's temporary room also Move Members in the server (web
 * rtc/moderation.ts; the room's owner removes people with the room's own
 * controls instead).
 */
export function mayMoveOut(channelMoveMembers: boolean, temporary: boolean, serverMoveMembers: boolean) {
  return channelMoveMembers && (!temporary || serverMoveMembers);
}

type RoomApi = {
  patch(path: string, body: unknown): Promise<unknown>;
  put(path: string): Promise<unknown>;
  delete(path: string): Promise<unknown>;
};

/** The room's own routes, newer than the SDK's route list */
export function roomActions(api: unknown, channelId: string) {
  const http = api as RoomApi;
  const base = `/channels/${channelId}/room`;
  return {
    edit: (data: { locked?: boolean; hidden?: boolean; owner?: string }) => http.patch(base, data),
    /** may join and see the room while it is locked or hidden (also takes a removal back) */
    letIn: (userId: string) => http.put(`${base}/guests/${userId}`),
    takeBack: (userId: string) => http.delete(`${base}/guests/${userId}`),
    /** out of the call, and kept out until let in again */
    remove: (userId: string) => http.put(`${base}/removed/${userId}`),
    mute: (userId: string) => http.put(`${base}/muted/${userId}`),
    unmute: (userId: string) => http.delete(`${base}/muted/${userId}`),
  };
}
