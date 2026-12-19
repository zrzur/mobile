/**
 * Your real profile card, small, wearing a design (web
 * profiles/frames/ProfilePreview.tsx as a gallery tile draws it): your
 * banner, your avatar in the decoration across its edge, your status in the
 * dark glass beside it, your name in the style's font and colours, username
 * • pronouns, and your badges, in the style's profile colours with its
 * frame round the card. A picture: nothing in it can be tapped.
 */
import { UserProfile } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { useCdn } from "@/ui/invite/media";
import { AText } from "@/ui/kit";
import { frameRoom } from "@/ui/profile/frame";
import { nameRowBadges, profileBadgeIds, statusLine } from "@/ui/profile/logic";
import {
  BadgeMark,
  Gradient,
  InkProvider,
  ProfileAvatar,
  ProfileBackdrop,
  useInk,
  useProfileInkFor,
} from "@/ui/profile/parts";
import { FrameArt, useFrameUrl } from "@/ui/profile/ProfileFrame";
import { userTag } from "@/ui/settings/accountLogic";
import { customStatusEmoji, StatusText } from "@/ui/profile/StatusText";

import { StyledName } from "./parts";
import { type UserStyle, decorationUrl } from "./style";

const RING = 80;
const AVATAR = 72;
const INSET = 16;
const RTL_FIRST = /^[^A-Za-z֐-ࣿ]*[֐-ࣿ]/;

/** Your banner, asked for once a session however many cards show it */
const banners = new Map<string, Promise<string | undefined>>();

function useBanner(userId: string | undefined) {
  const client = useClient();
  const [banner, setBanner] = useState<{ id: string; url?: string }>();
  useEffect(() => {
    if (!userId) return;
    let live = true;
    let asked = banners.get(userId);
    if (!asked) {
      asked = client.api
        .raw<ConstructorParameters<typeof UserProfile>[1]>(
          "get" as never,
          `/users/${userId}/profile`,
        )
        .then((data) => {
          const profile = new UserProfile(client, data);
          return profile.animatedBannerURL ?? profile.bannerURL;
        })
        .catch(() => {
          // asked again next time
          banners.delete(userId);
          return undefined;
        });
      banners.set(userId, asked);
    }
    void asked.then((url) => live && setBanner({ id: userId, url }));
    return () => {
      live = false;
    };
  }, [client, userId]);
  return banner && banner.id === userId ? banner.url : undefined;
}

/** The signed-in person as their profile card shows them */
function useYou() {
  const client = useClient();
  const self = useSolid(
    useCallback(() => (client.ready() ? client.user : undefined), [client]),
  );
  return useFields(self, (u) => ({
    id: u.id,
    name: u.displayName ?? u.username,
    username: u.username,
    discriminator: u.discriminator,
    pronouns: (u as unknown as { pronouns?: string }).pronouns,
    avatar: u.animatedAvatarURL ?? u.avatarURL,
    presence: u.presence as string,
    status: statusLine(u.statusEmoji, u.status?.text),
    statusCustom: customStatusEmoji(u.statusEmoji),
    badges: u.badges ?? 0,
    bot: !!u.bot,
  }));
}

/** Whether there is a signed-in person to draw (else the sample card stands in) */
export function useHasYou() {
  return !!useYou();
}

export function WornProfile({
  style,
  width,
}: {
  style: UserStyle;
  width: number;
}) {
  const { palette } = useTheme();
  const you = useYou();
  const ink = useProfileInkFor(style.theme);
  const frame = useFrameUrl(style.profile_frame, style.profile_frame_file);
  const room = frameRoom(frame ? style.profile_frame : undefined, width);
  const card = Math.max(0, width - 2 * room.x);
  const [height, setHeight] = useState(0);
  if (!you || !card) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        paddingTop: room.top,
        paddingBottom: room.bottom,
        paddingHorizontal: room.x,
      }}
    >
      <InkProvider ink={ink}>
        <View
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={{
            borderRadius: radius.lg,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: ink.themed ? ink.line : palette.borderSubtle,
            backgroundColor: ink.surface,
          }}
        >
          <ProfileBackdrop />
          <Card you={you} style={style} width={card} />
        </View>
        {frame && height ? (
          <View style={{ position: "absolute", top: room.top, start: room.x }}>
            <FrameArt url={frame} width={card} height={height} />
          </View>
        ) : null}
      </InkProvider>
    </View>
  );
}

