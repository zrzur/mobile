/**
 * "Their creations" and "Wearing" on a creator's profile (web ProfileTiles.tsx,
 * WornPreviews.tsx, CommunityCreations.tsx, ProfileWearing.tsx): one row of
 * three equal tiles, then Show more. Each design is drawn as it really looks
 * on the person: a frame round a small copy of their card, a decoration on
 * their avatar, a plate behind their name, an effect over their card's
 * surface, the name in its own font and colours. Each tile opens its design.
 */
import { useLingui } from "@lingui/react/macro";
import type { User } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { router } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import {
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import { profileNameInk } from "@/chat/nameInk";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, type TypeToken } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";
import {
  type CommunityItem,
  apiBase,
  communityApi,
  withoutNull,
} from "@/ui/designs/api";
import { useStyleLabels } from "@/ui/designs/labels";
import {
  NAMEPLATE_RATIO,
  type UserStyle,
  communityFileUrl,
  communityStillUrl,
  decorationUrl,
  effectStillUrl,
  isCommunityRef,
  nameplateUrl,
  userStyleOf,
} from "@/ui/designs/style";
import { useCdn } from "@/ui/invite/media";
import { isRTL } from "@/ui/kit/direction";
import { nameFontStyle } from "@/ui/settings/user/profile-look";

import { frameRoom } from "./frame";
import {
  TILES_PER_ROW,
  tileLayout,
  tilesLeftOut,
  wearsNameStyle,
} from "./tiles";
import {
  Framed,
  ProfileEffect,
  useDesignMotion,
  useEffectUrl,
} from "./ProfileFrame";
import { ProfileAvatar, Section, useInk } from "./parts";
import { along } from "./theme";

const GAP = 8;

/** Who wears the designs: the profile's own person */
export type Wearer = { name: string; avatar?: string };

export type ProfileTile = {
  key: string;
  name: string;
  note: string;
  /** drawn in a square `size` px wide */
  picture: (size: number) => ReactNode;
  /** a nameplate: a row of its own at the full width once all are shown */
  wide?: (width: number) => ReactNode;
  onPress: () => void;
};

function Tiles({
  tiles,
  all,
  width,
}: {
  tiles: ProfileTile[];
  all: boolean;
  width: number;
}) {
  const ink = useInk();
  const { wide, square } = tileLayout(tiles, all);
  const cell = Math.max(
    0,
    Math.floor((width - GAP * (TILES_PER_ROW - 1)) / TILES_PER_ROW),
  );
  // narrow tiles keep their text room: 8 px at the sides, not 12
  const pad = cell < 110 ? 8 : 12;
  const box = (tile: ProfileTile, isWide: boolean, size: number) => (
    <Pressable
      key={tile.key}
      testID="profile-tile"
      accessibilityRole="button"
      accessibilityLabel={`${tile.name}, ${tile.note}`}
      onPress={tile.onPress}
      style={({ pressed }) => ({
        width: size,
        padding: isWide ? 12 : pad,
        gap: 8,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: ink.line,
        backgroundColor: pressed ? ink.chipPressed : ink.chip,
        alignItems: "center",
      })}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {isWide && tile.wide
          ? tile.wide(size - 26)
          : tile.picture(size - 2 * pad - 2)}
      </View>
      <View
        style={{
          width: "100%",
          gap: 4,
          flexDirection: isWide ? "row" : "column",
          alignItems: isWide ? "baseline" : "center",
          justifyContent: "space-between",
        }}
      >
        <AText
          autoDir
          variant="caption"
          weight="semibold"
          color={ink.ink}
          numberOfLines={1}
          style={{ flexShrink: 1, textAlign: isWide ? undefined : "center" }}
        >
          {tile.name}
        </AText>
        <AText
          variant="caption"
          color={ink.ink2}
          numberOfLines={1}
          style={{ flexShrink: 0, textAlign: isWide ? undefined : "center" }}
        >
          {tile.note}
        </AText>
      </View>
    </Pressable>
  );
  return (
    <View style={{ gap: GAP }}>
      {wide.map((tile) => box(tile, true, width))}
      {square.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP }}>
          {square.map((tile) => box(tile, false, cell))}
        </View>
      ) : null}
    </View>
  );
}

