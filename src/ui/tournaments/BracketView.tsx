import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { memo, useCallback, useMemo, useState } from "react";
import { type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { isRTL } from "@/ui/kit/direction";
import { EmptyState } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { useTournamentLabels } from "./labels";
import { groupLetter, groupMembers, type Round, roundName, sectionsOf, standings, treeLayout, treeLines } from "./logic";
import { Block } from "./parts";
import type { Match, Participant, StandingRow, Tournament } from "./types";

/** A match card's size in the tree (two 28 px lines, 44 px target with the gap) */
export const CARD_HEIGHT = 60;
const CARD_WIDTH = 188;
const CARD_GAP = 12;
const SPACING = 28;
/** A column's width with the lines after it */
const STEP = CARD_WIDTH + SPACING;
/** Columns drawn beyond the visible ones on each side (a tree of 1024 has 10 rounds) */
const OVERSCAN = 1;

type Names = (id: string | null | undefined) => string;

/**
 * The bracket of every format, sized for a phone (proposal 0006,
 * "Brackets"): elimination trees scroll sideways a round per column; a
 * league is a table and its rounds; groups show each table, then the
 * knockout tree. Every match opens its page.
 */
export function BracketView({ tournament, matches, participants, tables, onOpen, highlight }: { tournament: Tournament; matches: Match[]; participants: Participant[]; tables?: StandingRow[][]; onOpen: (m: Match) => void; highlight?: string }) {
  const { t } = useLingui();
  const tbd = t({ message: "To be decided", context: "tournament bracket" });
  // one names function while the entries stay the same: the memoised cards keep it
  const names: Names = useMemo(() => {
    const byId = new Map(participants.map((p) => [p._id, p.name]));
    return (id) => (id ? (byId.get(id) ?? "…") : tbd);
  }, [participants, tbd]);
  const s = useMemo(() => sectionsOf(matches), [matches]);
  // the server's tables (every status), else worked out here from the results
  const server = (i: number) => (tables?.[i]?.length ? tables[i] : undefined);
  if (!matches.length) {
    return <EmptyState icon="list-numbers" title={t`The bracket is drawn at the start`} text={t`Once the tournament starts, the matches show here and update live.`} testID="bracket-empty" />;
  }
  // the match being commented on, while the broadcast is on air
  const lead = tournament.commentary?.enabled && !tournament.commentary.closed_at ? (tournament.commentary.match ?? undefined) : undefined;
  return (
    <View testID="bracket" style={{ gap: 32 }}>
      {s.groups.length ? (
        <>
          {s.groups.map((g) => (
            <Block key={g.index} title={t`Group ${groupLetter(g.index)}`} testID={`bracket-group-${g.index}`}>
              <Table rows={server(g.index) ?? standings(groupMembers(g.matches), g.matches)} names={names} highlight={highlight} />
              <RoundList rounds={g.rounds} names={names} onOpen={onOpen} live={lead} />
            </Block>
          ))}
          {s.winners.length ? (
            <Block title={t`Knockout`}>
              <Tree rounds={s.winners} names={names} onOpen={onOpen} live={lead} highlight={highlight} />
            </Block>
          ) : null}
        </>
      ) : s.league.length ? (
        <>
          <Block title={t`Table`}>
            <Table rows={server(0) ?? standings(participants.filter((p) => p.status !== "Withdrawn" && p.status !== "Pending" && p.status !== "Waitlisted").map((p) => p._id), matches)} names={names} highlight={highlight} />
          </Block>
          <Block title={t`Matches`}>
            <RoundList rounds={s.league} names={names} onOpen={onOpen} live={lead} />
          </Block>
        </>
      ) : (
        <>
          <Block title={s.losers.length ? t`Winners' bracket` : undefined}>
            <Tree rounds={s.winners} names={names} onOpen={onOpen} live={lead} highlight={highlight} />
          </Block>
          {s.losers.length ? (
            <Block title={t`Losers' bracket`}>
              <Tree rounds={s.losers} names={names} onOpen={onOpen} live={lead} losers highlight={highlight} />
            </Block>
          ) : null}
          {s.grandFinal.length ? (
            <Block title={t`Grand final`}>
              <View style={{ width: CARD_WIDTH }}>
                {s.grandFinal.map((m) => (
                  <MatchCard key={m._id} match={m} names={names} onOpen={onOpen} live={lead === m._id} highlight={highlight} />
                ))}
              </View>
            </Block>
          ) : null}
        </>
      )}
    </View>
  );
}

/** Which columns of `count` are on screen (with OVERSCAN), from the scroll offset and the view's width */
export function visibleColumns(count: number, offset: number, width: number, rtl: boolean): [number, number] {
  // before the first layout: the first few columns
  if (!width) return [0, Math.min(count, 3) - 1];
  // RTL lays the columns out from the right: count the offset from there
  const fromStart = rtl ? Math.max(0, count * STEP - offset - width) : offset;
  const first = Math.max(0, Math.floor(fromStart / STEP) - OVERSCAN);
  const last = Math.min(count - 1, Math.ceil((fromStart + width) / STEP) + OVERSCAN);
  return [first, last];
}

/**
 * One elimination tree, a column per round, scrolled sideways. Only the
 * columns on screen are drawn (a tree of 1024 entries has 512 cards in its
 * first round); the others keep their width. Each card draws its own line
 * to the next round.
 */
const Tree = memo(function Tree({ rounds, names, onOpen, live, losers, highlight }: { rounds: Round[]; names: Names; onOpen: (m: Match) => void; live?: string; losers?: boolean; highlight?: string }) {
  const { palette } = useTheme();
  const labels = useTournamentLabels();
  const { columns, height } = useMemo(() => treeLayout(rounds, CARD_HEIGHT, CARD_GAP), [rounds]);
  // with width 0 and spacing 1, a line's x1 is its column's index; one line per card, by its top
  const lineOf = useMemo(() => {
    const map = new Map<string, number>();
    for (const [x1, y1, , y2] of treeLines(columns, CARD_HEIGHT, 0, 1)) map.set(`${x1}:${y1}`, y2);
    return map;
  }, [columns]);
  const rtl = isRTL();
  const [view, setView] = useState({ offset: 0, width: 0 });
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    setView((v) => (v.width === width ? v : { ...v, width }));
  }, []);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offset = e.nativeEvent.contentOffset.x;
    // a new column every STEP: only then is anything drawn again
    setView((v) => (Math.floor(v.offset / STEP) === Math.floor(offset / STEP) ? v : { ...v, offset }));
  }, []);
  const [first, last] = visibleColumns(columns.length, view.offset, view.width, rtl);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} testID={losers ? "bracket-losers" : "bracket-tree"} contentContainerStyle={{ paddingBottom: 4 }} onLayout={onLayout} onScroll={onScroll} scrollEventThrottle={64}>
      <View style={{ flexDirection: "row" }}>
        {columns.map((col, c) => (
          <View key={col.round} style={{ flexDirection: "row" }}>
            <View style={{ width: CARD_WIDTH, gap: 8 }}>
              <AText variant="caption" weight="semibold" color={palette.muted} numberOfLines={1} accessibilityRole="header">
                {labels.round(roundName(c, columns.length, losers))}
              </AText>
              <View style={{ height }} testID={c >= first && c <= last ? `bracket-column-${c}` : undefined}>
                {c >= first && c <= last
                  ? col.items.map(({ match, top }) => (
                      <TreeCard key={match._id} match={match} top={top} to={c < columns.length - 1 ? lineOf.get(`${c}:${top + CARD_HEIGHT / 2}`) : undefined} names={names} onOpen={onOpen} live={live === match._id} highlight={highlight} />
                    ))
                  : null}
              </View>
            </View>
            {c < columns.length - 1 ? <View style={{ width: SPACING }} /> : null}
          </View>
        ))}
      </View>
    </ScrollView>
  );
});