function Card({
  you,
  style,
  width,
}: {
  you: NonNullable<ReturnType<typeof useYou>>;
  style: UserStyle;
  width: number;
}) {
  const ink = useInk();
  const { palette } = useTheme();
  const cdn = useCdn();
  const bannerUrl = useBanner(you.id);
  const height = Math.round(width / 3);
  const badges = nameRowBadges(profileBadgeIds(you.badges, you.bot), "card");
  const tag = userTag(you);
  return (
    <View>
      <View
        style={{ height, overflow: "hidden", backgroundColor: ink.bannerBg }}
      >
        {!bannerUrl && ink.bannerTo ? (
          <Gradient from={ink.bannerBg} to={ink.bannerTo} diagonal />
        ) : null}
        {bannerUrl ? (
          <Image
            source={{ uri: bannerUrl }}
            key={bannerUrl}
            recyclingKey={bannerUrl}
            cachePolicy="memory-disk"
            contentFit="cover"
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
      <View
        style={{
          position: "absolute",
          start: INSET,
          top: height - RING / 2,
          width: RING,
          height: RING,
          borderRadius: RING / 2,
          backgroundColor: ink.ring,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ProfileAvatar
          url={you.avatar}
          name={you.name}
          size={AVATAR}
          decoration={style.decoration}
          decorationUri={decorationUrl(style, cdn, false)}
          presence={you.presence}
        />
      </View>
      {/* the status: dark glass across the banner's edge, beside the avatar */}
      <View
        style={{
          minHeight: RING / 2 + 8,
          paddingTop: 8,
          paddingStart: INSET + RING + 8,
          paddingEnd: INSET,
        }}
      >
        {you.status || you.statusCustom ? (
          <View
            style={{
              alignSelf: "flex-start",
              maxWidth: "100%",
              marginTop: -24,
              paddingVertical: 4,
              paddingHorizontal: 12,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: palette.glassEdge,
              backgroundColor: palette.glassFill,
            }}
          >
            <StatusText
              custom={you.statusCustom}
              variant="caption"
              color={palette.onOverlay}
              numberOfLines={1}
              style={{
                writingDirection: RTL_FIRST.test(you.status) ? "rtl" : "ltr",
                textShadowColor: palette.glassTextShadow,
                textShadowOffset: { width: 0, height: 1 },
                textShadowRadius: 2,
              }}
            >
              {you.status}
            </StatusText>
          </View>
        ) : null}
      </View>
      <View
        style={{
          gap: 4,
          paddingTop: 4,
          paddingHorizontal: INSET,
          paddingBottom: 12,
        }}
      >
        <StyledName
          text={you.name}
          style={style}
          variant="titleTight"
          color={ink.ink}
          dark={ink.themed || palette.dark}
        />
        <AText autoDir variant="smallLoose" color={ink.ink} numberOfLines={1}>
          {you.username}
          {tag ? (
            <AText variant="smallLoose" color={ink.muted}>
              {tag}
            </AText>
          ) : null}
          {you.pronouns ? (
            <AText variant="smallLoose" color={ink.ink2}>
              {"  •  "}
              {you.pronouns}
            </AText>
          ) : null}
        </AText>
        {badges.length ? (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
              paddingTop: 4,
            }}
          >
            {badges.map((id) => (
              <BadgeMark key={id} id={id} size={20} />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}
