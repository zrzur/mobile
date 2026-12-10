import { Image } from "expo-image";
import { memo } from "react";
import { View } from "react-native";
import { type JsxAST, SvgAst, parse } from "react-native-svg";

import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";

import type { Palette } from "@/theme/palette";

import { defaultAvatarXml } from "./defaultAvatar";
import { initialsText } from "./initials";
import { AText } from "./kit/Text";

/**
 * The pack's faces, parsed once each: lists show the same few faces over and
 * over, and SvgXml parsed the XML again for every row that mounted.
 */
const packAsts = new Map<string, JsxAST | null>();
function packAst(xml: string): JsxAST | null {
  let ast = packAsts.get(xml);
  if (ast === undefined) {
    try {
      ast = parse(xml);
    } catch {
      ast = null;
    }
    packAsts.set(xml, ast);
  }
  return ast;
}

type Presence = "Online" | "Idle" | "Focus" | "Busy" | "Invisible" | undefined;

/** Presence dot colours from the theme (light themes use darker dots that keep 3:1) */
export function presenceColour(
  palette: Palette,
  presence: string | undefined,
): string {
  switch (presence) {
    case "Online":
      return palette.online;
    case "Idle":
      return palette.idle;
    case "Focus":
      return palette.focusPresence;
    case "Busy":
      return palette.busy;
    default:
      return palette.offline;
  }
}

/**
 * The status dot's size on an avatar (web Avatar statusDot with
 * holepunch="bottom-right"): about a quarter of a small avatar, ~20 % of a
 * large one, never more than the 10-in-32 dot; the cut round it 2–4 px.
 */
export function presenceDotSize(avatar: number) {
  const scaled = avatar <= 32 ? avatar * 0.27 : 8.6 + (avatar - 32) * 0.16;
  const diameter = Math.min((avatar * 10) / 32, scaled);
  const gap = Math.min(4, Math.max(2, avatar * 0.05));
  return { diameter, gap };
}

/**
 * The presence mark (web UserStatus.Graphic and its Masks): online a full
 * disc, idle a crescent, busy a disc with a bar through it, focus a ring
 * round a centre dot, offline and invisible a hollow ring. The holes are
 * the surface's colour, as the web's mask lets the surface through. It sits
 * in the avatar's bottom end corner, touching its edges, on a disc of the
 * surface `gap` wider (the web's cut-out).
 */
export const PresenceDot = memo(function PresenceDot({
  presence,
  avatar,
  ring,
}: {
  presence: string;
  avatar: number;
  ring: string;
}) {
  const { diameter: d, gap } = presenceDotSize(avatar);
  const outer = d + gap * 2;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        end: -gap,
        bottom: -gap,
        width: outer,
        height: outer,
        borderRadius: outer / 2,
        backgroundColor: ring,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <PresenceMark presence={presence} size={d} ring={ring} />
    </View>
  );
});

/**
 * The presence shape alone, `size` across (web UserStatus at a size: the
 * status rows of the You sheet); `ring` is the surface its holes show.
 */
