import { useLingui } from "@lingui/react/macro";
import type { Channel, Client } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { memo, useMemo } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/auth/parts";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { searchEmoji } from "@/ui/emoji/data";

import { customEmoji, MASS_MENTIONS, type MassMention, mentionChannel, mentionRole, mentionUser, rank, type Trigger } from "./autocomplete";
import { type BuiltinCommand, builtinMatches } from "./format/builtinCommands";
import { radius } from "@/theme/tokens";
import type { IconName } from "@/ui/Icon";

export type Suggestion =
  | { kind: "user"; id: string; name: string; username: string; avatar?: string; insert: string }
  | { kind: "role"; id: string; name: string; colour?: string; insert: string }
  | { kind: "channel"; id: string; name: string; icon: IconName; url?: string; insert: string }
  | { kind: "mass"; id: MassMention; name: string; insert: string }
  | { kind: "builtin"; id: string; name: string; command: BuiltinCommand; insert: string }
  | { kind: "emoji"; key: string; name: string; text?: string; url?: string; insert: string };

/**
 * What kind of room a channel is, as one icon (web texteditor/channelGlyph.ts):
 * the marks of the channel list, so a suggestion tells rooms apart at a glance
 */
export function channelGlyph(channel: Channel): IconName {
  const c = channel as Channel & { ticket?: unknown; isRoomMaker?: boolean; voice?: { locked?: boolean } };
  const rules = (channel.server as { rulesChannelId?: string } | undefined)?.rulesChannelId;
  if (rules && rules === channel.id) return "book-check";
  if (c.announcement) return "megaphone";
  if (c.isForum) return "note-pencil";
  if (c.ticket) return "ticket";
  if (c.isRoomMaker) return "speaker-plus";
  if (c.voice?.locked) return "lock-simple";
  if (c.isVoice) return c.isStage ? "waveform" : "speaker-high";
  return "hash";
}

const LIMIT = 6;

/** What fits the typed word (web: autoComplete search space: server members, roles and channels, or the group's people) */
export function suggestionsFor(client: Client, channel: Channel, trigger: Trigger): Suggestion[] {
  const server = channel.server;
  if (trigger.operator === "/") {
    // the app's own commands, in every chat (web CommandPicker builtins)
    return builtinMatches(trigger.query).map((command) => ({ kind: "builtin" as const, id: command.name, name: `/${command.name}`, command, insert: `/${command.name}` }));
  }
  if (trigger.operator === "@") {
    const people: Suggestion[] = [];
    if (server) {
      const members = client.serverMembers.filter((m) => m.id.server === server.id && !!m.user);
      for (const m of rank(members, trigger.query, (x) => [x.nickname, x.user?.displayName, x.user?.username], LIMIT)) {
        const u = m.user!;
        people.push({ kind: "user", id: u.id, name: m.nickname ?? u.displayName ?? u.username, username: u.username, avatar: m.avatarURL ?? u.avatarURL, insert: mentionUser(u.id) });
      }
      // @everyone and @here after the people, for those who may ping them (web massMentions)
      if (channel.havePermission("MentionEveryone")) {
        for (const id of rank(MASS_MENTIONS, trigger.query, (x) => [x], 2)) people.push({ kind: "mass", id, name: `@${id}`, insert: `@${id}` });
      }
      const roles = rank(server.orderedRoles, trigger.query, (r) => [r.name], 3);
      for (const r of roles) people.push({ kind: "role", id: r.id, name: r.name, colour: r.colour && !r.colour.includes("gradient") ? r.colour : undefined, insert: mentionRole(r.id) });
    } else {
      for (const u of rank(channel.recipients, trigger.query, (x) => [x.displayName, x.username], LIMIT)) {
        people.push({ kind: "user", id: u.id, name: u.displayName ?? u.username, username: u.username, avatar: u.avatarURL, insert: mentionUser(u.id) });
      }
    }
    return people.slice(0, LIMIT + 5);
  }
  if (trigger.operator === "#") {
    if (!server) return [];
    const channels = server.channels.filter((c) => c.type === "TextChannel" && !c.isVoiceRoom);
    return rank(channels, trigger.query, (c) => [c.name], LIMIT).map((c) => ({ kind: "channel" as const, id: c.id, name: c.name, icon: channelGlyph(c), url: c.iconURL, insert: mentionChannel(c.id) }));
  }
  const out: Suggestion[] = [];
  const cdn = client.configuration?.features?.autumn?.url?.replace(/\/$/, "");
  const needle = trigger.query.toLowerCase();
  const servers = server ? [server, ...client.servers.toList().filter((s) => s.id !== server.id)] : client.servers.toList();
  for (const s of servers) {
    for (const e of s.emojis) {
      if (out.length >= 3) break;
      if (e.name.toLowerCase().startsWith(needle)) out.push({ kind: "emoji", key: `c:${e.id}`, name: e.name, url: cdn ? `${cdn}/emojis/${e.id}` : undefined, insert: customEmoji(e.id) });
    }
  }
  for (const d of searchEmoji(needle, LIMIT)) out.push({ kind: "emoji", key: `u:${d.emoji}`, name: d.shorthands[0], text: d.emoji, insert: d.emoji });
  return out.slice(0, LIMIT + 2);
}

