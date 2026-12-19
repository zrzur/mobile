/**
 * Steam on a profile (web SteamTile.tsx, ProfileGames.tsx latest
 * achievements, modals/SteamGames.tsx): pictures only through Zrzur's media
 * proxy, so a viewer never contacts Steam; the latest achievements behind
 * Show more; and the games sheet that View opens, with equal cards for the
 * most played games and each achievement in a box of its own.
 */
import { useLingui } from "@lingui/react/macro";
import { Image } from "expo-image";
import { useState } from "react";
import { type LayoutChangeEvent, Pressable, View } from "react-native";

import { openLink } from "@/chat/overlays";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Sheet } from "@/ui/kit/Sheet";
import { AText } from "@/ui/kit/Text";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";

import type { ProfileGames, SteamAchievement } from "./data";
import { useInk } from "./parts";
import {
  ACHIEVEMENTS_SHOWN,
  formatDay,
  steamImage,
  steamStoreUrl,
} from "./steam";

/**
 * A Steam picture (or another service's, already through the proxy as
 * `src`), or the name's first letter in its place when there is none or it
 * fails. `wide` takes a game header's shape (460 × 215); without a header
 * the game's small `icon` stands large on a blurred copy of itself before
 * the letter (web SteamTile IconStage).
 */
export function SteamTile({
  url,
  src: given,
  icon,
  name,
  size = 32,
  round,
  wide,
  ground,
  ink,
}: {
  url?: string;
  src?: string;
  icon?: string;
  name: string;
  size?: number;
  round?: boolean;
  wide?: boolean;
  ground?: string;
  ink?: string;
}) {
  const client = useClient();
  const profile = useInk();
  const [failed, setFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const proxy = (u: string) => client.proxyFile(u);
  const src = failed ? undefined : (given ?? steamImage(proxy, url));
  const stage =
    wide && !src && !iconFailed ? steamImage(proxy, icon) : undefined;
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? "?";
  const box = wide
    ? { width: "100%" as const, aspectRatio: 460 / 215 }
    : { width: size, height: size };
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        ...box,
        borderRadius: wide ? 0 : round ? radius.full : radius.xs,
        overflow: "hidden",
        backgroundColor: ground ?? profile.chip,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {src ? (
        <Image
          source={{ uri: src }}
          key={src}
          recyclingKey={src}
          cachePolicy="memory-disk"
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          accessibilityIgnoresInvertColors
          onError={() => setFailed(true)}
        />
      ) : stage ? (
        <>
          <Image
            source={{ uri: stage }}
            blurRadius={18}
            style={{
              position: "absolute",
              top: "-20%",
              bottom: "-20%",
              start: "-20%",
              end: "-20%",
              opacity: 0.55,
            }}
            contentFit="cover"
            accessibilityIgnoresInvertColors
          />
          <Image
            source={{ uri: stage }}
            style={{ width: 64, height: 64, borderRadius: radius.xs }}
            contentFit="cover"
            accessibilityIgnoresInvertColors
            onError={() => setIconFailed(true)}
          />
        </>
      ) : (
        <AText
          variant={wide ? "titleTight" : size >= 32 ? "bodyTight" : "micro"}
          weight="semibold"
          color={ink ?? profile.ink}
        >
          {letter}
        </AText>
      )}
    </View>
  );
}

/** The latest achievements as a strip of small tiles, under a line of their own */
export function AchievementStrip({
  achievements,
}: {
  achievements: SteamAchievement[];
}) {
  const { t } = useLingui();
  const ink = useInk();
  const [width, setWidth] = useState(0);
  const shown = achievements.slice(0, ACHIEVEMENTS_SHOWN);
  // tiles of about 40 px, as many as the width holds (web auto-fill minmax(36px, 1fr))
  const columns = Math.max(1, Math.floor((width + 4) / 40));
  const cell = width ? (width - 4 * (columns - 1)) / columns : 0;
  return (
    <View
      testID="profile-achievements"
      style={{
        gap: 8,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: ink.line,
      }}
    >
      <AText variant="caption" weight="semibold" color={ink.ink2}>
        {t`Latest achievements`}
      </AText>
      <View
        onLayout={(e: LayoutChangeEvent) =>
          setWidth(Math.floor(e.nativeEvent.layout.width))
        }
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}
      >
        {cell
          ? shown.map((a, i) => (
              <View
                key={`${a.appid}-${a.name}-${i}`}
                accessible
                accessibilityLabel={`${a.name} · ${a.game}`}
              >
                <SteamTile url={a.icon_url} name={a.name} size={cell} />
              </View>
            ))
          : null}
      </View>
    </View>
  );
}

const RANKS = ["#E9C46A", "#D6DBE4", "#D99A6C"];
const RANK_INK = "#1A1206";
// Steam's own colours, the same in both themes (brand art, not app chrome)
const STEAM_BLUE = "#1B2838";
const STEAM_INK = "#C7D5E0";
const STEAM_RING = "rgba(102,192,244,0.45)";
const ALL = "all";

