import { useLingui } from "@lingui/react/macro";
import { Image } from "expo-image";
import { router } from "expo-router";
import { memo, useEffect, useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Text, type TextStyle, View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { fontFamily, monoFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { anyChannelRoute } from "@/ui/forum/channelRoute";
import { isolate, paragraphSideStyle, startsAtLayoutStart, type TextDir, textDirection } from "@/ui/kit/bidi";
import { isRTL } from "@/ui/kit/direction";
import { useOpenProfile } from "@/ui/profile/store";

import { middleDrop } from "./inlineRun";
import { EmojiPreviewSheet } from "./rich/EmojiPreviewSheet";
import { type Block, type Inline, parseMessage } from "./markdown";
import { openLink } from "./overlays";
import { directionText, paragraphRuns } from "./paragraphs";
import { emojiUrl } from "./emojiUrl";
import { radius, type TypeStyle, type as typeScale } from "@/theme/tokens";
import { useAdvancedPrefs } from "@/ui/settings/user/advancedPrefs";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { useEmojiStyle } from "@/ui/emoji/emojiStyle";
import { countOnlyEmoji, splitEmoji } from "@/ui/emoji/twemoji";
import { emojiLine, UnicodeEmoji } from "@/ui/emoji/UnicodeEmoji";

import { roleInk } from "./nameInk";
import { CodeBlock } from "./format/CodeBlock";
import { MathBlock } from "./format/MathBlock";
import { requestCommand } from "./format/commandRequest";
import { formatTimestamp, type TimestampFormat, timestampTitle, useRelativeClock } from "./format/timestamps";

/** The CDN address of a custom emoji (its own file, so sheets can use it without a require cycle) */
export { emojiUrl };

function Spoiler({ children, style }: { children: React.ReactNode; style: TextStyle }) {
  const { palette } = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <Text
      onPress={() => setShown(true)}
      style={[style, shown ? { backgroundColor: palette.navSelected } : { backgroundColor: palette.borderStrong, color: "transparent" }]}
    >
      {children}
    </Text>
  );
}

/** The drawn height of a mention pill (16 px picture, 20 px words) */
const PILL_HEIGHT = 22;

/**
 * A mention as the web draws it (markdown/plugins/mentions.tsx): a pill in
 * the mention tint, radius 12, 2 px before and 6 px after, a 16 px mark
 * (picture, role dot or channel sign) and the name in 600, no "@" or "#".
 */
function MentionPill({
  label,
  color,
  drop,
  onPress,
  hint,
  children,
}: {
  label: string;
  color: string;
  drop: number;
  onPress?: () => void;
  hint?: string;
  /** the 16 px mark; none (a command) starts the words 6 px in */
  children?: React.ReactNode;
}) {
  const { i18n } = useLingui();
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={label}
      accessibilityHint={hint}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        height: PILL_HEIGHT,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingStart: children ? 2 : 6,
        paddingEnd: 6,
        borderRadius: radius.card,
        backgroundColor: palette.mentionPill,
        opacity: pressed ? 0.8 : 1,
        transform: drop ? [{ translateY: drop }] : undefined,
        // in a browser an inline box sits on the baseline by its bottom edge: centre it on the line
        ...(Platform.OS === "web" ? ({ verticalAlign: "middle" } as object) : null),
      })}
    >
      {children}
      <Text numberOfLines={1} style={{ fontFamily: fontFamily(i18n.locale, "semibold"), fontSize: 16, lineHeight: 20, color }}>
        {isolate(label)}
      </Text>
    </Pressable>
  );
}

/**
 * `<t:…>` in a message (web plugins/timestamps.tsx): the moment in the
 * reader's language and time zone, on the inline-code chip; relative times
 * follow one shared clock. A tap shows the full moment (the web's tooltip).
 */
function Timestamp({ seconds, format, locale }: { seconds: number; format: TimestampFormat; locale: string }) {
  const { palette } = useTheme();
  const [full, setFull] = useState(false);
  useRelativeClock(format === "R" && !full);
  const title = timestampTitle(seconds, locale);
  const text = full ? title : formatTimestamp(seconds, format, locale);
  return (
    <Text accessibilityLabel={title} onPress={() => setFull((v) => !v)} style={{ backgroundColor: palette.codeBg, color: palette.codeFg }}>
      {`\u2009${isolate(text)}\u2009`}
    </Text>
  );
}

