import { useLingui } from "@lingui/react/macro";
import type { ServerMember, User } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { FadeOut, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";
import { botDmsOn } from "@/ui/botdm/botLinks";
import { decorationUrl } from "@/ui/designs/style";
import { Icon, type IconName } from "@/ui/Icon";
import { useCdn } from "@/ui/invite/media";
import { placeMenu } from "@/ui/kit/anchor";
import { Button } from "@/ui/kit/Button";
import { isRTL } from "@/ui/kit/direction";
import { FADE_MS, MOTION_MS, useReduceMotion } from "@/ui/kit/motion";

import { usePublicBot } from "./BotSections";
import { useFullProfile, useTargetMember, useTargetUser } from "./data";
import { plainFacts, profileLocked } from "./logic";
import { EdgeButton, Gradient, InkProvider, ProfileAvatar, ProfileBackdrop, useInk, useProfileInkFor } from "./parts";
import { useDesignMotion, ProfileEffect, useEffectUrl } from "./ProfileFrame";
import { ProfileBody } from "./ProfileSections";
import { type Facts, Identity, MessageBox, useProfileFacts } from "./ProfileView";
import { type ProfileTarget, closeProfile, openLayer, showLayer } from "./store";

/** web UserCard: 360 px, never closer than 12 px to the window's edges */
export const CARD_WIDTH = 360;
const CARD_MAX_HEIGHT = 640;
const EDGE = 12;
// the card's banner is 3:1 of its 360 px, the ring 88 round an 80 px avatar (web ProfileBanner size="card")
const BANNER = 120;
const RING = 88;
const AVATAR = 80;
const INSET = 16;
const CORNER = 32;
const RTL_FIRST = /^[^A-Za-z֐-ࣿ]*[֐-ࣿ]/;

/**
 * The small profile card beside the tap (web UserCard, tablets and
 * desktops): placed after and under the finger when it fits, else before or
 * above it, and kept 12 px inside the window. Everything scrolls inside the
 * card, its foot included. A phone never shows it (the full profile sheet).
 */
export function ProfileCardPopover({ target }: { target: ProfileTarget }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const width = Math.min(CARD_WIDTH, window.width - EDGE * 2);
  const maxHeight = Math.max(240, Math.min(CARD_MAX_HEIGHT, window.height - insets.top - insets.bottom - EDGE * 2));
  const [height, setHeight] = useState(0);
  const at = target.at ?? { x: (window.width - width) / 2, y: (window.height - maxHeight) / 2 };
  const place = placeMenu(at, { width, height: height || maxHeight }, { width: window.width, height: window.height, top: insets.top, bottom: insets.bottom }, EDGE);
  // it rises a little and fades in once its height is known (web floating card)
  const shown = useSharedValue(0);
  useEffect(() => {
    if (height) shown.set(reduce ? 1 : withTiming(1, { duration: FADE_MS }));
  }, [height, reduce, shown]);
  const motion = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: reduce ? [] : [{ translateY: (1 - shown.get()) * 4 }, { scale: 0.98 + 0.02 * shown.get() }],
  }));
  return (
    // the placement is in physical left/top: the wrapper is LTR, the card keeps the app's direction
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { direction: "ltr" }]}>
      <Animated.View
        // it goes the way it came: a short fade (it used to vanish at once)
        exiting={FadeOut.duration(reduce ? FADE_MS : MOTION_MS.exit)}
        testID="profile-card"
        accessibilityViewIsModal
        onAccessibilityEscape={closeProfile}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h && Math.abs(h - height) > 1) setHeight(h);
        }}
        style={[
          {
            position: "absolute",
            left: place.left,
            top: place.top,
            width,
            maxHeight,
            borderRadius: radius.lg,
            backgroundColor: palette.frame,
            shadowColor: palette.shadow,
            shadowOpacity: 0.3,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 8 },
            elevation: 12,
          },
          motion,
        ]}
      >
        <View accessibilityLabel={t`Profile`} style={{ direction: isRTL() ? "rtl" : "ltr", flexShrink: 1, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.popoverBorder, overflow: "hidden" }}>
          <CardContent key={`${target.userId}:${target.serverId ?? ""}`} userId={target.userId} serverId={target.serverId} />
        </View>
      </Animated.View>
    </View>
  );
}

