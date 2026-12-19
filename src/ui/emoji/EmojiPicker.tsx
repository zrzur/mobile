import { Trans, useLingui } from "@lingui/react/macro";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { Image } from "expo-image";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useClient } from "@/client/ClientProvider";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { SearchField } from "@/ui/app/parts";
import { AText } from "@/ui/kit/Text";
import { Avatar } from "@/ui/Avatar";
import { Icon, type IconName } from "@/ui/Icon";
import { haptics } from "@/ui/kit/haptics";
import { SheetModal } from "@/ui/kit/Sheet";

import {
  emojiCategories,
  type EmojiCategoryId,
  searchEmoji,
  type SkinTone,
  withSkinTone,
} from "./data";
import { type EmojiStyle, useEmojiStyle } from "./emojiStyle";
import {
  type EmojiEntry,
  noteUsed,
  setSkinTone,
  toggleFavourite,
  useEmojiPrefs,
} from "./prefs";
import {
  dropPackMarks,
  isRegionalIndicator,
  UNICODE_ZWNJ,
  unicodeEmojiUrl,
} from "./twemoji";
import { UnicodeEmoji } from "./UnicodeEmoji";

export type { EmojiEntry } from "./prefs";

/** Every line of the list (heading, tip or cells) is 44 px, like the web's on a touch screen */
const ROW = 44;
/** Narrowest a cell gets */
const CELL = 44;
/** The drawn emoji (web --emoji-size 28px) */
const EMOJI = 28;
/** The list's side padding (web .z-emoji-results: 0 8px) */
const SIDE = 8;
/** Search results are capped so typing never builds thousands of cells */
const SEARCH_LIMIT = 120;
const TONES: SkinTone[] = [0, 1, 2, 3, 4, 5];

type Row =
  | {
      kind: "heading";
      key: string;
      title: string;
      serverId?: string;
      section: string;
    }
  | { kind: "tip"; key: string }
  | { kind: "cells"; key: string; entries: EmojiEntry[] };

const CATEGORY_ICON: Record<EmojiCategoryId, IconName> = {
  people: "smiley",
  nature: "leaf",
  food: "cake",
  travel: "compass",
  activities: "game-controller",
  objects: "gift",
  symbols: "heart",
  flags: "flag",
};

/** What a pick puts in a message: the emoji itself (a lone letter after a joiner, as the web does), or `:id:` for a custom one */
export function entryText(entry: EmojiEntry) {
  if (entry.kind === "custom") return `:${entry.id}:`;
  const text = dropPackMarks(entry.text);
  return isRegionalIndicator(text) ? UNICODE_ZWNJ + text : text;
}

/** What a reaction stores: the emoji itself, or the custom emoji's id */
export function entryReaction(entry: EmojiEntry) {
  return entry.kind === "custom" ? entry.id : dropPackMarks(entry.text);
}

/** Whether an emoji can be drawn in a style: always as the device's own, in Twemoji when it has a file (web: drawable) */
const drawable = (style: EmojiStyle, text: string) =>
  style !== "twemoji" || unicodeEmojiUrl(style, text) !== "";

const Cell = memo(function Cell({
  entry,
  width,
  cdn,
  onPick,
  onHold,
}: {
  entry: EmojiEntry;
  width: number;
  cdn?: string;
  onPick: (e: EmojiEntry) => void;
  onHold: (e: EmojiEntry) => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={entry.name}
      onPress={() => onPick(entry)}
      onLongPress={() => onHold(entry)}
      delayLongPress={350}
      style={({ pressed }) => ({
        width,
        height: ROW,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? palette.navSelected : "transparent",
      })}
    >
      {entry.kind === "custom" ? (
        <Image
          source={{
            uri: cdn
              ? `${cdn.replace(/\/$/, "")}/emojis/${entry.id}`
              : undefined,
          }}
          style={{ width: EMOJI, height: EMOJI }}
          contentFit="contain"
          cachePolicy="memory-disk"
          key={entry.id}
          recyclingKey={entry.id}
          transition={0}
        />
      ) : (
        <UnicodeEmoji emoji={entry.text} size={EMOJI} />
      )}
    </Pressable>
  );
});

