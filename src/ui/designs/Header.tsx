/**
 * The bar every Designs screen opens on (web designs/Stage.tsx at phone
 * width): the way back, the feather and the name, the search icon on the
 * top line; the search field under it when opened; the chapters as a row
 * of named chips (owner, 2026-11-17: the top line was crowded and its icons
 * hard to reach). Gallery, Favourites and, for creators only, Creator
 * Studio, which is a web page on a phone: it opens in the browser.
 */
import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";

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

/** Leave Designs: back where you came from, or Home */
export function leaveDesigns() {
  if (router.canGoBack()) router.back();
  else router.replace("/home");
}

export function DesignsHeader({
  chapter,
  search,
  back,
}: {
  chapter?: Chapter;
  search?: { value: string; onChange: (value: string) => void };
  back?: () => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const chapters = useChapters();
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