export function PresenceMark({
  presence,
  size: d,
  ring,
}: {
  presence: string;
  size: number;
  ring: string;
}) {
  const { palette } = useTheme();
  const colour = presenceColour(palette, presence);
  const hole = (size: number, offset = 0) => ({
    position: "absolute" as const,
    width: size,
    height: size,
    borderRadius: size / 2,
    top: (d - size) / 2 + offset,
    start: (d - size) / 2 + offset,
  });
  switch (presence) {
    case "Online":
      return (
        <View
          style={{
            width: d,
            height: d,
            borderRadius: d / 2,
            backgroundColor: colour,
          }}
        />
      );
    case "Idle":
      // web: the disc less a 4-in-10 circle 2 up and 2 back (a moon)
      return (
        <View
          style={{
            width: d,
            height: d,
            borderRadius: d / 2,
            backgroundColor: colour,
            overflow: "hidden",
          }}
        >
          <View style={[hole(d * 0.8, -d * 0.2), { backgroundColor: ring }]} />
        </View>
      );
    case "Busy":
      // web: a 6-by-2 bar across the middle
      return (
        <View
          style={{
            width: d,
            height: d,
            borderRadius: d / 2,
            backgroundColor: colour,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{ width: d * 0.6, height: d * 0.2, backgroundColor: ring }}
          />
        </View>
      );
    case "Focus":
      // web: a 1-in-10 ring round a 4-in-10 dot
      return (
        <View
          style={{
            width: d,
            height: d,
            borderRadius: d / 2,
            backgroundColor: colour,
          }}
        >
          <View style={[hole(d * 0.8), { backgroundColor: ring }]} />
          <View style={[hole(d * 0.4), { backgroundColor: colour }]} />
        </View>
      );
    default:
      // offline and invisible: a 2-in-10 ring, hollow
      return (
        <View
          style={{
            width: d,
            height: d,
            borderRadius: d / 2,
            borderWidth: d * 0.2,
            borderColor: colour,
          }}
        />
      );
  }
}

/**
 * Round picture from the CDN, cached on disk by expo-image (no repeated
 * downloads, decoded at the shown size to keep memory low). Falls back to
 * the initials (two letters, as on the web) on a quiet surface.
 */
export const Avatar = memo(function Avatar({
  url,
  name,
  size,
  presence,
  square,
  ring,
}: {
  url?: string;
  name?: string;
  size: number;
  presence?: Presence;
  /** servers use a rounded square, like the web */
  square?: boolean;
  /** the surface round the status dot (the web cuts a hole there): the frame unless the row has its own fill */
  ring?: string;
}) {
  const { palette } = useTheme();
  const radius = square ? Math.round(size * 0.3) : size / 2;
  const letters = url ? "" : initialsText(name ?? "");
  // no picture of their own: the face from Zrzur's avatar pack (web withDefaultAvatar)
  const pack = defaultAvatarXml(url);
  return (
    <View style={{ width: size, height: size }}>
      {pack ? (
        <View
          testID="avatar-pack"
          style={{
            width: size,
            height: size,
            borderRadius: radius,
            overflow: "hidden",
          }}
          accessibilityIgnoresInvertColors
        >
          <SvgAst
            ast={packAst(pack)}
            override={{ width: size, height: size }}
          />
        </View>
      ) : url ? (
        <Image
          // a fresh view for each picture: FlashList hands a row's views to
          // another message, and on Android a reused view kept drawing the
          // previous person's picture (two avatars seen swapped, 2026-12-10)
          key={url}
          source={{ uri: url }}
          style={{
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: palette.field,
          }}
          cachePolicy="memory-disk"
          recyclingKey={url}
          transition={120}
          contentFit="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: palette.tonal,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AText
            size={Math.max(
              10,
              Math.round(size * (letters.length > 1 ? 0.34 : 0.4)),
            )}
            line={Math.round(size * 0.5)}
            weight="semibold"
            color={palette.fg}
            maxFontSizeMultiplier={1}
            numberOfLines={1}
          >
            {letters || "?"}
          </AText>
        </View>
      )}
      {presence ? (
        <PresenceDot
          presence={presence}
          avatar={size}
          ring={ring ?? palette.frame}
        />
      ) : null}
    </View>
  );
});

/** A user's avatar that follows their picture and presence live */
export function UserAvatar({
  user,
  size,
  showPresence,
}: {
  user:
    | {
        avatarURL?: string;
        displayName?: string;
        username?: string;
        presence?: string;
      }
    | undefined;
  size: number;
  showPresence?: boolean;
}) {
  const fields = useFields(user, (u) => ({
    url: u.avatarURL,
    name: u.displayName ?? u.username,
    presence: u.presence,
  }));
  return (
    <Avatar
      url={fields?.url}
      name={fields?.name}
      size={size}
      presence={showPresence ? (fields?.presence as Presence) : undefined}
    />
  );
}