/** One line of cells; cells keep their place, so a recycled line only swaps what it shows */
const CellsRow = memo(function CellsRow({
  entries,
  width,
  cdn,
  onPick,
  onHold,
}: {
  entries: EmojiEntry[];
  width: number;
  cdn?: string;
  onPick: (e: EmojiEntry) => void;
  onHold: (e: EmojiEntry) => void;
}) {
  return (
    <View style={{ height: ROW, flexDirection: "row" }}>
      {entries.map((e, i) => (
        <Cell
          key={i}
          entry={e}
          width={width}
          cdn={cdn}
          onPick={onPick}
          onHold={onHold}
        />
      ))}
    </View>
  );
});

function chunk(list: EmojiEntry[], columns: number, key: string): Row[] {
  const rows: Row[] = [];
  for (let i = 0; i < list.length; i += columns)
    rows.push({
      kind: "cells",
      key: `${key}-${i}`,
      entries: list.slice(i, i + columns),
    });
  return rows;
}

/**
 * The emoji picker (web: composition/picker/EmojiPicker): search, a tip,
 * recent and favourite emoji (hold one to add it), each server's custom
 * emoji, then every standard emoji by category, in the reader's emoji
 * style (in Twemoji only the emoji it has a picture for), with a skin tone
 * for people and hands. One virtualised list of 44 px lines with the
 * section title pinned on top, so it opens at once and scrolls smoothly.
 */
