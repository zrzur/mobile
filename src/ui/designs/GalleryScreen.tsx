/**
 * The gallery: one sky, one wall (web designs/Home.tsx DesignsHome). Every
 * design tries on with a tap and lands on you in the dock. The sky steps
 * aside for a search only: a kind keeps it. The kinds are big words on the
 * page itself, wrapping onto a second line where the row is short, the one
 * shown lit with a short mark under it. The most worn come first; there is
 * no order to pick (owner, 2026-11-30). Wider than a phone (web above
 * 600 px) the sky is taller, its title grows with the page, the kinds are
 * bigger words that stay at the top while the wall scrolls under them.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText, Icon } from "@/ui/kit";
import { usePaneWidth } from "@/ui/kit/usePaneWidth";

import { GALLERY_KINDS, type WallFilter } from "./gallery";
import { useCommunity, useGalleryTiles, useKindLabels } from "./hooks";
import { useVibeText } from "./labels";
import { DesignsSky, Glow } from "./parts";
import { DesignsScreen } from "./Screen";
import { Wall, WallEmpty, WallHolders } from "./Wall";

/**
 * The kinds that only creators make: with nothing published, their wall says
 * the first one could be yours (web CREATORS_ONLY)
 */
const CREATORS_ONLY: readonly WallFilter[] = [
  "community",
  "decorations",
  "nameplates",
  "effects",
  "frames",
];

