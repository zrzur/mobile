import { useLingui } from "@lingui/react/macro";
import { Pressable, ScrollView, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { isRTL } from "@/ui/kit/direction";
import { EmptyState } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { useTournamentLabels } from "./labels";
import { groupMembers, type Round, roundName, sectionsOf, standings, treeLayout, treeLines } from "./logic";
import { Block } from "./parts";
import type { Match, Participant, StandingRow, Tournament } from "./types";

/** A match card's size in the tree (two 28 px lines, 44 px target with the gap) */
export const CARD_HEIGHT = 60;
const CARD_WIDTH = 188;
const CARD_GAP = 12;
const SPACING = 28;

type Names = (id: string | null | undefined) => string;

/**
 * The bracket of every format, sized for a phone (proposal 0006,
 * "Brackets"): elimination trees scroll sideways a round per column; a
 * league is a table and its rounds; groups show each table, then the
 * knockout tree. Every match opens its page.
 */
export function BracketView({ tournament, matches, participants, onOpen, highlight }: { tournament: Tournament; matches: Match[]; participants: Participant[]; onOpen: (m: Match) => void; highlight?: string }) {
  const { t } = useLingui();
  const byId = new Map(participants.map((p) => [p._id, p.name]));
  const names: Names = (id) => (id ? (byId.get(id) ?? "…") : t({ message: "To be decided", context: "tournament bracket" }));
  if (!matches.length) {
    return <EmptyState icon="list-numbers" title={t`The bracket is drawn at the start`} text={t`Once the tournament starts, the matches show here and update live.`} testID="bracket-empty" />;
  }
  const s = sectionsOf(matches);
  // the match being commented on, while the broadcast is on air
  const lead = tournament.commentary?.enabled && !tournament.commentary.closed_at ? (tournament.commentary.match ?? undefined) : undefined;
  return (
    <View testID="bracket" style={{ gap: 32 }}>
      {s.groups.length ? (
        <>
          {s.groups.map((g) => (
            <Block key={g.index} title={t`Group ${String.fromCharCode(65 + (g.index % 26))}`} testID={`bracket-group-${g.index}`}>
              <Table rows={standings(groupMembers(g.matches), g.matches)} names={names} highlight={highlight} />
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
            <Table rows={standings(participants.filter((p) => p.status !== "Withdrawn" && p.status !== "Pending" && p.status !== "Waitlisted").map((p) => p._id), matches)} names={names} highlight={highlight} />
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

/** One elimination tree, a column per round, scrolled sideways */
function Tree({ rounds, names, onOpen, live, losers, highlight }: { rounds: Round[]; names: Names; onOpen: (m: Match) => void; live?: string; losers?: boolean; highlight?: string }) {
  const { palette } = useTheme();
  const labels = useTournamentLabels();
  const { columns, height } = treeLayout(rounds, CARD_HEIGHT, CARD_GAP);
  // with width 0 and spacing 1, a line's x1 is its column's index
  const lines = treeLines(columns, CARD_HEIGHT, 0, 1);
  const rtl = isRTL();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} testID={losers ? "bracket-losers" : "bracket-tree"} contentContainerStyle={{ paddingBottom: 4 }}>
      <View style={{ flexDirection: "row" }}>
        {columns.map((col, c) => (
          <View key={col.round} style={{ flexDirection: "row" }}>
            <View style={{ width: CARD_WIDTH, gap: 8 }}>
              <AText variant="caption" weight="semibold" color={palette.muted} numberOfLines={1} accessibilityRole="header">
                {labels.round(roundName(c, columns.length, losers))}
              </AText>
              <View style={{ height }}>
                {col.items.map(({ match, top }) => (
                  <View key={match._id} style={{ position: "absolute", top, start: 0, end: 0 }}>
                    <MatchCard match={match} names={names} onOpen={onOpen} live={live === match._id} highlight={highlight} />
                  </View>
                ))}
              </View>
            </View>
            {c < columns.length - 1 ? (
              <View style={{ width: SPACING, paddingTop: 28 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <Svg width={SPACING} height={height} style={rtl ? { transform: [{ scaleX: -1 }] } : undefined}>
                  {lines
                    .filter(([x1]) => x1 === c)
                    .map(([, y1, , y2], i) => (
                      <Path key={i} d={`M0 ${y1} H${SPACING / 2} V${y2} H${SPACING}`} stroke={palette.borderStrong} strokeWidth={1.5} fill="none" />
                    ))}
                </Svg>
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/** A league's or group's rounds as plain lists of match cards */
function RoundList({ rounds, names, onOpen, live }: { rounds: Round[]; names: Names; onOpen: (m: Match) => void; live?: string }) {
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
}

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
          <Block key={i} title={tables.length > 1 ? t`Group ${String.fromCharCode(65 + (i % 26))}` : t`Table`} testID={`final-standings-${i}`}>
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
            accessibilityLabel={t`${i + 1}. ${names(r.participant)}: ${r.wins} wins, ${r.losses} losses, difference ${r.diff}`}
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

/** One match: both sides with their scores; the winner in bold; live and disputed marked */
export function MatchCard({ match: m, names, onOpen, live, highlight }: { match: Match; names: Names; onOpen: (m: Match) => void; live?: boolean; highlight?: string }) {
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
}
