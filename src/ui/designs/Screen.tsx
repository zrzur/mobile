/**
 * The frame every Designs screen shares: the bar, a scrolling page with
 * pull-to-refresh, the dock at the bottom, and the design sheet and report
 * flow any tile can open. On an iPad the page keeps the web's measure
 * (1200 px at most, side padding 3 % of the window between 16 and 40 px,
 * the web's clamp(16px, 3vw, 40px)).
 */
import { useLingui } from "@lingui/react/macro";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useCallback, useState } from "react";
import {
  type LayoutChangeEvent,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { useTheme } from "@/theme/ThemeProvider";
import { PageMenu } from "@/ui/app/PageMenu";
import { FULL_PAGE_MENU_MIN_WIDTH, useSideMenuSlot } from "@/ui/app/sideMenuSlot";
import type { IconName } from "@/ui/Icon";
import { usePullRefresh } from "@/ui/kit";
import { keyboardScrollProps } from "@/ui/kit/keyboard";
import { usePaneWidth } from "@/ui/kit/usePaneWidth";
import { ReportSheet, type ReportSpec } from "@/ui/profile/ReportFlow";

import type { CommunityItem } from "./api";
import { DesignSheet } from "./DesignSheet";
import { DOCK_ROOM, Dock } from "./Dock";
import { GALLERY_KINDS, isWallFilter, type WallFilter } from "./gallery";
import {
  type Chapter,
  DesignsHeader,
  openChapter,
  useChapters,
  widePadding,
} from "./Header";
import { useKindLabels } from "./labels";
import { useDesignsSession } from "./hooks";
import type { WallActions } from "./Wall";

export type ScreenActions = WallActions & {
  /** report a community design */
  onReport: (item: { id: string; label: string }) => void;
  /** lists that may have changed (a design applied, a favourite saved) */
  version: number;
};

const KIND_ICONS: Record<WallFilter, IconName> = {
  all: "squares-four",
  looks: "sparkle",
  decorations: "star",
  nameplates: "identification-card",
  effects: "lightning",
  frames: "user-circle",
  colours: "palette",
  name: "text-aa",
  community: "users-three",
};

/**
 * A wide window: the chapters and the kinds in the side panel (web Designs
 * sidebar). The kind lit is the one in the address (/designs/<kind>).
 */
function useDesignsMenu(chapter: Chapter | undefined) {
  const { t } = useLingui();
  const labels = useKindLabels();
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  const kind: WallFilter | undefined = chapter !== "gallery" ? undefined : isWallFilter(slug) ? slug : "all";
  const go = (path: string, on: boolean) => {
    if (!on) router.replace(path as never);
  };
  const chapters = useChapters();
  useSideMenuSlot(
    <PageMenu
      testID="designs-menu"
      title={t`Designs`}
      groups={[
        {
          rows: chapters.map((c) => {
            const on = c.id === chapter && (c.id !== "gallery" || kind === "all");
            return { id: c.id, icon: c.icon, label: c.label, selected: c.id === chapter, onPress: () => !on && openChapter(c.id), testID: `designs-menu-${c.id}` };
          }),
        },
        {
          title: t`Kinds of designs`,
          rows: GALLERY_KINDS.map((k) => ({
            id: k,
            icon: KIND_ICONS[k],
            label: labels[k],
            selected: kind === k,
            onPress: () => go(k === "all" ? "/designs" : `/designs/${k}`, kind === k),
            testID: `designs-menu-kind-${k}`,
          })),
        },
      ]}
    />,
    { minWidth: FULL_PAGE_MENU_MIN_WIDTH },
  );
}

/** Side padding of a Designs page this wide (its pane, not the window) */
export const pagePadding = (width: number) =>
  Math.round(Math.min(40, Math.max(16, width * 0.03)));

export function DesignsScreen({
  chapter,
  search,
  back,
  dock = true,
  onRefresh,
  onChanged,
  sticky,
  above,
  testID,
  onLayout,
  children,
}: {
  chapter?: Chapter;
  search?: { value: string; onChange: (value: string) => void };
  back?: () => void;
  /** the dock at the bottom (the gallery and the wall only, web lookShown) */
  dock?: boolean;
  onRefresh?: () => Promise<unknown>;
  /** a design was applied or saved in the sheet: lists may have changed */
  onChanged?: () => void;
  /** index of the child that sticks to the top while the page scrolls */
  sticky?: number;
  /** drawn edge to edge before the page's column (a sky, a cover) */
  above?: ReactNode;
  testID?: string;
  /** the screen's own measured width, for a page that sizes itself from it (usePaneWidth) */
  onLayout?: (e: LayoutChangeEvent) => void;
  children: (actions: ScreenActions) => ReactNode;
}) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  // on an iPad the page sits beside the side menu: its own width, not the window's
  const pane = usePaneWidth();
  const width = pane.width;
  const window = useWindowDimensions().width;
  useDesignsSession();
  useDesignsMenu(chapter);
  const [open, setOpen] = useState<CommunityItem | null>(null);
  const [report, setReport] = useState<ReportSpec | null>(null);
  const [version, setVersion] = useState(0);
  const pull = usePullRefresh(async () => {
    await onRefresh?.();
  });

  const onDesign = useCallback(
    (slug: string) =>
      router.push(`/designs/${encodeURIComponent(slug)}` as never),
    [],
  );
  const onMaker = useCallback(
    (id: string) => router.push(`/profile/${id}` as never),
    [],
  );
  // wider than a phone: the web's padding, from the window (its 3vw)
  const pad = window > 600 ? widePadding(window) : pagePadding(width);
  const actions: ScreenActions = {
    onOpen: setOpen,
    onDesign,
    onMaker,
    version,
    onReport: ({ id, label }) =>
      setReport({ kind: "CommunityItem", id, label }),
  };
  const body = children(actions);

  return (
    <SafeAreaView
      testID={testID}
      onLayout={(e) => {
        pane.onLayout(e);
        onLayout?.(e);
      }}
      style={{ flex: 1, backgroundColor: palette.frame }}
      edges={["top", "left", "right"]}
    >
      <DesignsHeader
        chapter={chapter}
        search={search}
        back={back}
        pane={width}
      />
      <ScrollView
        refreshControl={pull.control}
        onScroll={pull.onScroll}
        scrollEventThrottle={16}
        stickyHeaderIndices={
          sticky === undefined ? undefined : [sticky + (above ? 1 : 0)]
        }
        {...keyboardScrollProps}
        contentContainerStyle={{
          paddingBottom: (dock ? DOCK_ROOM : 24) + insets.bottom,
        }}
      >
        {above ? <View>{above}</View> : null}
        {(Array.isArray(body) ? body : [body]).map((part, i) => (
          <View
            key={i}
            style={{
              width: "100%",
              maxWidth: 1200 + 2 * pad,
              alignSelf: "center",
              paddingHorizontal: pad,
              backgroundColor: sticky === i ? palette.frame : undefined,
            }}
          >
            {part}
          </View>
        ))}
      </ScrollView>
      {dock ? <Dock /> : null}
      <DesignSheet
        item={open}
        onClose={() => setOpen(null)}
        onChanged={() => {
          setVersion((v) => v + 1);
          onChanged?.();
        }}
        onReport={(item) => {
          setOpen(null);
          setReport({ kind: "CommunityItem", id: item._id, label: item.name });
        }}
      />
      <ReportSheet spec={report} onClose={() => setReport(null)} />
    </SafeAreaView>
  );
}