export function EmojiPicker({
  visible,
  onClose,
  onPick,
  testID = "emoji-picker",
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (entry: EmojiEntry) => void;
  testID?: string;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const prefs = useEmojiPrefs();
  const style = useEmojiStyle();
  const [query, setQuery] = useState("");
  const [tones, setTones] = useState(false);
  const [room, setRoom] = useState(() => Math.min(width, 640) - SIDE * 2);
  const [current, setCurrent] = useState<string>();
  const list = useRef<FlashListRef<Row>>(null);
  const cdn = client.configuration?.features?.autumn?.url;
  const columns = Math.max(1, Math.floor(room / CELL));
  const cellWidth = Math.floor(room / columns);

  // servers that have custom emoji: "id\u0001name" so the list only changes when they do
  const serverKey = useSolid(
    useCallback(
      () =>
        client.servers
          .toList()
          .filter((s) => s.emojis.length > 0)
          .map((s) => `${s.id}\u0001${s.name}\u0001${s.emojis.length}`)
          .join("\u0002"),
      [client],
    ),
  );

  const categoryTitle = useCallback(
    (id: EmojiCategoryId) =>
      ({
        people: t`Smileys & people`,
        nature: t`Animals & nature`,
        food: t`Food & drink`,
        travel: t`Travel & places`,
        activities: t`Activities`,
        objects: t`Objects`,
        symbols: t`Symbols`,
        flags: t`Flags`,
      })[id],
    [t],
  );

  const servers = useMemo(
    () =>
      (serverKey ? serverKey.split("\u0002") : []).map((s) => {
        const [id, name] = s.split("\u0001");
        return { id, name };
      }),
    [serverKey],
  );

  const tone = prefs.tone;

  /** the standard emoji in the chosen tone, only those the style can draw */
  // built when the picker opens, not with every screen that has one
  const categories = useMemo(
    () =>
      visible
        ? emojiCategories()
            .map((c) => ({
              id: c.id,
              entries: c.emoji
                .map((d) => ({
                  kind: "unicode" as const,
                  text: withSkinTone(d.emoji, tone),
                  name: d.shorthands[0],
                }))
                .filter((e) => drawable(style, e.text)),
            }))
            .filter((c) => c.entries.length)
        : [],
    [visible, tone, style],
  );

  const rows = useMemo(() => {
    if (!visible) return [] as Row[];
    const out: Row[] = [{ kind: "tip", key: "tip" }];
    const add = (
      heading: Omit<Extract<Row, { kind: "heading" }>, "kind" | "key">,
      entries: EmojiEntry[],
    ) => {
      if (!entries.length) return;
      out.push({ kind: "heading", key: `h-${heading.section}`, ...heading });
      out.push(...chunk(entries, columns, heading.section));
    };
    add({ title: t`Recent`, section: "recent" }, prefs.recent);
    add({ title: t`Favorites`, section: "favourites" }, prefs.favourites);
    for (const s of servers) {
      const server = client.servers.get(s.id);
      if (!server) continue;
      add(
        { title: s.name, serverId: s.id, section: `s:${s.id}` },
        server.emojis.map((e) => ({
          kind: "custom" as const,
          id: e.id,
          name: e.name,
        })),
      );
    }
    for (const c of categories)
      add({ title: categoryTitle(c.id), section: c.id }, c.entries);
    return out;
  }, [
    visible,
    prefs.recent,
    prefs.favourites,
    servers,
    columns,
    client,
    t,
    categoryTitle,
    categories,
  ]);

  const sticky = useMemo(
    () => rows.flatMap((r, i) => (r.kind === "heading" ? [i] : [])),
    [rows],
  );

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return null;
    // web: the servers' emoji first, then the standard ones
    const found: EmojiEntry[] = [];
    for (const s of servers) {
      for (const e of client.servers.get(s.id)?.emojis ?? []) {
        if (found.length >= SEARCH_LIMIT) break;
        if (e.name.toLowerCase().includes(needle))
          found.push({ kind: "custom", id: e.id, name: e.name });
      }
    }
    for (const d of searchEmoji(needle, SEARCH_LIMIT * 2)) {
      if (found.length >= SEARCH_LIMIT) break;
      const text = withSkinTone(d.emoji, tone);
      if (drawable(style, text))
        found.push({ kind: "unicode", text, name: d.shorthands[0] });
    }
    return chunk(found, columns, "q");
  }, [query, servers, client, columns, tone, style]);

  const pick = useCallback(
    (entry: EmojiEntry) => {
      noteUsed(entry);
      onPick(entry);
    },
    [onPick],
  );

  const hold = useCallback((entry: EmojiEntry) => {
    toggleFavourite(entry);
    haptics.selection();
  }, []);

  const tabs: {
    section: string;
    icon?: IconName;
    serverId?: string;
    label: string;
  }[] = useMemo(
    () => [
      ...(prefs.recent.length
        ? [{ section: "recent", icon: "clock" as IconName, label: t`Recent` }]
        : []),
      ...(prefs.favourites.length
        ? [
            {
              section: "favourites",
              icon: "star" as IconName,
              label: t`Favorites`,
            },
          ]
        : []),
      ...servers.map((s) => ({
        section: `s:${s.id}`,
        serverId: s.id,
        label: s.name,
      })),
      ...categories.map((c) => ({
        section: c.id,
        icon: CATEGORY_ICON[c.id],
        label: categoryTitle(c.id),
      })),
    ],
    [
      prefs.recent.length,
      prefs.favourites.length,
      servers,
      categories,
      categoryTitle,
      t,
    ],
  );

  const jump = (section: string) => {
    const index = rows.findIndex(
      (r) => r.kind === "heading" && r.section === section,
    );
    if (index < 0) return;
    setCurrent(section);
    list.current?.scrollToOffset({ offset: index * ROW, animated: false });
  };

  const close = () => {
    setQuery("");
    setTones(false);
    onClose();
  };

  const onGridLayout = (e: LayoutChangeEvent) => {
    const next = Math.floor(e.nativeEvent.layout.width) - SIDE * 2;
    if (next > 0 && next !== room) setRoom(next);
  };

  const renderRow = ({ item }: { item: Row }) => {
    if (item.kind === "heading") {
      // web .z-emoji-heading: 12 px bold, muted, on the panel's colour so it can stay pinned
      return (
        <View
          style={{
            height: ROW,
            flexDirection: "row",
            alignItems: "flex-end",
            gap: 6,
            paddingHorizontal: 4,
            paddingBottom: 8,
            backgroundColor: palette.frame,
          }}
        >
          {item.serverId ? (
            <ServerIcon id={item.serverId} name={item.title} />
          ) : null}
          <AText
            variant="caption"
            weight="bold"
            color={palette.muted}
            numberOfLines={1}
            style={{ flex: 1, letterSpacing: 0.24 }}
          >
            {item.title}
          </AText>
        </View>
      );
    }
    if (item.kind === "tip") {
      return (
        <View
          style={{
            height: ROW,
            justifyContent: "center",
            paddingHorizontal: 4,
          }}
        >
          <AText variant="caption" color={palette.muted} numberOfLines={2}>
            <Trans>Tip: hold any emoji to add it to your favorites.</Trans>
          </AText>
        </View>
      );
    }
    return (
      <CellsRow
        entries={item.entries}
        width={cellWidth}
        cdn={cdn}
        onPick={pick}
        onHold={hold}
      />
    );
  };

  const data = results ?? rows;

  return (
    <SheetModal
      visible={visible}
      onClose={close}
      testID={testID}
      handleOnly
      panelStyle={{
        height: Math.min(height * 0.72, 560) + insets.bottom,
        paddingTop: 12,
      }}
    >
      <View
        style={{
          alignSelf: "center",
          width: 36,
          height: 4,
          borderRadius: radius.bar,
          backgroundColor: "transparent",
          marginBottom: 12,
        }}
      />
      {/* web .z-emoji-top: the search and the button beside it */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 12,
        }}
      >
        <SearchField
          value={query}
          onChange={(q) => {
            setQuery(q);
            list.current?.scrollToOffset({ offset: 0, animated: false });
          }}
          placeholder={t`Find the perfect emoji`}
          testID="emoji-search"
        />
        <Pressable
          testID="emoji-skin-tone"
          accessibilityRole="button"
          accessibilityLabel={t`Skin tone`}
          accessibilityState={{ expanded: tones }}
          onPress={() => setTones((v) => !v)}
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {({ pressed }) => (
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.card,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: palette.fieldBorder,
                backgroundColor:
                  pressed || tones ? palette.navSelected : palette.field,
              }}
            >
              <UnicodeEmoji emoji={withSkinTone("✋", tone)} size={22} />
            </View>
          )}
        </Pressable>
      </View>
      {tones ? (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t`Skin tone`}
          style={{
            flexDirection: "row",
            justifyContent: "flex-end",
            gap: 4,
            paddingHorizontal: 12,
            paddingTop: 8,
          }}
        >
          {TONES.map((tn) => (
            <Pressable
              key={tn}
              testID={`emoji-tone-${tn}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: tn === tone }}
              aria-checked={tn === tone}
              accessibilityLabel={tn === 0 ? t`Default` : `${tn}`}
              onPress={() => {
                setSkinTone(tn);
                setTones(false);
              }}
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.card,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 2,
                borderColor: tn === tone ? palette.accent : "transparent",
              }}
            >
              <UnicodeEmoji emoji={withSkinTone("✋", tn)} size={22} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {!results ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 0 }}
          contentContainerStyle={{ paddingHorizontal: 8, paddingVertical: 4 }}
        >
          {tabs.map((tab) => {
            const on = tab.section === (current ?? tabs[0]?.section);
            return (
              <Pressable
                key={tab.section}
                testID={`emoji-tab-${tab.section}`}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected: on }}
                onPress={() => jump(tab.section)}
                style={({ pressed }) => ({
                  width: 44,
                  height: 44,
                  borderRadius: radius.md,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor:
                    on || pressed ? palette.navSelected : "transparent",
                })}
              >
                {tab.serverId ? (
                  <ServerIcon id={tab.serverId} name={tab.label} size={22} />
                ) : (
                  <Icon
                    name={tab.icon!}
                    size="xl"
                    color={on ? palette.fg : palette.iconMuted}
                  />
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <View
        onLayout={onGridLayout}
        style={{
          flex: 1,
          marginTop: results ? 8 : 0,
          borderTopWidth: 1,
          borderTopColor: palette.borderSubtle,
        }}
      >
        {results && results.length === 0 ? (
          <View
            accessibilityRole="text"
            style={{ alignItems: "center", paddingVertical: 32, gap: 4 }}
          >
            <AText variant="bodyTight" weight="semibold" color={palette.fg}>
              <Trans>No emoji found</Trans>
            </AText>
            <AText variant="label" color={palette.muted}>
              <Trans>Try another search.</Trans>
            </AText>
          </View>
        ) : (
          <FlashList
            ref={list}
            testID="emoji-grid"
            accessibilityLabel={t`Emoji results`}
            data={data}
            keyExtractor={(r) => r.key}
            getItemType={(r) => r.kind}
            renderItem={renderRow}
            extraData={cellWidth}
            stickyHeaderIndices={results ? undefined : sticky}
            onChangeStickyIndex={(index) => {
              const row = rows[index];
              if (row?.kind === "heading") setCurrent(row.section);
              else if (index < 0) setCurrent(undefined);
            }}
            drawDistance={ROW * 4}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{
              paddingHorizontal: SIDE,
              paddingBottom: 12,
            }}
          />
        )}
      </View>
    </SheetModal>
  );
}

function ServerIcon({
  id,
  name,
  size = 16,
}: {
  id: string;
  name: string;
  size?: number;
}) {
  const client = useClient();
  const url = useSolid(
    useCallback(() => client.servers.get(id)?.iconURL, [client, id]),
  );
  return <Avatar url={url} name={name} size={size} square />;
}