/** A card in the tree and its line to the next round (`to`: the y of the next card's middle) */
const TreeCard = memo(function TreeCard({ match, top, to, names, onOpen, live, highlight }: { match: Match; top: number; to?: number; names: Names; onOpen: (m: Match) => void; live: boolean; highlight?: string }) {
  const { palette } = useTheme();
  const mid = top + CARD_HEIGHT / 2;
  const half = SPACING / 2;
  const line = { position: "absolute" as const, backgroundColor: palette.borderStrong };
  return (
    <>
      <View style={{ position: "absolute", top, start: 0, end: 0 }}>
        <MatchCard match={match} names={names} onOpen={onOpen} live={live} highlight={highlight} />
      </View>
      {to !== undefined ? (
        // out of the card, along to the middle of the gap, then up or down and into the next card
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: Math.min(mid, to), start: CARD_WIDTH, width: SPACING, height: Math.abs(to - mid) + 1.5 }}>
          <View style={[line, { top: mid <= to ? 0 : Math.abs(to - mid), start: 0, width: half, height: 1.5 }]} />
          <View style={[line, { top: 0, start: half, width: 1.5, height: Math.abs(to - mid) + 1.5 }]} />
          <View style={[line, { top: mid <= to ? Math.abs(to - mid) : 0, start: half, width: half, height: 1.5 }]} />
        </View>
      ) : null}
    </>
  );
});

