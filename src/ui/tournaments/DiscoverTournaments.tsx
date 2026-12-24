import { useLingui } from "@lingui/react/macro";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup, SearchField } from "@/ui/app/parts";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { Pill } from "@/ui/kit/Pill";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { EmptyState, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { discoverSummary, discoverTournaments, type DiscoverTournamentQuery } from "./api";
import { commentaryOnAir } from "./Commentary";
import { useTournamentLabels } from "./labels";
import { REGIONS } from "./logic";
import { TournamentRow } from "./parts";
import type { DiscoverSummary, Tournament, TournamentRegion, TournamentStatus } from "./types";

const STATUSES: (TournamentStatus | "All")[] = ["All", "Registration", "CheckIn", "Running"];

/**
 * Discover › Tournaments (proposal 0006, "Where it shows"): the line of
 * what is on (starting today, open for registration, live now), filters by
 * game, region and status, and the public tournaments, featured ones first.
 */
export function DiscoverTournaments() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const labels = useTournamentLabels();
  const [summary, setSummary] = useState<DiscoverSummary>();
  const [game, setGame] = useState("");
  const [query, setQuery] = useState<DiscoverTournamentQuery>({});
  const [list, setList] = useState<Tournament[]>();
  // the cursor of the next page (`next`); none: the last page came
  const [next, setNext] = useState<string>();
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const token = useRef(0);

  useEffect(() => {
    discoverSummary(client).then(setSummary, () => undefined);
  }, [client, attempt]);

  // the game is matched whole (the server compares names exactly): it applies a moment after typing stops
  useEffect(() => {
    const timer = setTimeout(() => setQuery((q) => (q.game === (game.trim() || undefined) ? q : { ...q, game: game.trim() || undefined })), 500);
    return () => clearTimeout(timer);
  }, [game]);

  useEffect(() => {
    const mine = ++token.current;
    discoverTournaments(client, query).then(
      (found) => {
        if (mine !== token.current) return;
        setError(undefined);
        setList(found.list);
        setNext(found.next);
      },
      (err) => {
        if (mine !== token.current) return;
        setError(describeError(err));
        setList((old) => old ?? []);
      },
    );
  }, [client, query, attempt]);

  const loadMore = async () => {
    if (!next || loadingMore) return;
    const mine = token.current;
    setLoadingMore(true);
    try {
      const found = await discoverTournaments(client, { ...query, after: next });
      // the filters changed meanwhile: this page belongs to the old list
      if (mine !== token.current) return;
      setList((old) => [...(old ?? []), ...found.list.filter((x) => !old?.some((o) => o._id === x._id))]);
      setNext(found.next);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const statusLabel = (s: TournamentStatus | "All") =>
    s === "All" ? t({ message: "All", context: "tournament status filter" }) : s === "Registration" ? t`Open to enter` : s === "CheckIn" ? t`Check-in` : t({ message: "Live", context: "tournament status filter" });
  const tile = (value: number | undefined, label: string, testID: string) => (
    <View style={{ flex: 1, padding: 12, borderRadius: radius.md, backgroundColor: palette.field, gap: 2 }}>
      <AText testID={testID} variant="title" weight="bold" color={palette.header}>
        {value === undefined ? "–" : String(value)}
      </AText>
      <AText variant="small" color={palette.fg2} numberOfLines={2}>
        {label}
      </AText>
    </View>
  );
  const filtered = !!query.game || !!query.region || !!query.status;
  // the server puts featured ones first on each page: across pages they stay at the top (in their order)
  const shown = useMemo(() => {
    const all = list ?? [];
    return [...all.filter((x) => x.featured), ...all.filter((x) => !x.featured)];
  }, [list]);

  return (
    <View testID="discover-tournaments" style={{ gap: 16, paddingTop: 8 }}>
      <View style={{ gap: 4 }}>
        <AText variant="subheadingTight" weight="bold" color={palette.header} accessibilityRole="header">
          {t`Tournaments`}
        </AText>
        <AText variant="smallLoose" color={palette.fg2}>
          {t`Public tournaments of Zrzur's communities. Join the server to enter.`}
        </AText>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="summary">
        {tile(summary?.starting_today, t`Starting today`, "discover-tournaments-today")}
        {tile(summary?.open_registration, t`Open to enter`, "discover-tournaments-open")}
        {tile(summary?.live_now, t`Live now`, "discover-tournaments-live")}
      </View>

      <View style={{ flexDirection: "row", minHeight: 44 }}>
        <SearchField value={game} onChange={setGame} placeholder={t`Game, e.g. Valorant`} testID="discover-tournaments-game" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }} accessibilityLabel={t`Status`}>
        {STATUSES.map((s) => (
          <Chip key={s} radio label={statusLabel(s)} selected={(query.status ?? "All") === s} onPress={() => setQuery((q) => ({ ...q, status: s === "All" ? undefined : s }))} testID={`discover-tournaments-status-${s}`} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }} accessibilityLabel={t`Region`}>
        {REGIONS.map((r: TournamentRegion) => (
          <Chip key={r} radio label={labels.region(r)} selected={(query.region ?? "All") === r} onPress={() => setQuery((q) => ({ ...q, region: r === "All" ? undefined : r }))} testID={`discover-tournaments-region-${r}`} />
        ))}
      </ScrollView>

      {error ? (
        <View style={{ gap: 8, alignItems: "flex-start" }}>
          <NoteBox tone="danger">{error}</NoteBox>
          <Button size="sm" variant="tonal" label={t`Try again`} onPress={() => setAttempt((n) => n + 1)} testID="discover-tournaments-retry" />
        </View>
      ) : null}

      {list === undefined ? (
        <SkeletonRows count={4} />
      ) : shown.length ? (
        <RowGroup>
          {shown.map((x, i) => (
            <TournamentRow
              key={x._id}
              first={i === 0}
              tournament={x}
              server={x.server_name}
              badge={commentaryOnAir(x) ? <Pill label={t`Live commentary`} tone="danger" testID={`discover-tournament-commentary-${x._id}`} /> : x.featured ? <Pill label={t`Featured`} tone="accent" dot={false} /> : undefined}
              testID={`discover-tournament-${x._id}`}
            />
          ))}
        </RowGroup>
      ) : !error ? (
        <EmptyState
          icon="game-controller"
          title={filtered ? t`No tournaments match` : t`No public tournaments right now`}
          text={filtered ? t`Try another game, region or status.` : t`When a community lists a tournament, it shows here.`}
          testID="discover-tournaments-empty"
        />
      ) : null}
      {next ? <Button variant="tonal" label={loadingMore ? t`Loading…` : t`Load more`} status={loadingMore ? "submitting" : "ready"} onPress={() => void loadMore()} testID="discover-tournaments-more" /> : null}
    </View>
  );
}