/** Heading sizes: the web's 2em, 1.6em, 1.4em, 1.2em, 1em and 0.8em of 16 px, on the type scale */
const HEADINGS: Record<1 | 2 | 3 | 4 | 5 | 6, TypeStyle> = {
  1: typeScale.display,
  2: typeScale.headline,
  3: typeScale.title,
  4: typeScale.heading,
  5: { size: 16, line: 24 },
  6: typeScale.small,
};

/** Emoji in a line of text: 1.4em (web --emoji-size) */
const INLINE_EMOJI = 1.4;
/** A message of emoji only (web --emoji-size-large / -medium): one is 40 px, more are 36 */
const BIG_ONE = 40;
const BIG_MANY = 36;

/**
 * How many emoji a message of emoji only has, else 0 (web isOnlyEmoji:
 * custom and Unicode emoji, spaces and line breaks, nothing else)
 */
export function onlyEmojiCount(blocks: Block[]): number {
  let count = 0;
  for (const b of blocks) {
    if (b.t !== "para") return 0;
    for (const p of b.c) {
      if (p.t === "emoji") count++;
      else if (p.t === "text") {
        const n = countOnlyEmoji(p.v);
        if (n < 0) return 0;
        count += n;
      } else return 0;
    }
  }
  return count;
}

/** How far a list moves in per level (web: padding-inline-start 1.5em) */
const LIST_INDENT = 24;

/**
 * A message's text, as the web shows it: 16 px, line-height 1.5 (1.625 in
 * Arabic), mentions as pills, custom emoji as images.
 */
/**
 * `text`: the size of plain text; a message is 16/24, a bot card's description
 * 14/20 and its field values 13/20 (web TextEmbed Description and Field)
 */
const MENTION_ID = /<@([0-9A-HJKMNP-TV-Z]{26})>/g;
const userFetches = new Map<string, Promise<unknown>>();
/** One request per person, however many messages name them */
function fetchUserOnce(client: ReturnType<typeof useClient>, id: string) {
  let pending = userFetches.get(id);
  if (!pending) {
    pending = client.users.fetch(id).catch(() => {
      // a failure may be retried by a later message
      userFetches.delete(id);
    });
    userFetches.set(id, pending);
  }
  return pending;
}