/** A league's or group's rounds as plain lists of match cards */
const RoundList = memo(function RoundList({ rounds, names, onOpen, live }: { rounds: Round[]; names: Names; onOpen: (m: Match) => void; live?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View style={{ gap: 16 }}>
      {rounds.map((r, i) => (
        <View key={r.round} style={{ gap: 8 }}>
          <AText variant="caption" weight="semibold" color={palette.muted} accessibilityRole="header">
            {t`Round ${i + 1}`}
          </AText>
          {r.matches.map((m) => (
            <MatchCard key={m._id} match={m} names={names} onOpen={onOpen} live={live === m._id} />
          ))}
        </View>
      ))}
    </View>
  );
});

/**
 * An archived tournament (proposal 0007, "Server cost"): its matches are no
 * longer kept, only the final tables the server sends (a league's, or one
 * per group in group order)
 */
export function FinalStandings({ tables, participants, highlight }: { tables: StandingRow[][]; participants: Participant[]; highlight?: string }) {
  const { t } = useLingui();
  const byId = new Map(participants.map((p) => [p._id, p.name]));
  const names: Names = (id) => (id ? (byId.get(id) ?? "…") : "…");
  if (!tables.some((rows) => rows.length)) return null;
  return (
    <View testID="final-standings" style={{ gap: 32 }}>
      {tables.map((rows, i) =>
        rows.length ? (
          <Block key={i} title={tables.length > 1 ? t`Group ${groupLetter(i)}` : t`Table`} testID={`final-standings-${i}`}>
            <Table rows={rows} names={names} highlight={highlight} />
          </Block>
        ) : null,
      )}
    </View>
  );
}

