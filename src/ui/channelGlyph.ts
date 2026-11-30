import type { Channel } from "@zrzur/sdk/solid";

import type { IconName } from "./Icon";

/**
 * What kind of room a channel is, as one icon (web: texteditor/channelGlyph.ts,
 * the same marks in the same order as its channel list). The server's rules
 * channel is the solid book ("rules", web RulesIcon) wherever it shows: the
 * list, the channel header, suggestions, settings, even when it is also an
 * announcement channel.
 */
export function channelGlyph(channel: Channel, rulesId?: string): IconName {
  const c = channel as Channel & { ticket?: unknown; isRoomMaker?: boolean; voice?: { locked?: boolean } };
  const rules = rulesId ?? (channel.server as { rulesChannelId?: string } | undefined)?.rulesChannelId;
  if (rules && rules === channel.id) return "rules";
  if (c.announcement) return "megaphone";
  if (c.isForum) return "note-pencil";
  if (c.ticket) return "ticket";
  if (c.isRoomMaker) return "speaker-plus";
  if (c.voice?.locked) return "lock-simple";
  if (c.isVoice) return c.isStage ? "waveform" : "speaker-high";
  return "hash";
}