/** A value that follows another after it has rested for `ms` */
function useSettled<T>(value: T, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export function GalleryScreen({
  initialFilter = "all",
}: {
  initialFilter?: WallFilter;
}) {
  const [typed, setTyped] = useState("");
  const query = useSettled(typed.trim(), 300);
  const [filter, setFilter] = useState<WallFilter>(initialFilter);
  const [mood, setMood] = useState<string>();
  const [version, setVersion] = useState(0);
  // the most worn first (web: no order to pick)
  const community = useCommunity({ query, sort: "popular" }, version);
  const tiles = useGalleryTiles({ filter, mood, query, community });
  // the wall waits for the first page from the server (its shapes show meanwhile)
  const [firstPage, setFirstPage] = useState(false);
  if (!firstPage && !community.loading) setFirstPage(true);
  // the sky steps aside for a search only: a kind keeps it
  const quiet = !query;
  // wider than a phone: the web's layout above 600 px
  const wide = useWindowDimensions().width > 600;
  const pane = usePaneWidth();

  const clear = () => {
    setTyped("");
    setMood(undefined);
    setFilter("all");
  };

  return (
    <DesignsScreen
      testID="designs-gallery"
      chapter="gallery"
      search={{ value: typed, onChange: setTyped }}
      onRefresh={community.reload}
      onChanged={() => setVersion((v) => v + 1)}
      onLayout={pane.onLayout}
      sticky={wide ? 0 : undefined}
      above={
        quiet ? (
          <FlockStage
            lit={Object.keys(community.creators).length + 1}
            wide={wide}
            pane={pane.width}
          />
        ) : undefined
      }
    >
      {(actions) => [
        <Kinds
          key="kinds"
          wide={wide}
          filter={filter}
          mood={mood}
          onFilter={(next) => {
            setMood(undefined);
            setFilter(next);
          }}
          onClearMood={() => setMood(undefined)}
        />,
        <View key="room" style={{ height: wide ? 8 : 0 }} />,
        firstPage && tiles.length ? (
          <Wall
            key="wall"
            tiles={tiles}
            more={community.more}
            loading={community.loading}
            onMore={community.next}
            {...actions}
            onMood={(next) => {
              setMood(next);
              setFilter("all");
            }}
          />
        ) : community.loading ? (
          <WallHolders key="holders" />
        ) : (
          <WallEmpty
            key="empty"
            failed={community.failed}
            waiting={CREATORS_ONLY.includes(filter) && !query}
            onRetry={community.retry}
            onClear={clear}
          />
        ),
      ]}
    </DesignsScreen>
  );
}

/** The top of the gallery: the flock, with the page's title on the lower part of the sky (web FlockStage) */
function FlockStage({
  lit,
  wide,
  pane,
}: {
  lit: number;
  /** wider than a phone: 340 px tall, the title clamp(30px, 3.8cqw, 48px) */
  wide?: boolean;
  /** the page's own width (the web's cqw) */
  pane: number;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const height = wide ? 340 : 280;
  // the words keep to the page's middle 1120 px (web insetInline)
  const inset = wide ? Math.max(16, pane / 2 - 560) : 16;
  const size = wide ? Math.min(48, Math.max(30, pane * 0.038)) : 30;
  return (
    <View
      testID="designs-flock"
      accessibilityLabel={t`The flock`}
      style={{ height, backgroundColor: palette.frame }}
    >
      <Glow height={height} />
      <DesignsSky lit={lit} />
      <View
        style={{
          position: "absolute",
          bottom: 24,
          start: inset,
          end: inset,
          gap: 8,
        }}
      >
        <AText
          variant={size >= 44 ? "heroLarge" : size >= 36 ? "glyph" : "hero"}
          weight="bold"
          color={palette.header}
          accessibilityRole="header"
          style={{ maxWidth: 520 }}
        >
          {t`Pick a bird. Wear its colours.`}
        </AText>
        <AText
          variant="bodyLoose"
          color={palette.fg2}
          style={{ maxWidth: 480 }}
        >
          {t`Every bird in this flock is a design for your Zrzur profile. Tap one and it lands on you.`}
        </AText>
      </View>
    </View>
  );
}

/**
 * Every kind at a glance (web Kinds): words on the page itself, no boxes
 * round them, wrapping onto a second line where the row is short; the kind
 * shown is bright, with a short mark in the Designs colour under it.
 */
function Kinds({
  wide,
  filter,
  mood,
  onFilter,
  onClearMood,
}: {
  /** wider than a phone: 20 px words, 24 px apart (web Kinds) */
  wide?: boolean;
  filter: WallFilter;
  mood?: string;
  onFilter: (filter: WallFilter) => void;
  onClearMood: () => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const labels = useKindLabels();
  const vibeText = useVibeText();
  const row = (
    <View
      accessibilityLabel={t`Kinds of designs`}
      style={{
        flexDirection: "row",
        // a phone keeps the kinds on one line that scrolls sideways, like other tab rows
        flexWrap: wide ? "wrap" : "nowrap",
        alignItems: "center",
        columnGap: wide ? 24 : 16,
        marginTop: 8,
        paddingVertical: 4,
      }}
    >
      {GALLERY_KINDS.map((kind) => {
        const on = filter === kind && !mood;
        return (
          <Pressable
            key={kind}
            testID={`designs-kind-${kind}`}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            aria-current={on ? "true" : undefined}
            onPress={() => onFilter(kind)}
            style={({ pressed }) => ({
              minHeight: 44,
              minWidth: 44,
              justifyContent: "center",
              alignItems: "center",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <AText
              variant="subheadingTight"
              weight="bold"
              color={on ? palette.fg : palette.muted}
            >
              {labels[kind]}
            </AText>
            {on ? <Mark /> : null}
          </Pressable>
        );
      })}
      {mood ? (
        <Pressable
          testID="designs-mood-clear"
          accessibilityRole="button"
          accessibilityLabel={t`Remove filter ${vibeText(mood)}`}
          onPress={onClearMood}
          style={({ pressed }) => ({
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <AText
            variant="subheadingTight"
            weight="bold"
            color={palette.fg}
          >
            {vibeText(mood)}
          </AText>
          <Icon name="x" size="md" color={palette.fg} />
          <Mark />
        </Pressable>
      ) : null}
    </View>
  );
  if (wide) return row;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
      {row}
    </ScrollView>
  );
}

/** The short mark under the kind shown */
function Mark() {
  const { palette } = useTheme();
  return (
    <View
      style={{
        position: "absolute",
        start: 0,
        end: 0,
        bottom: 4,
        height: 3,
        borderRadius: radius.full,
        backgroundColor: palette.accent,
      }}
    />
  );
}