/** Wins, losses and score difference, best first */
function Table({ rows, names, highlight }: { rows: StandingRow[]; names: Names; highlight?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const head = (text: string, label: string) => (
    <AText variant="caption" weight="semibold" color={palette.muted} accessibilityLabel={label} style={{ width: 32, textAlign: "center" }}>
      {text}
    </AText>
  );
  return (
    <View testID="bracket-table" accessibilityRole="list" style={{ borderRadius: radius.lg, backgroundColor: palette.field, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, minHeight: 36, borderBottomWidth: 1, borderBottomColor: palette.borderSubtle }}>
        <AText variant="caption" weight="semibold" color={palette.muted} style={{ width: 24 }}>
          #
        </AText>
        <AText variant="caption" weight="semibold" color={palette.muted} style={{ flex: 1 }}>
          {t({ message: "Name", context: "tournament table" })}
        </AText>
        {head(t({ message: "P", context: "tournament table: played" }), t`Played`)}
        {head(t({ message: "W", context: "tournament table: wins" }), t`Wins`)}
        {head(t({ message: "L", context: "tournament table: losses" }), t`Losses`)}
        {head("±", t`Score difference`)}
      </View>
      {rows.map((r, i) => {
        const mine = r.participant === highlight;
        return (
          <View
            key={r.participant}
            testID={`table-row-${r.participant}`}
            accessibilityLabel={t`${i + 1}. ${names(r.participant)}: ${plural(r.wins, { one: "# win", other: "# wins" })}, ${plural(r.losses, { one: "# loss", other: "# losses" })}, difference ${r.diff}`}
            style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, minHeight: 40, borderTopWidth: i ? 1 : 0, borderTopColor: palette.borderSubtle, backgroundColor: mine ? palette.tonal : undefined }}
          >
            <AText variant="label" color={palette.fg2} style={{ width: 24 }}>
              {String(i + 1)}
            </AText>
            <AText autoDir variant="label" weight={mine ? "bold" : "semibold"} color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
              {names(r.participant)}
            </AText>
            {[r.played, r.wins, r.losses].map((n, k) => (
              <AText key={k} variant="label" color={palette.fg} style={{ width: 32, textAlign: "center" }}>
                {String(n)}
              </AText>
            ))}
            <AText variant="label" weight="semibold" color={r.diff > 0 ? palette.onlineText : r.diff < 0 ? palette.danger : palette.fg2} style={{ width: 32, textAlign: "center" }}>
              {r.diff > 0 ? `+${r.diff}` : String(r.diff)}
            </AText>
          </View>
        );
      })}
    </View>
  );
}

/** One match: both sides with their scores; the winner in bold; live and disputed marked (drawn again only when its props change) */
export const MatchCard = memo(function MatchCard({ match: m, names, onOpen, live, highlight }: { match: Match; names: Names; onOpen: (m: Match) => void; live?: boolean; highlight?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const done = m.status === "Done" && m.result;
  const edge = m.status === "Disputed" ? palette.warningText : m.status === "Running" || m.status === "Ready" ? palette.online : palette.borderSubtle;
  const side = (id: string | null | undefined, score: number | undefined) => {
    const won = !!done && m.result?.winner === id;
    const mine = !!highlight && id === highlight;
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 24 }}>
        <AText autoDir variant="label" weight={won || mine ? "bold" : "regular"} color={id ? palette.fg : palette.muted} numberOfLines={1} style={{ flex: 1 }}>
          {!id && done && m.result?.decided === "Bye" ? t({ message: "Bye", context: "tournament bracket" }) : names(id)}
        </AText>
        <AText variant="label" weight={won ? "bold" : "regular"} color={won ? palette.accentText : palette.fg2}>
          {score === undefined ? "–" : String(score)}
        </AText>
      </View>
    );
  };
  const status =
    m.status === "Disputed" ? t`Disputed` : m.status === "Running" ? t({ message: "Playing", context: "tournament match" }) : m.status === "Ready" ? t({ message: "Ready", context: "tournament match" }) : m.status === "Done" ? t({ message: "Done", context: "tournament match" }) : t({ message: "Waiting", context: "tournament match" });
  return (
    <Pressable
      testID={`match-card-${m._id}`}
      accessibilityRole="button"
      accessibilityLabel={`${names(m.a)} ${done ? m.result!.score_a : ""} – ${done ? m.result!.score_b : ""} ${names(m.b)}, ${status}${live ? `, ${t`Live commentary`}` : ""}`}
      onPress={() => onOpen(m)}
      style={({ pressed }) => ({ height: CARD_HEIGHT, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.md, backgroundColor: pressed ? palette.navHover : palette.field, borderWidth: 1, borderColor: edge, justifyContent: "center" })}
    >
      {side(m.a, done ? m.result!.score_a : undefined)}
      {side(m.b, done ? m.result!.score_b : undefined)}
      {live ? (
        <View style={{ position: "absolute", top: -8, end: 8, flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 6, height: 16, borderRadius: radius.full, backgroundColor: palette.danger }}>
          <Icon name="microphone" size="xxs" color={palette.onAccent} />
        </View>
      ) : null}
    </Pressable>
  );
});
