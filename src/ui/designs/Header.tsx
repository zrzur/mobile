/**
 * The bar every Designs screen opens on (web designs/Stage.tsx at phone
 * width): the way back, the feather and the name, the search icon on the
 * top line; the search field under it when opened; the chapters as a row
 * of named chips (owner, 2026-11-17: the top line was crowded and its icons
 * hard to reach). Gallery, Favourites and, for creators only, Creator
 * Studio, which is a web page on a phone: it opens in the browser.
 *
 * Wider than a phone (web Stage.tsx above 600 px) it is one bar: the way
 * back, the name, the chapters as icon tabs right after it with the one
 * open underlined, the search at the end (an icon below 900 px, the field
 * itself from there; "Home" beside the arrow too). The chapters' names show
 * from a 1100 px page on.
 */
import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import {
  AText,
  ChromeScale,
  HeaderButton,
  Icon,
  type IconName,
  PressScale,
  SearchField,
  openExternal,
} from "@/ui/kit";
import { radius } from "@/theme/tokens";

import { Feather } from "./Feather";
import { useCreatorAccess } from "./hooks";
import { STUDIO_URL } from "./routes";

/** The Designs pages a tab leads to; creators' pages have no tab any more (web, 2026-11-30) */
export type Chapter = "gallery" | "creators" | "favourites";

export const CHAPTER_PATH: Record<Chapter, string> = {
  gallery: "/designs",
  creators: "/designs/creators",
  favourites: "/designs/favourites",
};

export type ChapterTab = {
  id: Chapter | "studio";
  icon: IconName;
  label: string;
  hint: string;
};

/** The chapters as the web names them: Creator Studio only for those who may open it */
export function useChapters(): ChapterTab[] {
  const { t } = useLingui();
  const studio = useCreatorAccess();
  return [
    {
      id: "gallery",
      icon: "compass",
      label: t`Gallery`,
      hint: t`Find a look you like`,
    },
    {
      id: "favourites",
      icon: "heart",
      label: t`Favourites`,
      hint: t`Designs you saved`,
    },
    ...(studio
      ? [
          {
            id: "studio" as const,
            icon: "upload-simple" as IconName,
            label: t`Creator Studio`,
            hint: t`Upload your designs`,
          },
        ]
      : []),
  ];
}

/** Open a chapter: Creator Studio is a web page on a phone */
export function openChapter(id: ChapterTab["id"]) {
  if (id === "studio") void openExternal(STUDIO_URL);
  else router.replace(CHAPTER_PATH[id] as never);
}

/** The web's page side padding, clamp(16px, 3vw, 40px): from the window, as the web's vw */
export const widePadding = (window: number) =>
  Math.round(Math.min(40, Math.max(16, window * 0.03)));

/** Leave Designs: back where you came from, or Home */
export function leaveDesigns() {
  if (router.canGoBack()) router.back();
  else router.replace("/home");
}

export function DesignsHeader({
  chapter,
  search,
  back,
  pane,
}: {
  chapter?: Chapter;
  search?: { value: string; onChange: (value: string) => void };
  back?: () => void;
  /** the page's own width (the chapters' names show from 1100 px) */
  pane?: number;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const chapters = useChapters();
  const window = useWindowDimensions().width;
  if (window > 600)
    return (
      <WideHeader
        chapter={chapter}
        search={search}
        back={back}
        window={window}
        pane={pane ?? window}
      />
    );
  return (
    <ChromeScale>
      <View style={{ backgroundColor: palette.frame }}>
        <View
          style={{
            minHeight: 52,
            paddingTop: 8,
            paddingHorizontal: 12,
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
          }}
        >
          <View style={{ marginStart: -4 }}>
            <HeaderButton
              icon="arrow-left"
              label={back ? t`Back` : t`Leave designs`}
              testID="designs-back"
              onPress={back ?? leaveDesigns}
            />
          </View>
          {/* the feather and the name (web Stage Brand) */}
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              minWidth: 0,
            }}
          >
            <Feather color={palette.header} />
            <AText
              variant="bodyLarge"
              weight="bold"
              color={palette.header}
              numberOfLines={1}
              style={{ flexShrink: 1 }}
              accessibilityRole="header"
            >
              {t`Designs`}
            </AText>
          </View>
          {search ? (
            <HeaderButton
              icon={open ? "x" : "magnifying-glass"}
              label={t`Search designs`}
              testID="designs-search-toggle"
              onPress={() => {
                if (open && search.value) search.onChange("");
                setOpen(!open);
              }}
            />
          ) : null}
        </View>
        {search && open ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
            <SearchField
              value={search.value}
              onChange={search.onChange}
              placeholder={t`Search designs`}
              testID="designs-search"
              autoFocus
            />
          </View>
        ) : null}
        {chapter ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingTop: 2,
              paddingBottom: 6,
              gap: 8,
            }}
            accessibilityRole="tablist"
            accessibilityLabel={t`Designs`}
          >
            {chapters.map((c) => {
              const on = c.id === chapter;
              return (
                <PressScale
                  key={c.id}
                  testID={`designs-chapter-${c.id}`}
                  accessibilityRole={c.id === "studio" ? "link" : "tab"}
                  accessibilityLabel={c.label}
                  accessibilityHint={c.hint}
                  accessibilityState={{ selected: on }}
                  aria-selected={on}
                  haptic={on ? undefined : "selection"}
                  onPress={() => !on && openChapter(c.id)}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <View
                    style={{
                      height: 36,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingStart: 12,
                      paddingEnd: 14,
                      borderRadius: radius.full,
                      backgroundColor: on ? palette.navSelected : palette.field,
                    }}
                  >
                    <Icon
                      name={c.icon}
                      size="lg"
                      color={on ? palette.fg : palette.fg2}
                    />
                    <AText
                      variant="label"
                      weight="semibold"
                      color={on ? palette.fg : palette.fg2}
                    >
                      {c.label}
                    </AText>
                  </View>
                </PressScale>
              );
            })}
          </ScrollView>
        ) : null}
      </View>
    </ChromeScale>
  );
}

