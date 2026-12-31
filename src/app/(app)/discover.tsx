import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { PaneWidthProvider, usePaneWidth } from "@/ui/kit/usePaneWidth";

import { toAuthError } from "@/auth/flow";
import { errorDetails, errorText } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useServerIds } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { PageMenu } from "@/ui/app/PageMenu";
import { PhoneTabs } from "@/ui/app/PhoneTabs";
import { FULL_PAGE_MENU_MIN_WIDTH, useSideMenuSlot } from "@/ui/app/sideMenuSlot";
import { YouSheet } from "@/ui/app/YouSheet";
import { ErrorBox } from "@/ui/auth/parts";
import { discoverApi } from "@/ui/discover/api";
import { CardSkeletons, ListingCard, SectionHead } from "@/ui/discover/Cards";
import { useDiscoverLabels } from "@/ui/discover/labels";
import { CATEGORIES, type DiscoverKind, type DiscoverQuery, type Listing, PAGE_SIZE, browsePage, findLocal, fromBot, fromServer, mergeResults } from "@/ui/discover/logic";
import { type IconName } from "@/ui/Icon";
import { useCdn } from "@/ui/invite/media";
import { AText, Button, Chip, HeaderButton, Icon, SearchField, openExternal, usePullRefresh, useScrollToTop } from "@/ui/kit";
import { DesignsSky } from "@/ui/designs/parts";
import { ReportSheet, type ReportSpec } from "@/ui/profile/ReportFlow";
import { KeyboardSafeScreen, keyboardScrollProps } from "@/ui/kit/keyboard";
import { radius } from "@/theme/tokens";
import { useWide } from "@/ui/app/useWide";
import { DiscoverTeams } from "@/ui/teams/DiscoverTeams";
import { useTeamsAvailable } from "@/ui/teams/hooks";
import { DiscoverTournaments } from "@/ui/tournaments/DiscoverTournaments";
import { useTournamentsAvailable } from "@/ui/tournaments/hooks";

type Filters = { q?: string; category?: string; tag?: string; sort: "popular" | "new"; all?: boolean };
type Row =
  | { key: string; kind: "words" }
  | { key: string; kind: "lead" }
  | { key: string; kind: "card"; listing: Listing }
  | { key: string; kind: "cards"; listings: Listing[] }
  | { key: string; kind: "head"; icon: IconName; title: string; onMore?: () => void } | { key: string; kind: "skeleton" };

/** web Rows: one column on a phone, 2 up to 899 px, 3 up to 1099 px, then 4 (the window's width) */
function discoverColumns(width: number): number {
  return width <= 600 ? 1 : width < 900 ? 2 : width < 1100 ? 3 : 4;
}

/** Cards side by side: runs of cards cut into rows of `columns` */
function inColumns(rows: Row[], columns: number): Row[] {
  if (columns <= 1) return rows;
  const out: Row[] = [];
  let run: Listing[] = [];
  const flush = () => {
    for (let i = 0; i < run.length; i += columns) {
      const listings = run.slice(i, i + columns);
      out.push({ key: `row-${listings[0].id}-${out.length}`, kind: "cards", listings });
    }
    run = [];
  };
  for (const row of rows) {
    if (row.kind === "card") run.push(row.listing);
    else {
      flush();
      out.push(row);
    }
  }
  flush();
  return out;
}

const WEBSITE = "https://zrzur.com";
const APP = "https://app.zrzur.com";

/** The sky at the top of Discover, as tall as the web's on a phone (Hero) */
const HERO_HEIGHT = 280;
/** wider windows: the web's Hero section is 340 px tall, the page 24 px from its sides */
const HERO_HEIGHT_WIDE = 340;

/**
 * Discover (web: src/interface/Discover.tsx at phone width): Servers and
 * Bots as text tabs over the sky of birds, the title on the sky, the topics
 * as big words that stay at the top, the headline and paid top row (each
 * marked "Ad"), hand-picked, then all; results with Popular / New and Load
 * more. A server and a bot each open their own page.
 */
