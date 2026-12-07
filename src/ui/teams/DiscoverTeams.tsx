import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup, SearchField } from "@/ui/app/parts";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { Pill } from "@/ui/kit/Pill";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { EmptyState, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { type DiscoverTeamQuery, discoverTeams } from "./api";
import { useTeamLabels } from "./labels";
import { LANGUAGES, REGIONS } from "./logic";
import { TeamRow } from "./parts";
import type { Team } from "./types";

/** Featured teams (the captain's Plus) first, the rest as the server sent them */
export const recruitingOrder = (teams: Team[]) => [...teams.filter((x) => x.featured), ...teams.filter((x) => !x.featured)];

/**
 * Discover › Teams (proposal 0008): "Recruiting now", with filters for the
 * game, the region and the language. A team opens its page to apply.
 */
export function DiscoverTeams() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const labels = useTeamLabels();
  const [game, setGame] = useState("");
  const [query, setQuery] = useState<DiscoverTeamQuery>({});
  const [list, setList] = useState<Team[]>();
  const [next, setNext] = useState<string>();
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const token = useRef(0);

  // the game applies a moment after typing stops
  useEffect(() => {
    const timer = setTimeout(() => setQuery((q) => (q.game === (game.trim() || undefined) ? q : { ...q, game: game.trim() || undefined })), 500);
    return () => clearTimeout(timer);
  }, [game]);

  useEffect(() => {
    const mine = ++token.current;
    discoverTeams(client, query).then(
      (found) => {
        if (mine !== token.current) return;
        setError(undefined);
        setList(found.teams);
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
    setLoadingMore(true);
    try {
      const found = await discoverTeams(client, { ...query, after: next });
      setList((old) => [...(old ?? []), ...found.teams.filter((x) => !old?.some((o) => o._id === x._id))]);
      setNext(found.next);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const filtered = !!query.game || !!query.region || !!query.language;
  const shown = recruitingOrder(list ?? []);

  return (
    <View testID="discover-teams" style={{ gap: 16, paddingTop: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <AText variant="subheadingTight" weight="bold" color={palette.header} accessibilityRole="header">
            {t`Recruiting now`}
          </AText>
          <AText variant="smallLoose" color={palette.fg2}>
            {t`Teams looking for players. Open one to apply.`}
          </AText>
        </View>
        <Button size="sm" variant="tonal" label={t`My teams`} testID="discover-teams-mine" onPress={() => router.push("/teams")} />
      </View>

      <View style={{ flexDirection: "row", minHeight: 44 }}>
        <SearchField value={game} onChange={setGame} placeholder={t`e.g. EA SPORTS FC, Valorant, Chess`} testID="discover-teams-game" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }} accessibilityLabel={t`Region`}>
        <Chip radio label={t`Any region`} selected={!query.region} onPress={() => setQuery((q) => ({ ...q, region: undefined }))} testID="discover-teams-region-any" />
        {REGIONS.map((r) => (
          <Chip key={r} radio label={labels.region(r)} selected={query.region === r} onPress={() => setQuery((q) => ({ ...q, region: r }))} testID={`discover-teams-region-${r}`} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }} accessibilityLabel={t`Languages`}>
        <Chip radio label={t`Any language`} selected={!query.language} onPress={() => setQuery((q) => ({ ...q, language: undefined }))} testID="discover-teams-language-any" />
        {LANGUAGES.map((code) => (
          <Chip key={code} radio label={labels.language(code)} selected={query.language === code} onPress={() => setQuery((q) => ({ ...q, language: code }))} testID={`discover-teams-language-${code}`} />
        ))}
      </ScrollView>

      {error ? (
        <View style={{ gap: 8, alignItems: "flex-start" }}>
          <NoteBox tone="danger">{error}</NoteBox>
          <Button size="sm" variant="tonal" label={t`Try again`} onPress={() => setAttempt((n) => n + 1)} testID="discover-teams-retry" />
        </View>
      ) : null}

      {list === undefined ? (
        <SkeletonRows count={4} />
      ) : shown.length ? (
        <RowGroup>
          {shown.map((x, i) => (
            <TeamRow key={x._id} team={x} first={i === 0} end={x.featured ? <Pill label={t`Featured`} tone="accent" dot={false} /> : undefined} testID={`discover-team-${x._id}`} />
          ))}
        </RowGroup>
      ) : !error ? (
        <EmptyState icon="users-three" title={filtered ? t`No team matches these filters.` : t`No team is recruiting right now.`} testID="discover-teams-empty" />
      ) : null}
      {next ? <Button variant="tonal" label={loadingMore ? t`Loading…` : t`Load more`} status={loadingMore ? "submitting" : "ready"} onPress={() => void loadMore()} testID="discover-teams-more" /> : null}
    </View>
  );
}
