/**
 * Zrzur Shield (web: components/client/shield.ts): protections for the
 * person receiving a message, not rules for the sender. Nothing here warns,
 * limits or reports anyone; it only decides what the signed-in person sees.
 *
 * - Message requests: a direct message someone who isn't a friend started
 *   waits in "Message requests" until it is accepted (the server marks it
 *   with `request_for`).
 * - Media from people who aren't friends, in direct messages and groups, is
 *   blurred or hidden. On by default under 18 (blur or hide, never shown as
 *   is); off by default for adults, who may turn it on.
 */

/** Whether the signed-in person is under 18 (or below the minimum age), as the server worked it out */
export function isUnder18(band: string | null | undefined): boolean {
  return band === "teen" || band === "under_minimum";
}

/**
 * Whether a conversation waits in Message requests for the signed-in person
 * (web isPendingRequest). Once they are friends it is an ordinary
 * conversation, accepted or not.
 */
export function isPendingRequest(input: {
  type: string | undefined;
  requestFor: string | undefined;
  selfId: string | undefined;
  relationship: string | undefined;
}): boolean {
  return input.type === "DirectMessage" && !!input.requestFor && input.requestFor === input.selfId && input.relationship !== "Friend";
}

/** What Zrzur Shield does with media from people who aren't friends */
export type MediaShieldMode = "off" | "blur" | "block";

/** A saved choice, or undefined for anything else */
export function cleanMode(value: unknown): MediaShieldMode | undefined {
  return value === "off" || value === "blur" || value === "block" ? value : undefined;
}

/**
 * The media choice in force: under 18 it is blur unless hiding was chosen
 * (it can't be turned off); adults have it off until they choose
 */
export function mediaShieldMode(saved: MediaShieldMode | undefined, minor: boolean): MediaShieldMode {
  if (minor) return saved === "block" ? "block" : "blur";
  return saved ?? "off";
}

/**
 * How media is shown, from where it was sent and who sent it: covered only
 * in direct messages and groups, and never for your own media or a friend's
 */
export function mediaShield(input: {
  mode: MediaShieldMode;
  channelType?: string;
  fromSelf: boolean;
  fromFriend: boolean;
}): "blur" | "block" | undefined {
  if (input.mode === "off") return undefined;
  if (input.channelType !== "DirectMessage" && input.channelType !== "Group") return undefined;
  if (input.fromSelf || input.fromFriend) return undefined;
  return input.mode;
}

/**
 * A change to the message request marks: `requestFor` is the id it waits
 * for, `null` when it was accepted or the conversation went away
 */
export type RequestChange = { id: string; requestFor: string | null };

type RawChannel = { _id?: unknown; channel_type?: unknown; request_for?: unknown };

function fromChannel(raw: RawChannel): RequestChange | undefined {
  if (typeof raw?._id !== "string" || raw.channel_type !== "DirectMessage") return undefined;
  return { id: raw._id, requestFor: typeof raw.request_for === "string" ? raw.request_for : null };
}

/**
 * The installed SDK drops `request_for` when it builds its channels, so the
 * marks are read from the gateway's own events (and `GET /users/dms`):
 * Ready, ChannelCreate, ChannelUpdate (`RequestFor` cleared when accepted),
 * ChannelDelete and Bulk.
 */
export function requestChanges(event: unknown): RequestChange[] {
  if (!event || typeof event !== "object") return [];
  const e = event as { type?: unknown; channels?: unknown; id?: unknown; data?: { request_for?: unknown }; clear?: unknown; v?: unknown };
  switch (e.type) {
    case "Ready":
      return Array.isArray(e.channels) ? channelsChanges(e.channels) : [];
    case "ChannelCreate": {
      const change = fromChannel(e as RawChannel);
      return change ? [change] : [];
    }
    case "ChannelUpdate": {
      if (typeof e.id !== "string") return [];
      if (Array.isArray(e.clear) && e.clear.includes("RequestFor")) return [{ id: e.id, requestFor: null }];
      const next = e.data?.request_for;
      return typeof next === "string" ? [{ id: e.id, requestFor: next }] : [];
    }
    case "ChannelDelete":
      return typeof e.id === "string" ? [{ id: e.id, requestFor: null }] : [];
    case "Bulk":
      return Array.isArray(e.v) ? e.v.flatMap(requestChanges) : [];
    default:
      return [];
  }
}

/** The marks of a list of raw channels (Ready, `GET /users/dms`) */
export function channelsChanges(channels: unknown[]): RequestChange[] {
  return channels.flatMap((c) => {
    const change = fromChannel(c as RawChannel);
    return change ? [change] : [];
  });
}