export default function Discover() {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const client = useClient();
  const cdn = useCdn();
  const joined = useServerIds();
  const labels = useDiscoverLabels();
  const pane = usePaneWidth();

  const [kind, setKind] = useState<DiscoverKind>("servers");
  // proposal 0008: a third tab, the teams that are recruiting
  const teamsHere = useTeamsAvailable();
  // proposal 0006: and the public tournaments (when this node has them)
  const tournamentsHere = useTournamentsAvailable();
  const [extraPicked, setExtra] = useState<"teams" | "tournaments" | null>(null);
  const extra = extraPicked === "teams" && teamsHere ? "teams" : extraPicked === "tournaments" && tournamentsHere ? "tournaments" : null;
  // a teams or tournaments tab is open: no server grid, topics or search
  const sideTab = extra !== null;
  const [filters, setFilters] = useState<Filters>({ sort: "popular" });
  const [typed, setTyped] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const [featured, setFeatured] = useState<Listing[]>([]);
  const [popular, setPopular] = useState<Listing[]>([]);
  const [fresh, setFresh] = useState<Listing[]>([]);
  const [topRow, setTopRow] = useState<Listing[]>([]);
  const [results, setResults] = useState<Listing[]>([]);
  const [answered, setAnswered] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<ReturnType<typeof toAuthError> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [joinError, setJoinError] = useState<ReturnType<typeof toAuthError> | null>(null);
  const [report, setReport] = useState<ReportSpec | null>(null);
  const [you, setYou] = useState(false);
  const listRef = useRef<FlashListRef<Row>>(null);
  const token = useRef(0);
  useScrollToTop("discover", listRef);

  const browsing = !filters.all && !filters.q && !filters.category && !filters.tag;
  const typing = !!typed.trim();
  const showResults = !browsing || typing;

  const fetchListings = useCallback(
    async (k: DiscoverKind, query: DiscoverQuery) =>
      k === "servers" ? (await discoverApi.servers(client, query)).map(fromServer) : (await discoverApi.bots(client, query)).map(fromBot),
    [client],
  );

  /** Load the page for the current tab and filters; stale answers are dropped */
  const load = useCallback(
    async (reset = true) => {
      const current = ++token.current;
      setLoading(true);
      setFailed(null);
      try {
        if (!filters.all && !filters.q && !filters.category && !filters.tag) {
          const [f, p, n, row] = await Promise.all([
            fetchListings(kind, { featured: true, limit: 6 }),
            fetchListings(kind, { sort: "popular", limit: PAGE_SIZE }),
            fetchListings(kind, { sort: "new", limit: 8 }),
            (kind === "servers" ? discoverApi.promoted(client).then((r) => (r.servers ?? []).map(fromServer).slice(0, r.slots > 0 ? undefined : 0)) : discoverApi.promotedBots(client).then((r) => (r.bots ?? []).map(fromBot).slice(0, r.slots > 0 ? undefined : 0))).catch(
              () => [] as Listing[],
            ),
          ]);
          if (current !== token.current) return;
          setFeatured(f);
          setPopular(p);
          setFresh(n);
          setTopRow(row);
          return;
        }
        const page = await fetchListings(kind, {
          query: filters.q,
          category: filters.category,
          tag: filters.tag,
          sort: filters.sort,
          limit: PAGE_SIZE,
          offset: reset ? 0 : results.length,
        });
        if (current !== token.current) return;
        setResults((old) => (reset ? page : [...old, ...page]));
        setAnswered(filters.q);
        setHasMore(page.length === PAGE_SIZE);
      } catch (err) {
        if (current !== token.current) return;
        setFailed(toAuthError(err));
      } finally {
        if (current === token.current) setLoading(false);
      }
    },
    [client, fetchListings, filters, kind, results.length],
  );

  // a new tab or filter loads afresh
  const reload = useEffectEvent(() => void load(true));
  useEffect(() => {
    // on the next turn: quick changes in a row (a tab, then a topic) load once
    const timer = setTimeout(reload, 0);
    return () => clearTimeout(timer);
  }, [kind, filters]);

  // the search writes into the filters after a short pause
  useEffect(() => {
    const words = typed.trim();
    if ((words || undefined) === filters.q) return;
    const timer = setTimeout(() => setFilters((f) => ({ ...f, q: words || undefined })), 120);
    return () => clearTimeout(timer);
  }, [typed, filters.q]);

  // top-row views count once per listing per visit
  const seen = useRef(new Set<string>());
  useEffect(() => {
    for (const item of topRow) {
      if (seen.current.has(item.id)) continue;
      seen.current.add(item.id);
      discoverApi.event(client, item.kind, item.id, "view").catch(() => undefined);
    }
  }, [client, topRow]);

  const pull = usePullRefresh(async () => {
    await load(true);
    return true;
  });

  /** Results on screen: what the page can tell now, then the API's list */
  const shown = useMemo(() => {
    const words = typed.trim();
    if (!words) return results;
    const pool = [...featured, ...popular, ...fresh, ...results].filter(
      (item) => item.kind === kind && (!filters.category || item.category === filters.category) && (!filters.tag || item.tags.includes(filters.tag)),
    );
    const local = findLocal(pool, words);
    return words === answered ? mergeResults(results, local) : local;
  }, [typed, results, featured, popular, fresh, kind, filters.category, filters.tag, answered]);
  const waiting = loading || (typing && typed.trim() !== answered);

  const page = useMemo(() => browsePage({ popular, featured, fresh, topRow }), [popular, featured, fresh, topRow]);

  const switchTab = (next: DiscoverKind) => {
    setExtra(null);
    if (next === kind) return;
    setKind(next);
    setTyped("");
    setFilters({ sort: "popular" });
    setResults([]);
    setFeatured([]);
    setPopular([]);
    setFresh([]);
    setTopRow([]);
  };
  const pickCategory = (id?: string) => {
    setTyped("");
    setFilters((f) => ({ sort: f.sort, category: id && f.category !== id ? id : undefined }));
  };
  const clearAll = () => {
    setTyped("");
    setFilters({ sort: "popular" });
  };

  const openListing = (item: Listing) => {
    if (item.promoted) discoverApi.event(client, item.kind, item.id, "click").catch(() => undefined);
    // a bot has its own page, like a server (web 11-27)
    if (item.kind === "bots") router.push({ pathname: "/discover/bots/[id]", params: { id: item.id } });
    else router.push({ pathname: "/discover/[id]", params: { id: item.link ?? item.id } });
  };

  async function joinServer(item: Listing) {
    setJoinError(null);
    if (joined.includes(item.id)) return router.push({ pathname: "/server/[id]", params: { id: item.id } });
    setBusy(item.id);
    try {
      // a listed server is joined by its id; one that takes requests records one instead
      const result = (await client.api.post(`/invites/${item.id}` as never)) as { type?: string };
      if (result?.type === "JoinRequest") router.push({ pathname: "/discover/[id]", params: { id: item.link ?? item.id } });
      else router.push({ pathname: "/server/[id]", params: { id: item.id } });
    } catch (err) {
      setJoinError(toAuthError(err));
    } finally {
      setBusy(undefined);
    }
  }

  const addBot = (id: string) => {
    router.push({ pathname: "/bot/[id]", params: { id } });
  };

  const action = (item: Listing) =>
    item.kind === "servers" ? (
      <Button
        size="sm"
        variant="tonal"
        testID={`discover-join-${item.id}`}
        label={joined.includes(item.id) ? t`Visit` : t`Join`}
        status={busy === item.id ? "submitting" : "ready"}
        onPress={() => void joinServer(item)}
      />
    ) : (
      <Button size="sm" variant="tonal" testID={`discover-add-${item.id}`} label={t`Add`} onPress={() => addBot(item.id)} />
    );

  const rows = useMemo((): Row[] => {
    const cards = (items: Listing[], prefix: string): Row[] => items.map((listing) => ({ key: `${prefix}-${listing.id}`, kind: "card", listing }));
    // the topics first: the one row that stays at the top (web Words, sticky on a phone)
    const lead: Row[] = [{ key: "words", kind: "words" }, ...(joinError || showResults ? [{ key: "lead", kind: "lead" } as Row] : [])];
    if (showResults) {
      const out = [...lead, ...cards(shown, "r")];
      if (waiting && !shown.length) out.push({ key: "skeleton", kind: "skeleton" });
      return out;
    }
    const out: Row[] = [...lead];
    const paid = [...(page.paid ? [page.paid] : []), ...page.topRow];
    if (paid.length) {
      if (page.topRow.length) out.push({ key: "h-top", kind: "head", icon: "megaphone", title: t`Top row` });
      out.push(...cards(paid, "p"));
    }
    if (page.picked.length) {
      out.push({ key: "h-picked", kind: "head", icon: "seal-check", title: t`Hand-picked` });
      out.push(...cards(page.picked, "f"));
    }
    if (page.list.length) {
      out.push({
        key: "h-all",
        kind: "head",
        icon: "squares-four",
        title: kind === "servers" ? t`All servers` : t`All bots`,
        // only when the first page may not be everything (web: popular ≥ PAGE_SIZE)
        onMore: popular.length >= PAGE_SIZE ? () => setFilters((f) => ({ ...f, all: true })) : undefined,
      });
      out.push(...cards(page.list, "a"));
    }
    if (loading && !page.list.length && !page.picked.length) out.push({ key: "skeleton", kind: "skeleton" });
    return out;
  }, [showResults, shown, waiting, page, kind, loading, popular.length, joinError, t]);
  const { width: windowWidth } = useWindowDimensions();
  const columns = discoverColumns(windowWidth);
  const gutter = columns > 1 ? 24 : 16;
  /** a phone of 375 pt or less: the tabs sit closer */
  const narrow = windowWidth <= 375;
  const heroHeight = columns > 1 ? HERO_HEIGHT_WIDE : HERO_HEIGHT;
  const grid = useMemo(() => inColumns(rows, columns), [rows, columns]);

  const resultsTitle = typed.trim() || filters.q ? t`Results for “${typed.trim() || filters.q}”` : filters.tag ? `#${filters.tag}` : filters.category ? labels.category(filters.category) : kind === "bots" ? t`All bots` : t`All servers`;
  const searchLabel = kind === "bots" ? t`Search bots` : t`Search servers`;
  // a server of yours not on Discover yet (follows joins, leaves and the setting)
  const unlistedId = useSolid(useCallback(() => client.servers.toList().find((s) => s.ownerId === client.user?.id && !s.discoverable)?.id, [client]));
  const unlisted = unlistedId ? client.servers.get(unlistedId) : undefined;
  const wide = useWide();

  // a wide window: Servers, Bots and the topics in the side panel (web Discover sidebar)
  useSideMenuSlot(
    <PageMenu
      testID="discover-menu"
      title={t`Discover`}
      groups={[
        {
          rows: [
            { id: "servers", icon: "users-three", label: t`Servers`, selected: !sideTab && kind === "servers", onPress: () => switchTab("servers"), testID: "discover-menu-servers" },
            { id: "bots", icon: "robot", label: t`Bots`, selected: !sideTab && kind === "bots", onPress: () => switchTab("bots"), testID: "discover-menu-bots" },
            ...(teamsHere ? [{ id: "teams", icon: "users" as IconName, label: t`Teams`, selected: extra === "teams", onPress: () => setExtra("teams"), testID: "discover-menu-teams" }] : []),
            ...(tournamentsHere
              ? [{ id: "tournaments", icon: "trophy" as IconName, label: t`Tournaments`, selected: extra === "tournaments", onPress: () => setExtra("tournaments"), testID: "discover-menu-tournaments" }]
              : []),
          ],
        },
        {
          title: t`Categories`,
          rows: [
            { id: "all", icon: "squares-four", label: t`All`, selected: !filters.category && !filters.tag && !typing, onPress: clearAll, testID: "discover-menu-all" },
            ...CATEGORIES[kind].map((c) => ({
              id: c.id,
              icon: c.icon as IconName,
              label: labels.category(c.id),
              selected: filters.category === c.id,
              onPress: () => (filters.category === c.id ? undefined : pickCategory(c.id)),
              testID: `discover-menu-${c.id}`,
            })),
          ],
        },
      ]}
    />,
    { minWidth: FULL_PAGE_MENU_MIN_WIDTH },
  );

  const tabs: { id: DiscoverKind | "teams" | "tournaments"; icon: IconName; label: string }[] = [
    { id: "servers", icon: "users-three", label: t`Servers` },
    { id: "bots", icon: "robot", label: t`Bots` },
    ...(teamsHere ? [{ id: "teams" as const, icon: "users" as IconName, label: t`Teams` }] : []),
    ...(tournamentsHere ? [{ id: "tournaments" as const, icon: "trophy" as IconName, label: t`Tournaments` }] : []),
  ];
  const hero = !showResults && !sideTab;

  // the one bar (Servers and Bots, the search at its end) and, without a
  // search or a filter, the sky of birds with the title on its lower part
  const header = (
    <View testID="discover-top" style={{ marginHorizontal: -gutter, paddingHorizontal: gutter, paddingTop: 8, minHeight: hero ? heroHeight : undefined }}>
      {hero ? (
        // under the tabs, so no bird crosses their words
        <View pointerEvents="none" style={{ position: "absolute", top: 56, bottom: 0, start: 0, end: 0, overflow: "hidden" }}>
          <DesignsSky lit={popular.length + featured.length} />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 }}>
        {/* three tabs do not fit a narrow phone (320–375 pt): the row scrolls, like Friends' filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          accessibilityLabel={t`Discover`}
          testID="discover-tabs"
          style={{ flex: 1, alignSelf: "stretch" }}
          contentContainerStyle={{ flexDirection: "row", gap: narrow ? 0 : 4 }}
        >
          {tabs.map((tab) => {
            const on = tab.id === "teams" || tab.id === "tournaments" ? extra === tab.id : !sideTab && kind === tab.id;
            return (
              <Pressable
                key={tab.id}
                testID={`discover-tab-${tab.id}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                aria-selected={on}
                onPress={() => (tab.id === "teams" || tab.id === "tournaments" ? setExtra(tab.id) : switchTab(tab.id))}
                style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.7 : 1 })}
              >
                <Icon name={tab.icon} size="lg" color={on ? palette.header : palette.muted} />
                <AText variant="body" weight="semibold" color={on ? palette.header : palette.muted} numberOfLines={1}>
                  {tab.label}
                </AText>
                {/* the open tab: a short underline in the accent */}
                <View style={{ position: "absolute", start: narrow ? 8 : 12, end: narrow ? 8 : 12, bottom: 0, height: 3, borderTopLeftRadius: radius.xs, borderTopRightRadius: radius.xs, backgroundColor: on ? palette.accent : "transparent" }} />
              </Pressable>
            );
          })}
        </ScrollView>
        {sideTab ? null : (
          <HeaderButton
            icon={searchOpen ? "x" : "magnifying-glass"}
            label={searchLabel}
            testID="discover-search-toggle"
            onPress={() => {
              if (searchOpen) setTyped("");
              setSearchOpen((v) => !v);
            }}
          />
        )}
      </View>
      {searchOpen && !sideTab ? (
        <View style={{ flexDirection: "row", paddingBottom: 8 }}>
          <SearchField value={typed} onChange={setTyped} placeholder={searchLabel} testID="search-discover" />
        </View>
      ) : null}

      {hero ? (
        <View style={{ flex: 1, justifyContent: "flex-end", gap: 8, paddingTop: 16, paddingBottom: 24 }}>
          {/* all in the heading colour (web Hero: the word is no longer lit) */}
          <AText variant="hero" weight="bold" color={palette.header} accessibilityRole="header" style={{ maxWidth: 520 }}>
            {kind === "servers" ? (
              <Trans>
                Find your{" "}
                <AText variant="hero" weight="bold" color={palette.header}>
                  community
                </AText>
              </Trans>
            ) : (
              <Trans>
                Find the right{" "}
                <AText variant="hero" weight="bold" color={palette.header}>
                  bot
                </AText>
              </Trans>
            )}
          </AText>
          <AText variant="bodyLoose" color={palette.fg2} style={{ maxWidth: 480 }}>
            {kind === "servers" ? t`Communities reviewed by the Zrzur team.` : t`See what each bot does and which permissions it asks for.`}
          </AText>
        </View>
      ) : null}
    </View>
  );

  /** The topics as big words, the current one lit (web Words); this row stays at the top */
  const words = columns > 1 ? (
    // a wider window: every word, in as many rows as it takes (web Words over 600 px)
    <View accessibilityLabel={t`Categories`} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, paddingTop: 12, paddingBottom: 4, backgroundColor: palette.frame }}>
      <Word wide label={t`All`} on={!filters.category && !filters.tag && !typing} onPress={clearAll} testID="discover-category-all" />
      {CATEGORIES[kind].map((c) => (
        <Word wide key={c.id} label={labels.category(c.id)} on={filters.category === c.id} onPress={() => pickCategory(c.id)} testID={`discover-category-${c.id}`} />
      ))}
      {filters.tag ? <Word wide label={`#${filters.tag}`} on clear accessibilityLabel={t`Remove filter`} onPress={() => setFilters((f) => ({ ...f, tag: undefined }))} testID="discover-tag-clear" /> : null}
    </View>
  ) : (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={t`Categories`}
      style={{ marginHorizontal: -16, backgroundColor: palette.frame }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4, gap: 16, alignItems: "center" }}
    >
      <Word label={t`All`} on={!filters.category && !filters.tag && !typing} onPress={clearAll} testID="discover-category-all" />
      {CATEGORIES[kind].map((c) => (
        <Word key={c.id} label={labels.category(c.id)} on={filters.category === c.id} onPress={() => pickCategory(c.id)} testID={`discover-category-${c.id}`} />
      ))}
      {filters.tag ? <Word label={`#${filters.tag}`} on clear accessibilityLabel={t`Remove filter`} onPress={() => setFilters((f) => ({ ...f, tag: undefined }))} testID="discover-tag-clear" /> : null}
    </ScrollView>
  );

  const lead = (
    <View style={{ gap: 12, paddingTop: 8, paddingBottom: 12 }}>
      {joinError ? <ErrorBox message={errorText(i18n, joinError)} details={errorDetails(joinError)} /> : null}

      {showResults ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <View style={{ flexShrink: 1 }}>
            <AText autoDir={resultsTitle} variant="subheadingTight" weight="bold" color={palette.header} accessibilityRole="header" numberOfLines={1}>
              {resultsTitle}
            </AText>
            {shown.length ? (
              <AText variant="small" color={palette.muted} accessibilityLiveRegion="polite">
                {t`${plural(shown.length, { one: "# result", other: "# results" })}`}
              </AText>
            ) : null}
          </View>
          <View accessibilityLabel={t`Sort`} style={{ flexDirection: "row", gap: 8 }}>
            <Chip radio label={t`Popular`} selected={filters.sort === "popular"} onPress={() => setFilters((f) => ({ ...f, sort: "popular" }))} testID="discover-sort-popular" />
            <Chip radio label={t`New`} selected={filters.sort === "new"} onPress={() => setFilters((f) => ({ ...f, sort: "new" }))} testID="discover-sort-new" />
          </View>
        </View>
      ) : null}
    </View>
  );

  const footer = (
    <View style={{ gap: 16, paddingTop: 12 }}>
      {failed ? (
        <View testID="discover-error" style={{ alignItems: "center", gap: 12, paddingVertical: 24 }}>
          <AText variant="body" weight="semibold" color={palette.fg} style={{ alignSelf: "stretch", textAlign: "center" }}>
            {t`Discover couldn't be loaded right now.`}
          </AText>
          {failed.type !== "Network" ? <ErrorBox message={errorText(i18n, failed)} details={errorDetails(failed)} /> : null}
          <Button testID="discover-retry" variant="tonal" label={t`Try again`} onPress={() => void load(true)} />
        </View>
      ) : null}

      {showResults && !waiting && !failed && !shown.length ? (
        <View testID="discover-empty" style={{ alignItems: "center", gap: 8, paddingVertical: 24 }}>
          <AText variant="body" weight="semibold" color={palette.fg} style={{ alignSelf: "stretch", textAlign: "center" }}>
            {t`Nothing matches your search.`}
          </AText>
          <AText variant="label" color={palette.muted} style={{ alignSelf: "stretch", textAlign: "center" }}>
            {t`Try another word, tag or category.`}
          </AText>
          <Button variant="tonal" label={t`Clear filters`} onPress={clearAll} testID="discover-clear" />
        </View>
      ) : null}
      {showResults && !waiting && !failed && !shown.length && popular.length ? (
        <View style={{ gap: 12 }}>
          <SectionHead icon="lightning" title={kind === "servers" ? t`Popular communities` : t`Popular bots`} />
          {popular.slice(0, 4).map((item) => (
            <ListingCard key={item.id} listing={item} cdn={cdn} onOpen={() => openListing(item)} action={action(item)} />
          ))}
        </View>
      ) : null}
      {showResults && hasMore && !typing ? (
        <Button variant="tonal" testID="discover-more" label={loading ? t`Loading…` : t`Load more`} status={loading ? "submitting" : "ready"} onPress={() => void load(false)} fill />
      ) : null}

      {!showResults && !loading && !failed && !popular.length && !featured.length ? (
        <View testID="discover-empty" style={{ alignItems: "center", gap: 8, paddingVertical: 24 }}>
          <AText variant="body" weight="semibold" color={palette.fg} style={{ alignSelf: "stretch", textAlign: "center" }}>
            {kind === "servers" ? t`No servers are listed yet.` : t`No bots are listed yet.`}
          </AText>
        </View>
      ) : null}

      {/* bot makers list their bots from the Developer Portal, a computer tool: servers only on the phone */}
      {!showResults && kind === "servers" ? (
        // for owners: how to get listed (web Owners, one column on a phone). A plain box: a raspberry tint on
        // the dark frame turns a muddy purple; the raspberry button is the one colour in it (Maher 2026-12-13)
        <View testID="discover-owners" style={{ gap: 16, padding: 16, borderRadius: radius.box, borderWidth: 1, borderColor: palette.cardBorder, backgroundColor: palette.field }}>
          <Icon name={kind === "servers" ? "users-three" : "robot"} size="xxl" color={palette.header} />
          <View style={{ gap: 4 }}>
            <AText variant="subheading" weight="bold" color={palette.header}>
              {kind === "servers" ? t`Own a server?` : t`Made a bot?`}
            </AText>
            <AText variant="smallLoose" color={palette.header}>
              {kind === "servers" ? t`List it from Server settings → Discover.` : t`List it from the bot's settings.`}
            </AText>
          </View>
          {kind === "servers" && unlisted ? (
            <Pressable
              testID="discover-owners-add"
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/server-section/[id]/[section]", params: { id: unlisted.id, section: "overview" } })}
              // as wide as its words on a tablet (it stretched 1200 px across the pane)
              style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.md, alignItems: "center", justifyContent: "center", alignSelf: wide ? "flex-start" : "stretch", backgroundColor: pressed ? palette.accentPressed : palette.accent })}
            >
              {/* two lines when the server's name is long: a cut-off action does not say what it does */}
              <AText variant="bodyTight" weight="semibold" color={palette.onAccent} numberOfLines={2} style={{ textAlign: "center" }}>
                <Trans>
                  Add <AText variant="bodyTight" weight="semibold" color={palette.onAccent}>{unlisted.name}</AText> to Discover
                </Trans>
              </AText>
            </Pressable>
          ) : (
            <Pressable
              testID="discover-owners-link"
              accessibilityRole="link"
              onPress={() => void openExternal(kind === "servers" ? `${WEBSITE}/legal/discover-guidelines` : `${APP}/developers`)}
              style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 16, borderRadius: radius.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: pressed ? palette.accentPressed : palette.accent })}
            >
              <AText variant="label" weight="medium" color={palette.onAccent}>
                {kind === "servers" ? t`Discover rules` : t`Developer Portal`}
              </AText>
              <Icon name="arrow-square-out" size="md" color={palette.onAccent} />
            </Pressable>
          )}
        </View>
      ) : null}
      <View style={{ height: 96 }} />
    </View>
  );

  return (
    // the cards lay themselves out from this pane's width, not the window's (iPad wide layout)
    <PaneWidthProvider width={pane.width}>
    <SafeAreaView onLayout={pane.onLayout} style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      {/* the list ends above the keyboard while the search is typed in */}
      <KeyboardSafeScreen inset={insets.bottom}>
      <FlashList
        ref={listRef}
        testID="discover-list"
        refreshControl={pull.control}
        onScroll={pull.onScroll}
        scrollEventThrottle={16}
        {...keyboardScrollProps}
        data={sideTab ? [] : grid}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        // phones: room under the last cards for the floating tab bar (as the conversation list)
        // the side margin sits on each row, not on the list: a sticky row is drawn
        // outside the list's padding and lost it
        contentContainerStyle={{ paddingBottom: columns > 1 ? 24 : 96 }}
        ListHeaderComponent={<View style={{ paddingHorizontal: gutter }}>{header}</View>}
        ListFooterComponent={<View style={{ paddingHorizontal: gutter }}>{extra === "teams" ? <DiscoverTeams /> : extra === "tournaments" ? <DiscoverTournaments /> : footer}</View>}
        // the topics stay at the top while the page scrolls (web Words, sticky on a phone)
        stickyHeaderIndices={columns > 1 || sideTab ? undefined : [0]}
        renderItem={({ item: row }) => (
          <View style={{ paddingHorizontal: gutter, backgroundColor: row.kind === "words" ? palette.frame : undefined }}>
          {row.kind === "words" ? (
            words
          ) : row.kind === "lead" ? (
            lead
          ) : row.kind === "head" ? (
            <View style={{ paddingTop: 12, paddingBottom: 4 }}>
              <SectionHead icon={row.icon} title={row.title} onMore={row.onMore} />
            </View>
          ) : row.kind === "skeleton" ? (
            <CardSkeletons count={3} />
          ) : row.kind === "cards" ? (
            // web Rows: equal columns 8 apart, a short last row keeps its gaps
            <View style={{ flexDirection: "row", gap: 8, paddingBottom: 8 }}>
              {Array.from({ length: columns }, (_, i) => {
                const listing = row.listings[i];
                return (
                  <View key={listing?.id ?? `gap-${i}`} style={{ flex: 1, minWidth: 0 }}>
                    {listing ? <ListingCard listing={listing} cdn={cdn} onOpen={() => openListing(listing)} action={action(listing)} /> : null}
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={{ paddingBottom: 12 }}>
              <ListingCard listing={row.listing} cdn={cdn} onOpen={() => openListing(row.listing)} action={action(row.listing)} />
            </View>
          )}
          </View>
        )}
      />
      </KeyboardSafeScreen>
      <PhoneTabs current="discover" onYou={() => setYou(true)} />
      <YouSheet visible={you} onClose={() => setYou(false)} />
      <ReportSheet spec={report} onClose={() => setReport(null)} />
    </SafeAreaView>
    </PaneWidthProvider>
  );
}

/** One topic as a big word: lit when it is the one shown (web Words, 18 px on a phone) */
function Word({ label, on, clear, wide, onPress, accessibilityLabel, testID }: { label: string; on: boolean; clear?: boolean; wide?: boolean; onPress: () => void; accessibilityLabel?: string; testID?: string }) {
  const { palette } = useTheme();
  const colour = on ? palette.header : palette.muted;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: on }}
      aria-current={on ? "true" : undefined}
      onPress={onPress}
      // a short word ("All") starts at the column's edge like the rows under it, not centred in its 44 px target
      style={({ pressed }) => ({ minHeight: 44, minWidth: 44, flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: 8, opacity: pressed ? 0.7 : 1 })}
    >
      {/* a tablet keeps the phone's size: the heading size read as shouting across a wide pane */}
      <AText autoDir={clear ? label : undefined} variant="subheading" weight="bold" color={colour} numberOfLines={1}>
        {label}
      </AText>
      {clear ? <Icon name="x" size="md" color={colour} /> : null}
    </Pressable>
  );
}