export const MessageContent = memo(function MessageContent({
  content,
  edited,
  serverId,
  text: given,
}: {
  content: string;
  edited?: string;
  serverId?: string;
  text?: { size: number; line: number };
}) {
  const { t, i18n } = useLingui();
  // Settings → Appearance: Message text size (web messageSize), line-height 1.5
  const { messageSize } = useAdvancedPrefs();
  const text = given ?? { size: messageSize, line: Math.round(messageSize * 1.5) };
  const openProfile = useOpenProfile();
  const { palette } = useTheme();
  const client = useClient();
  const blocks = useMemo(() => parseMessage(content), [content]);
  const [preview, setPreview] = useState<string | null>(null);
  // people named here who are not loaded yet (a bio, an old message): fetched, then
  // drawn by their names (web UserMention); their pills said "…" for good
  const [, setFetched] = useState(0);
  const mentioned = useMemo(() => [...new Set(Array.from(content.matchAll(MENTION_ID), (m) => m[1]))].join(","), [content]);
  useEffect(() => {
    if (!mentioned) return;
    let live = true;
    const missing = mentioned.split(",").filter((id) => !client.users.get(id));
    if (!missing.length) return;
    void Promise.allSettled(missing.map((id) => fetchUserOnce(client, id))).then(() => {
      if (live) setFetched((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, [client, mentioned]);
  const emojiStyle = useEmojiStyle();
  const bigCount = useMemo(() => onlyEmojiCount(blocks), [blocks]);
  const big = bigCount > 0;
  const cdn = client.configuration?.features?.autumn?.url;
  const rtl = i18n.locale === "ar";
  const layout: TextDir = isRTL() ? "rtl" : "ltr";
  const bigSize = bigCount > 1 ? BIG_MANY : BIG_ONE;
  const size = big ? bigSize : text.size;
  const base: TextStyle = {
    fontFamily: fontFamily(i18n.locale),
    fontSize: size,
    // emoji only: pictures with a little room (web: line-height 1, 2 px above and below), emoji text at its own line
    lineHeight: big ? (emojiStyle === "twemoji" ? size + 4 : emojiLine(size)) : text.line + (rtl ? 2 : 0),
    color: palette.fg,
  };
  /** the drawn size of an emoji in text of `fs` px, and how far down it moves to sit on the text's middle */
  const emojiBox = (fs: number) => {
    const px = big ? bigSize : Math.round(fs * INLINE_EMOJI);
    // an inline picture sits with its bottom on the baseline; the web centres it on the text (vertical-align: middle)
    return { px, drop: big || Platform.OS === "web" ? 0 : middleDrop(i18n.locale, fs, px) };
  };
  const pillDrop = big || Platform.OS === "web" ? 0 : middleDrop(i18n.locale, size, PILL_HEIGHT);

  /** words with their Unicode emoji drawn in the reader's style */
  const emojiText = (text: string, key: string, fs: number): React.ReactNode => {
    const pieces = splitEmoji(text);
    if (!pieces.some((p) => p.t === "emoji")) return pieces.length === 1 ? pieces[0].v : pieces.map((p) => p.v).join("");
    const { px, drop } = emojiBox(fs);
    return pieces.map((p, i) => (p.t === "text" ? p.v : <UnicodeEmoji key={`${key}-e${i}`} emoji={p.v} size={px} drop={drop} inline />));
  };

  const inline = (pieces: Inline[], key: string, fs = size): React.ReactNode[] =>
    pieces.map((p, i) => {
      const k = `${key}-${i}`;
      switch (p.t) {
        case "text":
          return emojiText(p.v, k, fs);
        case "bold":
          return (
            <Text key={k} style={{ fontFamily: fontFamily(i18n.locale, "bold") }}>
              {inline(p.c, k, fs)}
            </Text>
          );
        case "italic":
          return (
            <Text key={k} style={{ fontStyle: "italic" }}>
              {inline(p.c, k, fs)}
            </Text>
          );
        case "underline":
          return (
            <Text key={k} style={{ textDecorationLine: "underline" }}>
              {inline(p.c, k, fs)}
            </Text>
          );
        case "strike":
          return (
            <Text key={k} style={{ textDecorationLine: "line-through" }}>
              {inline(p.c, k, fs)}
            </Text>
          );
        case "spoiler":
          return (
            <Spoiler key={k} style={base}>
              {inline(p.c, k, fs)}
            </Spoiler>
          );
        case "code":
          // web: #0d1117 / #c9d1d9 in both themes, radius 10, 1 px 4 px padding; the chosen code font
          return (
            <Text key={k} style={{ fontFamily: monoFamily(), fontSize: 14, backgroundColor: palette.codeBg, color: palette.codeFg }}>
              {`\u2009${p.v}\u2009`}
            </Text>
          );
        case "user": {
          const user = client.users.get(p.id);
          const member = serverId ? client.serverMembers.getByKey({ server: serverId, user: p.id }) : undefined;
          const name = member?.nickname ?? user?.displayName ?? user?.username ?? "…";
          return (
            <MentionPill key={k} drop={pillDrop} label={name} onPress={() => openProfile(p.id, serverId)} color={roleInk(member?.roleColour) ?? palette.mentionText}>
              <Avatar url={member?.avatarURL ?? user?.avatarURL} name={name} size={16} />
            </MentionPill>
          );
        }
        case "role": {
          const role = serverId ? client.servers.get(serverId)?.roles.get(p.id) : undefined;
          const colour = roleInk(role?.colour);
          return (
            <MentionPill key={k} drop={pillDrop} label={role?.name ?? "…"} color={colour ?? palette.mentionText}>
              {/* web RoleIcon: a 14 px dot in the role colour */}
              <View style={{ width: 14, height: 14, margin: 1, borderRadius: radius.full, backgroundColor: colour ?? palette.borderStrong }} />
            </MentionPill>
          );
        }
        case "channel": {
          const channel = client.channels.get(p.id);
          return (
            <MentionPill key={k} drop={pillDrop} label={channel?.name ?? "…"} color={palette.mentionText} onPress={channel ? () => router.push(anyChannelRoute(channel)) : undefined}>
              <Icon name={channel?.isVoice ? "speaker-high" : "hash"} size="md" color={palette.mentionText} />
            </MentionPill>
          );
        }
        case "emoji": {
          const url = emojiUrl(cdn, p.id);
          const id = p.id;
          const { px: emojiSize, drop: emojiDrop } = emojiBox(fs);
          return url ? (
            // a tap shows it large with its name (web: EmojiPreview)
            <Pressable
              key={k}
              testID={`emoji-${id}`}
              accessibilityRole="imagebutton"
              accessibilityLabel={`:${client.emojis.get(id)?.name ?? id}:`}
              onPress={() => setPreview(id)}
              style={{ width: emojiSize, height: emojiSize, transform: emojiDrop ? [{ translateY: emojiDrop }] : undefined, ...(Platform.OS === "web" ? ({ verticalAlign: "middle" } as object) : null) }}
            >
              <Image source={{ uri: url }} style={{ width: emojiSize, height: emojiSize }} cachePolicy="memory-disk" contentFit="contain" />
            </Pressable>
          ) : (
            `:${p.id}:`
          );
        }
        case "link":
          return (
            <Text key={k} style={{ color: palette.link }} onPress={() => openLink(p.url, p.label ?? p.url)} accessibilityRole="link">
              {isolate(p.label ?? p.url)}
            </Text>
          );
        case "everyone":
        case "here":
          // web mentions.tsx: an "@" mark and the word, in the mention pill
          return (
            <MentionPill key={k} drop={pillDrop} label={p.t} color={palette.mentionText}>
              <Icon name="at" size="md" color={palette.mentionText} />
            </MentionPill>
          );
        case "command":
          return (
            <MentionPill key={k} drop={pillDrop} label={`/${p.name}`} color={palette.mentionText} hint={t`Use this command`} onPress={() => requestCommand(p.name, p.id)} />
          );
        case "time":
          return <Timestamp key={k} seconds={p.seconds} format={p.format} locale={i18n.locale} />;
      }
    });

  /** lines of one run, joined with line breaks */
  const lineNodes = (lines: Inline[][], key: string): React.ReactNode[] =>
    lines.flatMap((line, l) => (l === 0 ? inline(line, `${key}-${l}`) : ["\n", ...inline(line, `${key}-${l}`)]));

  const block = (b: Block, i: number) => {
    if (b.t === "codeblock") return <CodeBlock key={i} code={b.v} lang={b.lang} />;
    if (b.t === "math") return <MathBlock key={i} tex={b.v} fallback={directionText(b.c)} />;
    const last = edited && i === blocks.length - 1 ? <Text style={{ fontSize: 12, color: palette.muted }}>{` ${edited}`}</Text> : null;
    if (b.t === "heading") {
      // web h1 to h6: 600, each block in its own direction
      const size = HEADINGS[b.level];
      const dir = textDirection(directionText(b.c), layout);
      return (
        <Text
          key={i}
          accessibilityRole="header"
          style={[base, { fontFamily: fontFamily(i18n.locale, "semibold"), fontSize: size.size, lineHeight: size.line + (rtl ? 2 : 0) }, paragraphSideStyle(dir)]}
        >
          {inline(b.c, `h${i}`, size.size)}
          {last}
        </Text>
      );
    }
    if (b.t === "subtext") {
      // web `-# text`: 0.8125em, line-height 1.375, muted
      const dir = textDirection(directionText(b.c), layout);
      return (
        <Text key={i} style={[base, { fontSize: typeScale.small.size, lineHeight: typeScale.small.line + (rtl ? 2 : 0), color: palette.muted }, paragraphSideStyle(dir)]}>
          {inline(b.c, `s${i}`, typeScale.small.size)}
          {last}
        </Text>
      );
    }
    if (b.t === "item") {
      // web lists: the mark outside the text, 1.5em in per level; disc, then circle; numbers count on from the first
      const dir = textDirection(directionText(b.c), layout);
      const sameSide = startsAtLayoutStart(dir);
      const mark = b.ordered ? `${b.n ?? 1}.` : b.depth === 0 ? "\u2022" : "\u25E6";
      return (
        <View key={i} style={{ flexDirection: sameSide ? "row" : "row-reverse", ...(sameSide ? { paddingStart: b.depth * LIST_INDENT } : { paddingEnd: b.depth * LIST_INDENT }) }}>
          <Text style={[base, { minWidth: LIST_INDENT, paddingEnd: sameSide ? 4 : 0, paddingStart: sameSide ? 0 : 4, textAlign: "center" }]} importantForAccessibility="no">
            {mark}
          </Text>
          <Text style={[base, { flex: 1 }, paragraphSideStyle(dir)]}>
            {inline(b.c, `l${i}`)}
            {last}
          </Text>
        </View>
      );
    }
    if (b.t === "table") {
      // web table: 1 px outline borders, header cells in 600; wider than the message, it scrolls sideways
      const columns = b.head.map((head, c) => [head, ...b.rows.map((row) => row[c] ?? [])]);
      return (
        <ScrollView key={i} horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4, alignSelf: "flex-start", maxWidth: "100%" }}>
          <View style={{ flexDirection: "row", borderWidth: 1, borderColor: palette.borderStrong }}>
            {columns.map((cellsOf, c) => (
              <View key={c} style={{ borderStartWidth: c ? 1 : 0, borderColor: palette.borderStrong }}>
                {cellsOf.map((cell, r) => (
                  <View key={r} style={{ minHeight: 32, paddingHorizontal: 8, paddingVertical: 4, justifyContent: "center", borderTopWidth: r ? 1 : 0, borderColor: palette.borderStrong }}>
                    <Text
                      numberOfLines={1}
                      style={[
                        base,
                        r === 0 ? { fontFamily: fontFamily(i18n.locale, "semibold") } : null,
                        { textAlign: b.align[c] === "center" ? "center" : b.align[c] === "end" ? (layout === "rtl" ? "left" : "right") : undefined },
                      ]}
                    >
                      {inline(cell, `t${i}-${c}-${r}`)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
    }
    if (b.t === "quote") {
      // the bar sits on the interface's start side, whatever the quote's language (one side, 2026-12-18)
      const dir = textDirection(directionText(b.c), layout);
      const atStart = startsAtLayoutStart(dir);
      return (
        <View
          key={i}
          style={[
            { marginVertical: 4, paddingVertical: 4, paddingHorizontal: 8, borderRadius: radius.row, backgroundColor: palette.field },
            atStart ? { borderStartWidth: 4, borderStartColor: palette.borderStrong } : { borderEndWidth: 4, borderEndColor: palette.borderStrong },
          ]}
        >
          <Text style={[base, { color: palette.fg2 }, paragraphSideStyle(dir)]}>{inline(b.c, `q${i}`)}</Text>
        </View>
      );
    }
    // each line reads in its own direction but starts on the interface's side (one side, 2026-12-18); lines in one direction share a Text
    const runs = paragraphRuns(b.c, layout);
    if (runs.length === 1) {
      return (
        <Text key={i} style={[base, paragraphSideStyle(runs[0].dir)]} selectable={false}>
          {lineNodes(runs[0].lines, `p${i}`)}
          {last}
        </Text>
      );
    }
    return (
      <View key={i}>
        {runs.map((run, r) => (
          <Text key={r} style={[base, paragraphSideStyle(run.dir)]} selectable={false}>
            {lineNodes(run.lines, `p${i}-${r}`)}
            {r === runs.length - 1 ? last : null}
          </Text>
        ))}
      </View>
    );
  };

  // list items next to each other form one list
  const groups: number[][] = [];
  blocks.forEach((b, at) => {
    const previous = groups[groups.length - 1];
    if (b.t === "item" && previous && blocks[previous[0]].t === "item") previous.push(at);
    else groups.push([at]);
  });

  return (
    <View style={{ gap: 4 }}>
      {groups.map((group) =>
        group.length === 1 && blocks[group[0]].t !== "item" ? (
          block(blocks[group[0]], group[0])
        ) : (
          // the items of one list sit together, without the gap between blocks
          <View key={`list-${group[0]}`}>{group.map((at) => block(blocks[at], at))}</View>
        ),
      )}
      {preview ? <EmojiPreviewSheet id={preview} onClose={() => setPreview(null)} /> : null}
    </View>
  );
});
