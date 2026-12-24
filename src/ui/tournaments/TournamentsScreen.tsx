import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup, ScreenHeader } from "@/ui/app/parts";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { usePullRefresh } from "@/ui/kit/PullRefresh";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { Card } from "@/ui/kit/Layout";
import { EmptyState, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { LevelNote } from "@/ui/server/LevelLock";
import { lockedByLevel, perkLimit, usePerks } from "@/ui/server/perks";

import { fetchServerTournaments } from "./api";
import { useCanManage, useTournamentsAvailable, useTournamentsOn } from "./hooks";
import { compareTournaments, type ListTab, listTab, visibleTo } from "./logic";
import { TournamentRow } from "./parts";
import { useRefreshTick, useServerLoaded, useServerTournaments } from "./store";

/** Most tournaments not finished at once (the contract has no cap: a high one) */
const MOST_ACTIVE = 1000;

/**
 * A server's tournaments (proposal 0006, "Where it shows"): upcoming, live
 * and finished, with "New tournament" for organisers. Opened from the
 * Tournaments row above the channels.
 */
export function TournamentsScreen({ serverId }: { serverId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const available = useTournamentsAvailable();
  const on = useTournamentsOn(serverId);
  const manage = useCanManage(serverId);
  const perks = usePerks(serverId);
  const all = useServerTournaments(serverId);
  const loaded = useServerLoaded(serverId);
  const [tab, setTab] = useState<ListTab>("upcoming");
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  // the gateway's Ready or the app coming back: the list is fetched again
  const tick = useRefreshTick();

  useEffect(() => {
    if (!on) return;
    let live = true;
    fetchServerTournaments(client, serverId).then(
      () => live && setError(undefined),
      (err) => live && setError(describeError(err)),
    );
    return () => {
      live = false;
    };
  }, [client, serverId, on, attempt, tick]);

  const pull = usePullRefresh(async () => {
    await fetchServerTournaments(client, serverId);
    setError(undefined);
  });

  const shown = useMemo(() => all.filter((x) => visibleTo(x, manage)), [all, manage]);
  const lists = useMemo(() => {
    const out: Record<ListTab, typeof shown> = { upcoming: [], live: [], finished: [] };
    for (const x of shown) out[listTab(x.status)].push(x);
    for (const key of Object.keys(out) as ListTab[]) out[key].sort(compareTournaments);
    return out;
  }, [shown]);
  const active = lists.upcoming.length + lists.live.length;
  const maxActive = perkLimit(perks, "tournaments_active", MOST_ACTIVE);
  const full = active >= maxActive;

  const tabs: { id: ListTab; label: string }[] = [
    { id: "upcoming", label: t({ message: "Upcoming", context: "tournaments" }) },
    { id: "live", label: t({ message: "Live", context: "tournament status" }) },
    { id: "finished", label: t({ message: "Finished", context: "tournaments" }) },
  ];
  const list = lists[tab];
  const create = () => router.push({ pathname: "/tournament-edit/[serverId]", params: { serverId } });

  const body = () => {
    if (!on) {
      return (
        <Card testID="tournaments-off" gap={8} style={{ alignItems: "flex-start" }}>
          <AText variant="bodyLoose" color={palette.fg}>
            {available ? t`Tournaments are off in this server.` : t`Tournaments are not available on this Zrzur server.`}
          </AText>
        </Card>
      );
    }
    if (error && !loaded && !all.length)
      return (
        <View style={{ gap: 12, alignItems: "flex-start" }}>
          <NoteBox tone="danger" title={t`Couldn't load the tournaments.`}>{error}</NoteBox>
          <Button size="sm" variant="tonal" label={t`Try again`} testID="tournaments-retry" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      );
    // a refetch keeps the list it has on screen
    if (!loaded && !all.length) return <SkeletonRows count={4} />;
    return (
      <View style={{ gap: 16 }}>
        {error ? <NoteBox tone="danger">{error}</NoteBox> : null}
        {manage && full && maxActive < MOST_ACTIVE ? (
          lockedByLevel(perks) ? (
            <LevelNote testID="tournaments-active-level" text={t`This server can run ${maxActive} tournaments at once. Level 3 runs more; finished and cancelled ones do not count.`} />
          ) : (
            <NoteBox tone="info">{t`This server runs as many tournaments at once as it can (${maxActive}). Finished and cancelled ones do not count.`}</NoteBox>
          )
        ) : null}
        {list.length ? (
          <RowGroup>
            {list.map((x, i) => (
              <TournamentRow key={x._id} tournament={x} first={i === 0} />
            ))}
          </RowGroup>
        ) : (
          <EmptyState
            icon="game-controller"
            title={tab === "live" ? t`Nothing is being played right now` : tab === "finished" ? t`No finished tournaments yet` : t`No tournaments planned yet`}
            text={manage ? t`Run a cup for your community: registration, check-in, bracket and results, all in Zrzur.` : t`When the organisers plan one, it shows up here.`}
            action={manage && tab === "upcoming" && !full ? <Button label={t`New tournament`} onPress={create} testID="tournaments-empty-create" /> : undefined}
          />
        )}
      </View>
    );
  };

  return (
    <SafeAreaView testID="tournaments-page" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <Icon name="game-controller" size="lg" color={palette.fg2} />
        <AText variant="subheadingTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {t`Tournaments`}
        </AText>
        {on && manage ? <Button size="sm" icon="plus" label={t`New tournament`} disabled={full} testID="tournaments-create" onPress={create} /> : null}
      </ScreenHeader>
      {on ? (
        <View style={{ borderBottomWidth: 1, borderBottomColor: palette.borderSubtle }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={t`Which tournaments`} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 4 }}>
            {tabs.map((x) => (
              <Chip key={x.id} testID={`tournaments-tab-${x.id}`} label={x.label} selected={tab === x.id} radio end={lists[x.id].length ? <AText variant="caption" weight="bold" color={palette.fg2}>{String(lists[x.id].length)}</AText> : undefined} onPress={() => setTab(x.id)} />
            ))}
          </ScrollView>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96, gap: 24 }} refreshControl={on ? pull.control : undefined} onScroll={pull.onScroll} scrollEventThrottle={16}>
        {body()}
      </ScrollView>
    </SafeAreaView>
  );
}