/** The full profile in its sheet, as a tap on the card's banner, avatar or name asks (web openFull) */
const openFull = () => showLayer("profile");

function CardContent({ userId, serverId }: { userId: string; serverId?: string }) {
  const { palette } = useTheme();
  const client = useClient();
  const { t } = useLingui();
  const user = useTargetUser(userId);
  const member = useTargetMember(serverId, userId);
  const facts = useProfileFacts(user);
  const mf = useFields(member, (m) => ({ name: m.displayName, pronouns: m.pronouns }));
  const profile = useFullProfile(userId, !!user);
  // a private profile: the plain picture, the name and the username only (web profileLocked)
  const locked = !!facts && profileLocked(facts.self, profile.data);
  const f = facts && locked ? plainFacts(facts) : facts;
  const ink = useProfileInkFor(f?.theme);
  const effect = useEffectUrl(f?.profileEffect, f?.profileEffectFile);
  const { bot: publicBot } = usePublicBot(f?.bot && !f.self ? userId : undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!user || !f) {
    return (
      <InkProvider ink={ink}>
        <View style={{ height: BANNER + RING, backgroundColor: ink.bannerBg }} accessibilityElementsHidden />
      </InkProvider>
    );
  }
  const name = mf?.name ?? f.name;
  const openDm = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const dm = await user.openDM();
      closeProfile();
      router.push({ pathname: "/channel/[id]", params: { id: dm.id } });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  const addBot = () => {
    closeProfile();
    router.push({ pathname: "/bot/[id]", params: { id: userId } });
  };
  // the foot: the message box for someone else; a bot is started in its conversation (web ProfileFooter)
  const foot = !f.self && f.relationship !== "Blocked";
  return (
    <InkProvider ink={ink}>
      {/* profile-themed: drawn in the owner's colours (the design audit reads them as user content) */}
      <View testID={ink.themed ? "profile-themed" : undefined} style={{ flexShrink: 1, backgroundColor: ink.surface }}>
        <ProfileBackdrop />
        <ScrollView style={{ flexGrow: 0 }} bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <CardHeader user={user} member={member} f={f} bannerURL={locked ? undefined : profile.data?.bannerURL} userId={userId} serverId={serverId} />
          <View style={{ gap: 12, paddingTop: 4, paddingHorizontal: INSET, paddingBottom: INSET }}>
            <Identity f={f} memberName={mf?.name} memberPronouns={locked ? undefined : mf?.pronouns} card onOpenFull={openFull} teamUser={locked ? undefined : userId} />
            {/* a bot's main action, under the name (web Profile.Actions compact) */}
            {publicBot ? <Button testID="profile-add-bot" size="md" label={t`Add bot`} icon="plus" fill onPress={addBot} /> : null}
            <ProfileBody card user={user} member={member} profile={profile.data} state={profile.state} self={f.self} onLeave={closeProfile} onRetry={profile.reload} />
          </View>
          {foot ? (
            <View testID="profile-footer" style={{ gap: 8, paddingTop: 12, paddingHorizontal: INSET, paddingBottom: INSET, borderTopWidth: 1, borderTopColor: ink.line }}>
              {f.bot && botDmsOn(client) ? (
                <Button testID="profile-message" size="md" label={t`Message`} icon="chat-circle" fill status={busy ? "submitting" : "ready"} onPress={() => void openDm()} />
              ) : (
                <MessageBox user={user} name={name} onLeave={closeProfile} />
              )}
              {error ? (
                <AText variant="caption" color={ink.themed ? ink.ink : palette.danger} accessibilityLiveRegion="polite">
                  {error}
                </AText>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
        {/* over the whole card, once as it opens (web ProfileEffect) */}
        <ProfileEffect url={effect} />
      </View>
    </InkProvider>
  );
}

/** A small control over the banner's corner: white on dark glass on every banner (web cornerButton) */
function CornerButton({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID: string }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      // drawn 32 px as the web's, touched 44 px
      hitSlop={6}
      style={({ pressed }) => ({
        width: CORNER,
        height: CORNER,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: palette.glassEdge,
        backgroundColor: palette.glassFill,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Icon name={icon} size="menu" color={palette.onOverlay} />
    </Pressable>
  );
}

/**
 * The card's header (web ProfileBanner size="card"): the banner with More
 * and Close in its corner, the avatar across its edge, the status beside
 * it and Add friend at the end. The banner and the avatar open the full
 * profile.
 */
function CardHeader({ user, member, f, bannerURL, userId, serverId }: { user: User; member?: ServerMember; f: Facts; bannerURL?: string; userId: string; serverId?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const ink = useInk();
  const cdn = useCdn();
  const motion = useDesignMotion();
  const m = useFields(member, (x) => ({ avatar: x.avatarURL }));
  const [error, setError] = useState<string>();
  const avatar = m?.avatar ?? f.avatar;
  const worn = { decoration: f.decoration, decoration_file: f.decorationFile };
  const decoration = f.decoration ? decorationUrl(worn, cdn, motion) : undefined;
  const decorationStill = f.decoration ? decorationUrl(worn, cdn, false) : undefined;
  // only for a person you have no tie with yet; requests are answered in the full profile (web ProfileAddFriend)
  const addFriend = f.relationship === "None" && !f.bot && !f.self;
  return (
    <View>
      <Pressable testID="profile-card-banner" accessibilityRole="button" accessibilityLabel={t`View full profile`} onPress={openFull} style={{ height: BANNER, overflow: "hidden", backgroundColor: ink.bannerBg }}>
        {!bannerURL && ink.bannerTo ? <Gradient from={ink.bannerBg} to={ink.bannerTo} diagonal /> : null}
        {bannerURL ? <Image source={{ uri: bannerURL }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors /> : null}
      </Pressable>
      <View style={{ position: "absolute", top: 12, end: 12, flexDirection: "row", gap: 8 }}>
        <CornerButton testID="profile-card-more" icon="dots-three" label={t`More`} onPress={() => openLayer(userId, serverId, "menu")} />
        <CornerButton testID="profile-card-close" icon="x" label={t`Close`} onPress={closeProfile} />
      </View>
      <View style={{ position: "absolute", start: INSET, top: BANNER - RING / 2, width: RING, height: RING, borderRadius: RING / 2, backgroundColor: ink.ring, alignItems: "center", justifyContent: "center" }}>
        <Pressable testID="profile-card-avatar" accessibilityRole="button" accessibilityLabel={t`View full profile`} onPress={openFull}>
          <ProfileAvatar url={avatar} name={f.name} size={AVATAR} decorationUri={decoration} decorationStill={decorationStill} presence={f.official ? undefined : f.presence} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 8, paddingTop: 8, paddingStart: INSET + RING + 8, paddingEnd: INSET, minHeight: RING / 2 + 8 }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: f.status ? 120 : 0, minWidth: f.status ? 120 : 0 }}>
          {f.status ? (
            // dark glass across the banner's edge, the same on every profile (web ProfileBanner Bubble)
            <View testID="profile-status-bubble" style={{ alignSelf: "flex-start", maxWidth: "100%", marginTop: -24, paddingVertical: 4, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassFill }}>
              <AText
                variant="caption"
                color={palette.onOverlay}
                numberOfLines={1}
                style={{ writingDirection: RTL_FIRST.test(f.status) ? "rtl" : "ltr", textShadowColor: palette.glassTextShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}
              >
                {f.status}
              </AText>
            </View>
          ) : null}
        </View>
        {addFriend ? (
          <View style={{ marginStart: "auto" }}>
            <EdgeButton
              testID="profile-add-friend"
              icon="user-plus"
              label={t`Add friend`}
              onPress={() => {
                setError(undefined);
                user.addFriend().catch((err: unknown) => setError(describeError(err)));
              }}
            />
          </View>
        ) : null}
      </View>
      {error ? (
        <AText variant="caption" color={ink.themed ? ink.ink : palette.danger} accessibilityLiveRegion="polite" style={{ paddingHorizontal: INSET }}>
          {error}
        </AText>
      ) : null}
    </View>
  );
}