/** Show more on the title line, then Show less; See all when it leads to a page */
function More({
  count,
  open,
  leaves,
  onPress,
}: {
  count: number;
  open: boolean;
  leaves?: boolean;
  onPress: () => void;
}) {
  const { t } = useLingui();
  const ink = useInk();
  const { palette } = useTheme();
  if (!tilesLeftOut(count)) return null;
  return (
    <Pressable
      testID="profile-tiles-more"
      accessibilityRole="button"
      accessibilityState={leaves ? undefined : { expanded: open }}
      onPress={onPress}
      style={{ minHeight: 44, justifyContent: "center", marginVertical: -14 }}
    >
      <AText
        variant="caption"
        weight="semibold"
        color={ink.themed ? ink.ink : palette.accentText}
      >
        {leaves ? t`See all` : open ? t`Show less` : t`Show more`}
      </AText>
    </Pressable>
  );
}

/** A titled row of tiles, measured so three share its width */
function TileSection({
  title,
  tiles,
  first,
  leaves,
  onMore,
}: {
  title: string;
  tiles: ProfileTile[];
  first: boolean;
  leaves?: boolean;
  onMore?: () => void;
}) {
  const [all, setAll] = useState(false);
  const [width, setWidth] = useState(0);
  if (!tiles.length) return null;
  return (
    <Section
      first={first}
      title={title}
      action={
        <More
          count={tiles.length}
          open={all}
          leaves={leaves}
          onPress={() => (leaves && onMore ? onMore() : setAll((v) => !v))}
        />
      }
    >
      <View
        onLayout={(e: LayoutChangeEvent) =>
          setWidth(Math.floor(e.nativeEvent.layout.width))
        }
      >
        {width ? (
          <Tiles tiles={tiles} all={all} width={width} />
        ) : (
          <View style={{ height: 120 }} />
        )}
      </View>
    </Section>
  );
}

// ---------- the worn previews ----------

/** The square every square design is drawn in */
function Stage({
  size,
  window,
  children,
}: {
  size: number;
  window?: boolean;
  children: ReactNode;
}) {
  const ink = useInk();
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        },
        window
          ? {
              overflow: "hidden",
              borderRadius: radius.row,
              backgroundColor: ink.surface,
            }
          : null,
      ]}
    >
      {children}
    </View>
  );
}

/** The decoration on their own avatar, as big as the tile allows */
function WornDecoration({
  look,
  wearer,
  size,
}: {
  look: UserStyle;
  wearer: Wearer;
  size: number;
}) {
  const cdn = useCdn();
  const motion = useDesignMotion();
  const avatar = Math.max(24, Math.min(64, Math.floor(size / 1.5 / 4) * 4));
  return (
    <Stage size={size}>
      <ProfileAvatar
        url={wearer.avatar}
        name={wearer.name}
        size={avatar}
        decorationUri={decorationUrl(look, cdn, motion)}
      />
    </Stage>
  );
}

