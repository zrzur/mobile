/**
 * The chat of a voice room (web voice/rooms/roomChat.ts, proposal 0004):
 * one chat per room, chosen by the server, the same for everyone in the
 * call, here, on the web and in Zrzur Voice.
 *
 * - default: the room's own messages (a voice room is a text channel too)
 * - or a text channel of the same server linked to the room (`voice.chat`)
 *
 * A link the reader cannot follow (the channel is gone, not loaded, not
 * visible to them, or no longer a plain text channel) falls back to the
 * room's own messages, and the app says so.
 *
 * The SDK this app ships drops `voice.chat`; the linked id comes from the
 * raw channel data (ui/app/roomMarks).
 */

/** The parts of a channel these rules look at */
export type ChatChannel = {
  id: string;
  type: string;
  serverId?: string;
  isVoice: boolean;
  isThread: boolean;
  isForum: boolean;
  havePermission(permission: "ViewChannel"): boolean;
};

/**
 * Whether a channel can be a voice room's chat: a server text channel that
 * holds messages (not a voice room, a thread or a forum), other than the
 * room, in the room's server
 */
export function isChatCandidate(room: ChatChannel, channel: ChatChannel): boolean {
  return (
    channel.type === "TextChannel" &&
    channel.id !== room.id &&
    !!room.serverId &&
    channel.serverId === room.serverId &&
    !channel.isVoice &&
    !channel.isThread &&
    !channel.isForum
  );
}

export type RoomChat = {
  /** The channel whose messages are shown and written to */
  channelId: string;
  /** A linked text channel is shown (not the room's own messages) */
  linked: boolean;
  /** A chat is linked, but this reader cannot be shown it */
  fallback: boolean;
};

/**
 * The chat to show for a voice room
 * @param room Voice room
 * @param linkedId The room's `voice.chat`, if any
 * @param lookup Finds a channel the session knows
 */
export function roomChat(room: ChatChannel, linkedId: string | undefined, lookup: (id: string) => ChatChannel | undefined): RoomChat {
  if (!linkedId) return { channelId: room.id, linked: false, fallback: false };
  const target = lookup(linkedId);
  if (target && isChatCandidate(room, target) && target.havePermission("ViewChannel")) {
    return { channelId: target.id, linked: true, fallback: false };
  }
  return { channelId: room.id, linked: false, fallback: true };
}