/** The bar wider than a phone (web Stage Bar above 600 px) */
function WideHeader({
  chapter,
  search,
  back,
  window,
  pane,
}: {
  chapter?: Chapter;
  search?: { value: string; onChange: (value: string) => void };
  back?: () => void;
  window: number;
  pane: number;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const chapters = useChapters();
  // from 900 px: a taller bar, "Home" by the arrow, the field in the bar
  const desktop = window >= 900;
  const named = pane >= 1100;
  const inset = desktop ? 10 : 8;
  const pad = widePadding(window);
  return (
    <ChromeScale>
      <View style={{ backgroundColor: palette.frame, paddingHorizontal: pad }}>
        <View
          style={{
            minHeight: desktop ? 64 : 44,
            flexDirection: "row",
            alignItems: "center",
            gap: desktop ? 16 : 4,
          }}
        >
          {desktop && !back ? (
            <PressScale
              testID="designs-back"
              accessibilityRole="button"
              accessibilityLabel={t`Leave designs`}
              onPress={leaveDesigns}
              style={({ pressed, hovered }) => ({
                minHeight: 44,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 8,
                marginStart: -8,
                borderRadius: radius.sm,
                backgroundColor:
                  pressed || hovered ? palette.navHover : "transparent",
              })}
            >
              <Icon name="arrow-left" size="menu" color={palette.fg2} />
              <AText variant="label" weight="semibold" color={palette.fg2}>
                {t`Home`}
              </AText>
            </PressScale>
          ) : (
            <View style={{ marginStart: -8 }}>
              <HeaderButton
                icon="arrow-left"
                label={back ? t`Back` : t`Leave designs`}
                testID="designs-back"
                onPress={back ?? leaveDesigns}
              />
            </View>
          )}
          {/* the feather and the name (web Stage Brand) */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              flexShrink: 1,
            }}
          >
            <Feather color={palette.header} />
            <AText
              variant="bodyLarge"
              weight="bold"
              color={palette.header}
              numberOfLines={1}
              accessibilityRole="header"
            >
              {t`Designs`}
            </AText>
          </View>
          {/* the chapters: icons with an underline under the one open (web Tabs) */}
          <View
            accessibilityRole="tablist"
            accessibilityLabel={t`Designs`}
            style={{
              flexDirection: "row",
              alignSelf: "stretch",
              gap: 4,
              marginEnd: "auto",
            }}
          >
            {chapter
              ? chapters.map((c) => {
                  const on = c.id === chapter;
                  return (
                    <PressScale
                      key={c.id}
                      testID={`designs-chapter-${c.id}`}
                      accessibilityRole={c.id === "studio" ? "link" : "tab"}
                      accessibilityLabel={c.label}
                      accessibilityHint={c.hint}
                      accessibilityState={{ selected: on }}
                      aria-selected={on}
                      haptic={on ? undefined : "selection"}
                      onPress={() => !on && openChapter(c.id)}
                      style={{
                        minWidth: 44,
                        minHeight: 44,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        paddingHorizontal: named ? 12 : inset,
                      }}
                    >
                      {({ hovered }) => (
                        <>
                          <Icon
                            name={c.icon}
                            size="lg"
                            color={on || hovered ? palette.fg : palette.muted}
                          />
                          {named ? (
                            <AText
                              variant="body"
                              weight="semibold"
                              color={on || hovered ? palette.fg : palette.muted}
                            >
                              {c.label}
                            </AText>
                          ) : null}
                          {on ? (
                            <View
                              style={{
                                position: "absolute",
                                start: named ? 12 : inset,
                                end: named ? 12 : inset,
                                bottom: 0,
                                height: 3,
                                borderTopStartRadius: radius.bar,
                                borderTopEndRadius: radius.bar,
                                backgroundColor: palette.accent,
                              }}
                            />
                          ) : null}
                        </>
                      )}
                    </PressScale>
                  );
                })
              : null}
          </View>
          {search && desktop ? (
            <View style={{ width: 320, flexShrink: 1, minWidth: 160 }}>
              <SearchField
                value={search.value}
                onChange={search.onChange}
                placeholder={t`Search designs`}
                testID="designs-search"
              />
            </View>
          ) : search ? (
            <View style={{ marginEnd: -8 }}>
              <HeaderButton
                icon={open ? "x" : "magnifying-glass"}
                label={t`Search designs`}
                testID="designs-search-toggle"
                onPress={() => {
                  if (open && search.value) search.onChange("");
                  setOpen(!open);
                }}
              />
            </View>
          ) : null}
        </View>
        {search && open && !desktop ? (
          <View style={{ paddingBottom: 8 }}>
            <SearchField
              value={search.value}
              onChange={search.onChange}
              placeholder={t`Search designs`}
              testID="designs-search"
              autoFocus
            />
          </View>
        ) : null}
      </View>
    </ChromeScale>
  );
}