/** The plate as the member list draws it: their avatar and name on its art */
function WornPlate({
  look,
  wearer,
  width,
}: {
  look: UserStyle;
  wearer: Wearer;
  width: number;
}) {
  const cdn = useCdn();
  const motion = useDesignMotion();
  const { palette } = useTheme();
  const plate = nameplateUrl(look, cdn, motion);
  const own = look.name_colour?.[0];
  const ink = profileNameInk(look, { ink: "#FFFFFF", dark: true });
  return (
    <View
      style={{
        width,
        aspectRatio: NAMEPLATE_RATIO,
        borderRadius: radius.md,
        overflow: "hidden",
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      {plate ? (
        <Image
          source={{ uri: plate }}
          contentFit="fill"
          cachePolicy="memory-disk"
          key={plate}
          recyclingKey={plate}
          accessibilityIgnoresInvertColors
          style={[
            StyleSheet.absoluteFill,
            isRTL() ? { transform: [{ scaleX: -1 }] } : null,
          ]}
        />
      ) : null}
      <ProfileAvatar
        url={wearer.avatar}
        name={wearer.name}
        size={40}
        decorationUri={decorationUrl(look, cdn, motion)}
      />
      <AText
        autoDir
        variant="bodyTight"
        weight="semibold"
        numberOfLines={1}
        // the member list's ink, unless they chose a colour of their own
        color={own ? ink.color : palette.onOverlay}
        style={[
          { flexShrink: 1 },
          nameFontStyle(look.name_font),
          ink.effect ?? (own ? null : PLATE_HALO),
        ]}
      >
        {wearer.name}
      </AText>
    </View>
  );
}

const PLATE_HALO = {
  textShadowColor: "rgba(0,0,0,0.7)",
  textShadowRadius: 4,
  textShadowOffset: { width: 0, height: 1 },
} as const;

/** A nameplate in a square tile: the whole plate at its own shape, never cropped */
function WornPlateTile({ look, size }: { look: UserStyle; size: number }) {
  const cdn = useCdn();
  const motion = useDesignMotion();
  const url = isCommunityRef(look.nameplate)
    ? motion
      ? communityFileUrl(cdn, look.nameplate_file)
      : communityStillUrl(cdn, look.nameplate_file)
    : nameplateUrl(look, cdn);
  return (
    <Stage size={size}>
      {url ? (
        <Image
          source={{ uri: url }}
          contentFit="contain"
          cachePolicy="memory-disk"
          key={url}
          recyclingKey={url}
          accessibilityIgnoresInvertColors
          style={{
            width: size,
            aspectRatio: NAMEPLATE_RATIO,
            borderRadius: radius.row,
            transform: isRTL() ? [{ scaleX: -1 }] : undefined,
          }}
        />
      ) : null}
    </Stage>
  );
}

/** The effect over a window onto their card: one play as the tile shows, then its still */
function WornEffect({ look, size }: { look: UserStyle; size: number }) {
  const cdn = useCdn();
  const url = useEffectUrl(look.effect, look.effect_file);
  const still = effectStillUrl(cdn, look.effect_file);
  return (
    <Stage size={size} window>
      <ProfileEffect
        url={url}
        rounded
        idle={
          still ? (
            <Image
              source={{ uri: still }}
              contentFit="cover"
              cachePolicy="memory-disk"
              accessibilityIgnoresInvertColors
              style={StyleSheet.absoluteFill}
            />
          ) : null
        }
      />
    </Stage>
  );
}

/** The width of the small card a frame goes round */
const MINI_CARD = 180;

/** The frame round a small copy of their card, shrunk to fit the tile */
function WornFrame({
  look,
  wearer,
  banner,
  size,
}: {
  look: UserStyle;
  wearer: Wearer;
  banner?: string;
  size: number;
}) {
  const ink = useInk();
  const { palette } = useTheme();
  const cdn = useCdn();
  const motion = useDesignMotion();
  const [tall, setTall] = useState(0);
  const room = frameRoom(look.profile_frame, MINI_CARD);
  const natural = MINI_CARD + 2 * room.x;
  const naturalTall = tall + room.top + room.bottom;
  const scale = tall ? Math.min(size / natural, size / naturalTall) : 0;
  const top = look.theme?.[0];
  const name = profileNameInk(look, {
    themed:
      ink.themed && ink.top && ink.bottom
        ? along(ink.top, ink.bottom)
        : undefined,
    ink: ink.ink,
    dark: ink.themed || palette.dark,
  });
  return (
    <Stage size={size}>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: (size - natural) / 2,
          top: (size - (naturalTall || natural)) / 2,
          width: natural,
          paddingTop: room.top,
          paddingBottom: room.bottom,
          paddingHorizontal: room.x,
          transform: [{ scale }],
          opacity: scale ? 1 : 0,
        }}
      >
        <Framed frame={look.profile_frame} file={look.profile_frame_file}>
          <View
            onLayout={(e) => setTall(e.nativeEvent.layout.height)}
            style={{
              width: MINI_CARD,
              overflow: "hidden",
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: ink.line,
              backgroundColor: ink.chip,
            }}
          >
            <View
              style={{ height: 64, backgroundColor: top ?? ink.chipPressed }}
            >
              {banner ? (
                <Image
                  source={{ uri: banner }}
                  contentFit="cover"
                  style={StyleSheet.absoluteFill}
                  accessibilityIgnoresInvertColors
                />
              ) : null}
            </View>
            <View style={{ paddingHorizontal: 12, paddingBottom: 16, gap: 8 }}>
              <View
                style={{
                  marginTop: -28,
                  width: 56,
                  height: 56,
                  borderRadius: radius.full,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: ink.surface,
                }}
              >
                <ProfileAvatar
                  url={wearer.avatar}
                  name={wearer.name}
                  size={48}
                  decorationUri={decorationUrl(look, cdn, motion)}
                />
              </View>
              <AText
                autoDir
                variant="bodyTight"
                weight="bold"
                color={name.color}
                numberOfLines={1}
                style={[nameFontStyle(look.name_font), name.effect]}
              >
                {wearer.name}
              </AText>
              {/* the lines of the profile, as bars: words this small could not be read */}
              <View
                style={{
                  height: 8,
                  borderRadius: radius.xs,
                  backgroundColor: ink.line,
                }}
              />
              <View
                style={{
                  height: 8,
                  width: "60%",
                  borderRadius: radius.xs,
                  backgroundColor: ink.line,
                }}
              />
            </View>
          </View>
        </Framed>
      </View>
    </Stage>
  );
}