/**
 * Everything copied from a linked Steam account (web SteamGamesModal): the
 * person, their most played games as cards of equal height, their latest
 * achievements each in its own box, filtered by game, and Valve's credit.
 * Every link to Steam goes through the link warning.
 */
export function SteamGamesSheet({
  games,
  visible,
  onClose,
}: {
  games: ProfileGames;
  visible: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const [game, setGame] = useState(ALL);
  const [width, setWidth] = useState(0);
  const number = (n: number) => new Intl.NumberFormat(i18n.locale).format(n);
  const all = games.achievements ?? [];
  const achievements =
    game === ALL ? all : all.filter((a) => String(a.appid) === game);
  const withAchievements = games.games.filter((g) =>
    all.some((a) => a.appid === g.appid),
  );
  const profile = /^https:\/\/steamcommunity\.com\//i.test(games.profile_url)
    ? games.profile_url
    : undefined;
  // cards of at least 192 px, as many as fit (web auto-fill minmax(192px, 1fr))
  const columns = Math.max(1, Math.floor((width + 12) / (192 + 12)));
  const card = width ? (width - 12 * (columns - 1)) / columns : 0;
  const rows: (typeof games.games)[] = [];
  for (let i = 0; i < games.games.length; i += columns)
    rows.push(games.games.slice(i, i + columns));
  const facts = [
    t`${number(games.game_count ?? 0)} games`,
    t`${number(games.total_hours ?? 0)} hours played`,
    all.length ? t`${number(all.length)} recent achievements` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const heading = (text: string) => (
    <AText
      variant="body"
      weight="semibold"
      color={palette.fg}
      accessibilityRole="header"
    >
      {text}
    </AText>
  );
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      testID="steam-games"
      detents={[0.9]}
    >
      <AText
        variant="subheading"
        weight="bold"
        color={palette.fg}
        accessibilityRole="header"
      >
        {t`Games from Steam`}
      </AText>
      <View
        onLayout={(e: LayoutChangeEvent) =>
          setWidth(Math.floor(e.nativeEvent.layout.width))
        }
        style={{ gap: 24 }}
      >
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 12,
          }}
        >
          {/* the account's letter on Steam's own deep blue (web SteamGames Avatar) */}
          <View
            style={{
              borderRadius: radius.full,
              borderWidth: 2,
              borderColor: STEAM_RING,
            }}
          >
            <SteamTile
              name={games.display_name}
              size={48}
              round
              ground={STEAM_BLUE}
              ink={STEAM_INK}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <AText
              autoDir
              variant="subheading"
              weight="semibold"
              color={palette.fg}
              numberOfLines={1}
            >
              {games.display_name}
            </AText>
            <AText variant="smallLoose" color={palette.fg2}>
              {facts}
            </AText>
          </View>
          {profile ? (
            <Button
              variant="outline"
              size="sm"
              label={t`View on Steam`}
              onPress={() => openLink(profile)}
            />
          ) : null}
        </View>

        {games.games.length ? (
          <View style={{ gap: 12 }}>
            {heading(t`Most played`)}
            {card
              ? rows.map((row, r) => (
                  // every card in a row as tall as the tallest
                  <View
                    key={r}
                    style={{
                      flexDirection: "row",
                      gap: 12,
                      alignItems: "stretch",
                    }}
                  >
                    {row.map((item, c) => {
                      const index = r * columns + c;
                      const store = steamStoreUrl(item.store_url);
                      const share = item.achievements_total
                        ? Math.min(
                            100,
                            Math.round(
                              ((item.achievements_unlocked ?? 0) /
                                item.achievements_total) *
                                100,
                            ),
                          )
                        : 0;
                      return (
                        <Pressable
                          key={item.appid}
                          testID="steam-game"
                          accessibilityRole={store ? "link" : undefined}
                          accessibilityLabel={item.name}
                          accessibilityHint={
                            store ? t`Open in the Steam store` : undefined
                          }
                          disabled={!store}
                          onPress={() => store && openLink(store)}
                          style={({ pressed }) => ({
                            width: card,
                            overflow: "hidden",
                            borderRadius: radius.md,
                            borderWidth: 1,
                            borderColor: pressed
                              ? palette.borderStrong
                              : palette.divider,
                            backgroundColor: pressed
                              ? palette.navSelected
                              : palette.field,
                          })}
                        >
                          <View>
                            <SteamTile
                              url={item.header_url}
                              icon={item.icon_url}
                              name={item.name}
                              wide
                              ground={palette.tonal}
                              ink={palette.fg2}
                            />
                            {index < 3 ? (
                              <View
                                accessibilityElementsHidden
                                style={{
                                  position: "absolute",
                                  top: 8,
                                  start: 8,
                                  minWidth: 24,
                                  height: 24,
                                  paddingHorizontal: 6,
                                  borderRadius: radius.full,
                                  alignItems: "center",
                                  justifyContent: "center",
                                  backgroundColor: RANKS[index],
                                }}
                              >
                                <AText
                                  variant="caption"
                                  weight="bold"
                                  color={RANK_INK}
                                  style={{ fontVariant: ["tabular-nums"] }}
                                >
                                  {String(index + 1)}
                                </AText>
                              </View>
                            ) : null}
                          </View>
                          <View style={{ flex: 1, padding: 12, gap: 4 }}>
                            <AText
                              autoDir
                              variant="bodyTight"
                              weight="semibold"
                              color={palette.fg}
                              numberOfLines={1}
                            >
                              {item.name}
                            </AText>
                            {item.achievements_total ? (
                              <View
                                style={{
                                  height: 4,
                                  marginVertical: 4,
                                  borderRadius: radius.full,
                                  backgroundColor: palette.divider,
                                  overflow: "hidden",
                                }}
                              >
                                <View
                                  style={{
                                    width: `${share}%`,
                                    height: "100%",
                                    borderRadius: radius.full,
                                    backgroundColor: palette.online,
                                  }}
                                />
                              </View>
                            ) : null}
                            {/* the hours sit on the card's last line, whatever is above them */}
                            <View
                              style={{
                                marginTop: "auto",
                                flexDirection: "row",
                                justifyContent: "space-between",
                                gap: 8,
                              }}
                            >
                              <AText
                                variant="caption"
                                color={palette.fg2}
                                style={{
                                  flexShrink: 1,
                                  fontVariant: ["tabular-nums"],
                                }}
                              >
                                {item.achievements_total
                                  ? t`${number(item.achievements_unlocked ?? 0)} of ${number(item.achievements_total)} achievements`
                                  : ""}
                              </AText>
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 4,
                                  flexShrink: 0,
                                }}
                              >
                                <Icon
                                  name="clock"
                                  size="xs"
                                  color={palette.fg2}
                                />
                                <AText
                                  variant="caption"
                                  color={palette.fg2}
                                  style={{ fontVariant: ["tabular-nums"] }}
                                >
                                  {t`${number(item.hours)} h`}
                                </AText>
                              </View>
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ))
              : null}
          </View>
        ) : null}

        {all.length ? (
          <View style={{ gap: 12 }}>
            {heading(t`Latest achievements`)}
            {withAchievements.length > 1 ? (
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={t`Game`}
                style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
              >
                {[
                  { id: ALL, name: t`All games` },
                  ...withAchievements.map((g) => ({
                    id: String(g.appid),
                    name: g.name,
                  })),
                ].map((choice) => {
                  const on = game === choice.id;
                  return (
                    <Pressable
                      key={choice.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => setGame(choice.id)}
                      style={{
                        minHeight: 44,
                        maxWidth: "100%",
                        paddingHorizontal: 12,
                        justifyContent: "center",
                        borderRadius: radius.row,
                        borderWidth: 1,
                        borderColor: on ? "transparent" : palette.borderSubtle,
                        backgroundColor: on ? palette.fg : "transparent",
                      }}
                    >
                      <AText
                        variant="caption"
                        weight="medium"
                        color={on ? palette.frame : palette.fg}
                        numberOfLines={1}
                      >
                        {choice.name}
                      </AText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {/* each achievement is its own box (web 832116c7) */}
            <View style={{ gap: 8 }}>
              {achievements.map((a, i) => (
                <View
                  key={`${a.appid}-${a.name}-${i}`}
                  testID="steam-achievement"
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    padding: 12,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: palette.divider,
                    backgroundColor: palette.field,
                  }}
                >
                  <SteamTile
                    url={a.icon_url}
                    name={a.name}
                    size={40}
                    ground={palette.tonal}
                    ink={palette.fg2}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AText
                      autoDir
                      variant="bodyTight"
                      weight="semibold"
                      color={palette.fg}
                      numberOfLines={1}
                    >
                      {a.name}
                    </AText>
                    {a.description ? (
                      <AText
                        autoDir
                        variant="smallLoose"
                        color={palette.fg2}
                        numberOfLines={1}
                      >
                        {a.description}
                      </AText>
                    ) : null}
                    <AText
                      variant="caption"
                      color={palette.fg2}
                      numberOfLines={1}
                    >
                      {`${a.game} · ${formatDay(a.unlocked_on, i18n.locale)}`}
                    </AText>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <AText
          variant="caption"
          color={palette.fg2}
          style={{
            paddingTop: 16,
            borderTopWidth: 1,
            borderTopColor: palette.divider,
          }}
        >
          {t`From Steam. Steam is a trademark of Valve Corporation; Zrzur is not affiliated with Valve. Game pictures, achievement names and icons belong to their owners.`}
        </AText>
      </View>
    </Sheet>
  );
}