/**
 * The suggestion list above the message box (web: floating/AutoComplete):
 * at most 44 px rows, tap one to put it in.
 */
export const Suggestions = memo(function Suggestions({ channel, trigger, onPick }: { channel: Channel; trigger: Trigger; onPick: (s: Suggestion) => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const list = useMemo(() => suggestionsFor(client, channel, trigger), [client, channel, trigger]);
  if (!list.length) return null;
  const title = trigger.operator === "@" ? t`Members` : trigger.operator === "#" ? t`Channels` : trigger.operator === "/" ? t`Commands` : t`Emoji`;
  /** what a suggestion says under or beside its name */
  const detail = (s: Suggestion) => {
    if (s.kind === "mass") return s.id === "everyone" ? t`Everyone in this channel` : t`Everyone online in this channel`;
    if (s.kind !== "builtin") return undefined;
    const face = s.command.face;
    switch (s.command.name) {
      case "me":
        return t`Sends your message in italics, as something you do.`;
      case "spoiler":
        return t`Hides your message until someone clicks it.`;
      default:
        return t`Adds ${face} to your message.`;
    }
  };
  return (
    <View
      testID="composer-suggestions"
      accessibilityRole="list"
      accessibilityLabel={title}
      style={{ maxHeight: 264, borderRadius: radius.lg, backgroundColor: palette.floating, borderWidth: 1, borderColor: palette.popoverBorder, overflow: "hidden" }}
    >
      <ScrollView keyboardShouldPersistTaps="always" bounces={false}>
        {list.map((s, i) => (
          <Pressable
            key={s.kind === "emoji" ? s.key : `${s.kind}-${s.id}`}
            testID={`suggestion-${i}`}
            accessibilityRole="button"
            accessibilityLabel={s.name}
            accessibilityHint={detail(s)}
            onPress={() => onPick(s)}
            style={({ pressed }) => ({ minHeight: s.kind === "builtin" ? 52 : 44, paddingHorizontal: 12, paddingVertical: s.kind === "builtin" ? 6 : 0, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: pressed ? palette.navSelected : "transparent" })}
          >
            {s.kind === "user" ? (
              <Avatar url={s.avatar} name={s.name} size={24} />
            ) : s.kind === "role" ? (
              <Icon name="at" size="lg" color={s.colour ?? palette.iconMuted} />
            ) : s.kind === "mass" ? (
              <Icon name={s.id === "everyone" ? "users-three" : "users"} size="lg" color={palette.iconMuted} />
            ) : s.kind === "builtin" ? (
              // web BuiltinMark: a 28 px round mark, the size of a bot's picture
              <View style={{ width: 28, height: 28, borderRadius: radius.full, backgroundColor: palette.tonal, alignItems: "center", justifyContent: "center" }}>
                <Icon name={s.command.name === "me" ? "pencil-simple" : s.command.name === "spoiler" ? "eye-slash" : "smiley"} size="menu" color={palette.fg2} />
              </View>
            ) : s.kind === "channel" ? (
              s.url ? (
                <Image source={{ uri: s.url }} style={{ width: 24, height: 24, borderRadius: radius.sm }} contentFit="cover" cachePolicy="memory-disk" />
              ) : (
                <Icon name={s.icon} size="lg" color={palette.iconMuted} />
              )
            ) : s.url ? (
              <Image source={{ uri: s.url }} style={{ width: 24, height: 24 }} contentFit="contain" cachePolicy="memory-disk" />
            ) : (
              <Text style={{ fontSize: 20, width: 24, textAlign: "center" }}>{s.text}</Text>
            )}
            {s.kind === "builtin" ? (
              <>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AText variant="bodyTight" weight="semibold" color={palette.fg} numberOfLines={1} style={{ writingDirection: "ltr" }}>
                    {s.name}
                  </AText>
                  <AText autoDir variant="small" color={palette.fg2} numberOfLines={1}>
                    {detail(s)}
                  </AText>
                </View>
                <AText variant="caption" color={palette.muted}>
                  Zrzur
                </AText>
              </>
            ) : (
              <AText autoDir variant="bodyTight" weight="medium" color={s.kind === "role" && s.colour ? s.colour : palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
                {s.kind === "emoji" ? `:${s.name}:` : s.name}
              </AText>
            )}
            {s.kind === "mass" ? (
              <AText autoDir variant="small" color={palette.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
                {detail(s)}
              </AText>
            ) : null}
            {s.kind === "user" && s.username !== s.name ? (
              <AText autoDir variant="small" color={palette.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
                {s.username}
              </AText>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
});