/** The name in its own font, colours and effect, as the profile draws it */
function WornName({
  look,
  wearer,
  size,
}: {
  look: UserStyle;
  wearer: Wearer;
  size: number;
}) {
  const ink = useInk();
  const { palette } = useTheme();
  const name = profileNameInk(look, {
    themed:
      ink.themed && ink.top && ink.bottom
        ? along(ink.top, ink.bottom)
        : undefined,
    ink: ink.ink,
    dark: ink.themed || palette.dark,
  });
  // as big as the stage allows, never past 22 px (web clamp(12px, 18cqi, 22px))
  const px = Math.max(12, Math.min(22, size * 0.18));
  const variant: TypeToken =
    px >= 22
      ? "titleTight"
      : px >= 20
        ? "headingTight"
        : px >= 18
          ? "subheadingTight"
          : px >= 16
            ? "bodyLargeTight"
            : px >= 14
              ? "labelTight"
              : "caption";
  return (
    <Stage size={size}>
      <AText
        autoDir
        variant={variant}
        weight="bold"
        color={name.color}
        numberOfLines={2}
        style={[
          { textAlign: "center", paddingHorizontal: 4 },
          nameFontStyle(look.name_font),
          name.effect,
        ]}
      >
        {wearer.name}
      </AText>
    </Stage>
  );
}

// ---------- data ----------

/** Answers kept for the app session: opening the same profile again asks for nothing */
const creationLists = new Map<string, Promise<CommunityItem[]>>();
const designNames = new Map<string, Promise<string | undefined>>();

