import { useLingui } from "@lingui/react/macro";
import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";

import { profileNameInk } from "@/chat/nameInk";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";
import type { UserStyle } from "@/ui/designs/style";
import {
  Gradient,
  InkProvider,
  ProfileAvatar,
  ProfileBackdrop,
  useInk,
  useProfileInkFor,
} from "@/ui/profile/parts";
import { BioText } from "@/ui/profile/ProfileSections";
import { FrameArt, useFrameUrl } from "@/ui/profile/ProfileFrame";
import { frameRoom, framedCardWidth } from "@/ui/profile/frame";
import { along } from "@/ui/profile/theme";

import { nameFontStyle } from "./profile-look";
import { InkName } from "@/ui/designs/parts";

const AVATAR = 72;
const RING = AVATAR + 8;

export type PreviewLook = UserStyle & {
  theme?: string[];
  decoration?: string;
  name_font?: string;
  name_colour?: string[];
};

/**
 * Your profile as others see it on a phone, live while you edit (web
 * UserProfileEditor preview): the banner, the avatar with its decoration
 * across the banner's edge, your name in its font, colours and effect, the
 * handle and pronouns, About me. It is drawn with the real profile's parts:
 * a profile theme deepened as the full profile deepens it, the ink measured
 * against it, and the frame round the card.
 */
export function ProfilePreview({
  look,
  name,
  username,
  tag,
  pronouns,
  bio,
  avatarUrl,
  bannerUrl,
}: {
  look: PreviewLook;
  name: string;
  username: string;
  tag: string;
  pronouns: string;
  bio: string;
  avatarUrl?: string;
  bannerUrl?: string;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const ink = useProfileInkFor(look.theme);
  const frame = useFrameUrl(look.profile_frame, look.profile_frame_file);
  // the card's width follows from the room it stands in, never from itself:
  // the frame's room is a share of the card (web FramedCard), so measuring the
  // card would move it again
  const [outer, setOuter] = useState(0);
  const [height, setHeight] = useState(0);
  const width = frame ? framedCardWidth(outer, 0) : outer;
  const room = frameRoom(frame ? look.profile_frame : undefined, width);
  return (
    <View accessibilityLabel={t`Profile preview`} style={{ gap: 8 }}>
      <AText
        variant="caption"
        weight="semibold"
        color={palette.muted}
        accessibilityRole="header"
        style={{ paddingHorizontal: 2 }}
      >
        {t`Preview`}
      </AText>
      <InkProvider ink={ink}>
        <View
          onLayout={(e) => setOuter(e.nativeEvent.layout.width)}
          style={{
            paddingTop: room.top,
            paddingBottom: room.bottom,
            paddingHorizontal: room.x,
          }}
        >
          <View
            testID={ink.themed ? "profile-themed" : "profile-preview"}
            onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
            style={{
              borderRadius: radius.card,
              overflow: "hidden",
              borderWidth: 1,
              borderColor: ink.themed ? ink.line : palette.borderSubtle,
              backgroundColor: ink.surface,
            }}
          >
            <ProfileBackdrop />
            <Card
              name={name}
              username={username}
              tag={tag}
              pronouns={pronouns}
              bio={bio}
              avatarUrl={avatarUrl}
              bannerUrl={bannerUrl}
              look={look}
            />
          </View>
          {frame && width && height ? (
            <View
              pointerEvents="none"
              style={{ position: "absolute", top: room.top, left: room.x }}
            >
              <FrameArt url={frame} width={width} height={height} />
            </View>
          ) : null}
        </View>
      </InkProvider>
    </View>
  );
}

function Card({
  look,
  name,
  username,
  tag,
  pronouns,
  bio,
  avatarUrl,
  bannerUrl,
}: {
  look: PreviewLook;
  name: string;
  username: string;
  tag: string;
  pronouns: string;
  bio: string;
  avatarUrl?: string;
  bannerUrl?: string;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const ink = useInk();
  const [failed, setFailed] = useState<string>();
  const banner = bannerUrl && failed !== bannerUrl ? bannerUrl : undefined;
  // the name as the profile draws it, readable on its own surface (web profileNameStyle)
  const nameInk = profileNameInk(look, {
    themed:
      ink.themed && ink.top && ink.bottom
        ? along(ink.top, ink.bottom)
        : undefined,
    ink: ink.ink,
    dark: palette.dark,
  });
  return (
    <>
      <View
        style={{
          aspectRatio: 680 / 240,
          overflow: "hidden",
          backgroundColor: ink.bannerBg,
        }}
      >
        {!banner && ink.bannerTo ? (
          <Gradient from={ink.bannerBg} to={ink.bannerTo} diagonal />
        ) : null}
        {banner ? (
          <Image
            source={{ uri: banner }}
            key={banner}
            recyclingKey={banner}
            cachePolicy="memory-disk"
            contentFit="cover"
            onError={() => setFailed(banner)}
            accessibilityIgnoresInvertColors
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              start: 0,
              end: 0,
            }}
          />
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        {/* the ring cuts the avatar out of the banner, in the card's own colour */}
        <View
          style={{
            width: RING,
            height: RING,
            marginTop: -RING / 2,
            marginBottom: 8,
            marginStart: -4,
            borderRadius: RING / 2,
            backgroundColor: ink.ring,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ProfileAvatar
            url={avatarUrl}
            name={name}
            size={AVATAR}
            decoration={look.decoration}
          />
        </View>
        <InkName
          gradient={nameInk.colours}
          autoDir
          testID="preview-name"
          variant="subheading"
          weight="bold"
          color={nameInk.color}
          numberOfLines={2}
          style={[
            { letterSpacing: -0.2 },
            nameFontStyle(look.name_font),
            nameInk.effect,
          ]}
        >
          {name}
        </InkName>
        <AText autoDir variant="small" color={ink.ink2} numberOfLines={2}>
          {username}
          {tag ? (
            <AText variant="small" color={ink.muted}>
              {tag}
            </AText>
          ) : null}
          {pronouns ? (
            <>
              <AText variant="small" color={ink.muted}>
                {"  ·  "}
              </AText>
              {pronouns}
            </>
          ) : null}
        </AText>
        <View
          style={{
            height: 1,
            marginTop: 14,
            marginBottom: 12,
            backgroundColor: ink.line,
          }}
        />
        <AText
          variant="caption"
          weight="semibold"
          color={ink.muted}
          style={{ marginBottom: 4 }}
        >
          {t`About me`}
        </AText>
        {bio ? (
          <BioText content={bio} lines={8} />
        ) : (
          <AText variant="smallLoose" color={ink.muted}>
            {t`Nothing here yet.`}
          </AText>
        )}
      </View>
    </>
  );
}