function useOnce<T>(
  cache: Map<string, Promise<T>>,
  key: string | undefined,
  load: () => Promise<T>,
): T | undefined {
  const [state, setState] = useState<{ key: string; value: T }>();
  useEffect(() => {
    if (!key) return;
    let live = true;
    let request = cache.get(key);
    if (!request) {
      request = load();
      cache.set(key, request);
    }
    void request.then((value) => live && setState({ key, value }));
    return () => {
      live = false;
    };
    // load is the same request for the same key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cache, key]);
  return state && state.key === key ? state.value : undefined;
}

/** A creator's published designs (web communityApi.creations) */
function useCreations(userId: string) {
  const client = useClient();
  return useOnce(creationLists, userId, async () => {
    try {
      const { url, headers } = apiBase(client);
      const response = await fetch(
        `${url}/community/creators/${encodeURIComponent(userId)}/designs`,
        { headers },
      );
      if (!response.ok) return [];
      return withoutNull((await response.json()) as CommunityItem[]);
    } catch {
      return [];
    }
  });
}

/** A community design's own name (web useDesignName) */
function useDesignName(ref: string | undefined) {
  const client = useClient();
  return useOnce(designNames, isCommunityRef(ref) ? ref : undefined, () =>
    communityApi
      .details(client, ref!.slice(2))
      .then((details) => details.item.name)
      .catch(() => undefined),
  );
}

function go(path: string, onLeave: () => void) {
  onLeave();
  router.push(path as never);
}

// ---------- the sections ----------

/** "Their creations": each design's real picture, its name and Free */
export function CommunityCreations({
  user,
  banner,
  first,
  onLeave,
}: {
  user: User;
  banner?: string;
  first: boolean;
  onLeave: () => void;
}) {
  const { t } = useLingui();
  const items = useCreations(user.id) ?? [];
  const wearer = useFields(user, (u) => ({
    name: u.displayName ?? u.username,
    avatar: u.animatedAvatarURL,
  })) ?? { name: "" };
  const tiles: ProfileTile[] = items.map((item) => {
    const ref = `c:${item._id}`;
    const file = item.file._id;
    const picture =
      item.kind === "Decoration"
        ? (size: number) => (
            <WornDecoration
              look={{ decoration: ref, decoration_file: file }}
              wearer={wearer}
              size={size}
            />
          )
        : item.kind === "Frame"
          ? (size: number) => (
              <WornFrame
                look={{ profile_frame: ref, profile_frame_file: file }}
                wearer={wearer}
                banner={banner}
                size={size}
              />
            )
          : item.kind === "Effect"
            ? (size: number) => (
                <WornEffect
                  look={{ effect: ref, effect_file: file }}
                  size={size}
                />
              )
            : (size: number) => (
                <WornPlateTile
                  look={{ nameplate: ref, nameplate_file: file }}
                  size={size}
                />
              );
    return {
      key: item._id,
      name: item.name,
      note: t`Free`,
      picture,
      wide:
        item.kind === "Nameplate"
          ? (width: number) => (
              <WornPlate
                look={{ nameplate: ref, nameplate_file: file }}
                wearer={wearer}
                width={width}
              />
            )
          : undefined,
      onPress: () => go(`/designs/${item._id}`, onLeave),
    };
  });
  // all of them here, on the profile: creators have no page of their own in Designs any more (web CommunityCreations)
  return <TileSection title={t`Their creations`} tiles={tiles} first={first} />;
}

/** The page of a worn design (every one is a creator's, `c:<id>`) */
const designPage = (ref: string, fallback: string) =>
  isCommunityRef(ref) ? `/designs/${ref.slice(2)}` : fallback;

/** "Wearing": what a creator has on, each drawn as it looks on them */
export function ProfileWearing({
  user,
  banner,
  first,
  onLeave,
}: {
  user: User;
  banner?: string;
  first: boolean;
  onLeave: () => void;
}) {
  const { t } = useLingui();
  const labels = useStyleLabels();
  const f = useFields(user, (u) => ({
    style: JSON.stringify(userStyleOf(u)),
    name: u.displayName ?? u.username,
    avatar: u.animatedAvatarURL,
  }));
  const style: UserStyle = f ? JSON.parse(f.style) : {};
  const wearer = { name: f?.name ?? "", avatar: f?.avatar };
  const decorationName = useDesignName(style.decoration);
  const nameplateName = useDesignName(style.nameplate);
  const effectName = useDesignName(style.effect);
  const frameName = useDesignName(style.profile_frame);
  const tiles: ProfileTile[] = [];
  const add = (tile: Omit<ProfileTile, "key" | "onPress"> & { path: string }) =>
    tiles.push({
      ...tile,
      key: tile.note,
      onPress: () => go(tile.path, onLeave),
    });
  if (style.nameplate)
    add({
      note: t`Nameplate`,
      name: nameplateName ?? labels.nameplate(style.nameplate),
      path: designPage(style.nameplate, "/designs/nameplates"),
      picture: (size) => <WornPlateTile look={style} size={size} />,
      wide: (width) => <WornPlate look={style} wearer={wearer} width={width} />,
    });
  if (style.decoration)
    add({
      note: t`Decoration`,
      name: decorationName ?? labels.decoration(style.decoration),
      path: designPage(style.decoration, "/designs/decorations"),
      picture: (size) => (
        <WornDecoration look={style} wearer={wearer} size={size} />
      ),
    });
  if (style.profile_frame)
    add({
      note: t`Profile frame`,
      name: frameName ?? labels.frame(style.profile_frame),
      path: designPage(style.profile_frame, "/designs/frames"),
      picture: (size) => (
        <WornFrame look={style} wearer={wearer} banner={banner} size={size} />
      ),
    });
  if (style.effect)
    add({
      note: t`Effect`,
      name: effectName ?? labels.effect(style.effect),
      path: designPage(style.effect, "/designs/effects"),
      picture: (size) => <WornEffect look={style} size={size} />,
    });
  if (wearsNameStyle(style)) {
    const font =
      style.name_font && style.name_font !== "default"
        ? style.name_font
        : undefined;
    add({
      note: t`Name style`,
      name: font
        ? labels.font(font)
        : style.name_colour?.length
          ? t`Colours`
          : labels.font("default"),
      path: font ? "/designs/name" : "/designs/colours",
      picture: (size) => <WornName look={style} wearer={wearer} size={size} />,
    });
  }
  return <TileSection title={t`Wearing`} tiles={tiles} first={first} />;
}
