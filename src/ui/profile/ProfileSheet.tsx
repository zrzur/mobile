import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Modal, Platform, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { GestureRoot } from "@/ui/kit/GestureRoot";
import { useReduceMotion } from "@/ui/kit/motion";
import { KeyboardSafeScreen, KeyboardScrollView } from "@/ui/kit/keyboard";
import { useWide } from "@/ui/app/useWide";
import { ServerIdentitySheet } from "@/ui/settings/user/profile-identity";
import { IdentitySheet } from "@/ui/server/IdentitySheet";

import { attachActivities } from "./activity";
import { useTargetMember, useTargetUser } from "./data";
import type { ReportStep } from "./logic";
import { ProfileCardPopover } from "./ProfileCard";
import { ProfileView, useProfileFrame } from "./ProfileView";
import { ReportFlow, type ReportSpec } from "./ReportFlow";
import { type ProfileTarget, closeProfile, leaveLayer, profileStore } from "./store";
import { ModerationPanel, RolesPanel, UserMenu } from "./UserMenu";
import { radius } from "@/theme/tokens";

export { closeProfile, openLayer, openProfile, openUserMenu, useOpenProfile } from "./store";
export { ReportFlow, ReportSheet, type ReportSpec } from "./ReportFlow";


/** Open the member list of a server (web member sidebar, a page on a phone) */
export function openMemberList(serverId: string, channelId?: string) {
  router.push({ pathname: "/members/[serverId]", params: channelId ? { serverId, channel: channelId } : { serverId } });
}

/** The open profile target, live */
export function useProfileTarget(): ProfileTarget | null {
  return useSyncExternalStore(profileStore.subscribe, profileStore.get, profileStore.get);
}

/** The steps and menu, drawn inside the sheet's padded body */
function Layer({ target, onReportStep }: { target: ProfileTarget; onReportStep: (step: ReportStep) => void }) {
  const { t } = useLingui();
  const user = useTargetUser(target.userId);
  const member = useTargetMember(target.serverId, target.userId);
  const facts = useFields(user, (u) => ({ bot: !!u.bot, name: u.displayName, avatar: u.animatedAvatarURL, effect: u.style?.effect }));
  if (!user || !facts) return null;
  switch (target.layer) {
    case "menu":
      return <UserMenu user={user} member={member} serverId={target.serverId} channelId={target.channelId} fromProfile={target.back === "profile"} />;
    case "roles":
      return member ? <RolesPanel member={member} /> : null;
    case "timeout":
    case "untimeout":
    case "kick":
    case "ban":
    case "banUser":
      return <ModerationPanel kind={target.layer} user={user} member={member} serverId={target.serverId} />;
    case "report":
    case "reportEffect": {
      const spec: ReportSpec =
        target.layer === "report"
          ? { kind: facts.bot ? "Bot" : "User", id: user.id, label: facts.name, image: facts.avatar }
          : { kind: "CommunityItem", id: facts.effect?.slice(2) ?? "", label: t`Community effect`, effect: true };
      return <ReportFlow spec={spec} onClose={leaveLayer} onStepChange={onReportStep} />;
    }
    default:
      return null;
  }
}

/**
 * The profile as a tall sheet. A framed profile stands in from the screen's
 * edges as a card with its frame round it, 12 px clear of the edges (web
 * UserProfile `data-framed` on a phone): the sheet itself is then clear.
 */
function ProfileSheetCard({ target, width, wide }: { target: ProfileTarget; width: number; wide: boolean }) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // phones never draw the frame (ProfileView): the sheet is the plain tall one
  const framed = !!useProfileFrame(target.userId) && wide;
  // wide screens: a centred card as the web's profile dialog, never the whole height of a tall screen
  const cardHeight = Math.max(320, Math.min(window.height - insets.top - insets.bottom - 64, 760));
  return (
    <View
      testID="profile-sheet"
      // the keyboard shortens the screen (KeyboardSafeScreen): the card shrinks with it instead of
      // being pushed off the top, and its scroll view brings the focused field (Note) into view
      style={[
        { flexShrink: 1, minHeight: 160 },
        wide
          ? {
              width,
              height: cardHeight,
              borderRadius: radius.lg,
              overflow: "hidden",
              backgroundColor: framed ? "transparent" : palette.frame,
              borderWidth: framed ? 0 : 1,
              borderColor: palette.popoverBorder,
            }
          : framed
            ? { width, height: window.height - insets.top - insets.bottom - 24, marginBottom: insets.bottom + 12 }
            : { width, height: window.height - 48 - insets.top, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: "hidden", backgroundColor: palette.frame },
      ]}
    >
      <ProfileView
        key={`${target.userId}:${target.serverId ?? ""}`}
        userId={target.userId}
        serverId={target.serverId}
        width={width}
        onLeave={closeProfile}
        wrap={(children, surface) => (
          <KeyboardScrollView style={{ flex: 1, backgroundColor: surface }} contentContainerStyle={{ paddingBottom: framed ? 0 : insets.bottom }}>
            {children}
          </KeyboardScrollView>
        )}
      />
    </View>
  );
}

/**
 * The profile sheet and everything it opens, one modal at a time. Render
 * once, inside the signed-in layout. On a phone the profile is a tall
 * sheet edge to edge (web: the full profile on every tap of a name); on a
 * tablet it keeps the dialog's 460 px.
 */
export function ProfileSheetHost() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const wide = useWide();
  // reduce motion: it fades in instead of sliding up
  const reduceMotion = useReduceMotion();
  const target = useProfileTarget();
  // rich presence arrives on the gateway (Ready, UserUpdate): listen from the start
  useEffect(() => attachActivities(client), [client]);
  const [reportStep, setReportStep] = useState<ReportStep>("reason");
  // iOS cannot present a sheet while this one is still leaving
  const [gone, setGone] = useState<string | null>(null);
  const identityServer = useSolid(useCallback(() => (target?.layer === "identity" && target.serverId ? client.servers.get(target.serverId) : undefined), [client, target]));

  // the small card is a tablet's (web UserCard); a phone shows the full profile for it
  const layer = target?.layer === "card" && !wide ? "profile" : target?.layer;
  const card = layer === "card";
  const identity = layer === "identity";
  const visible = !!target && !identity;
  const persistent = (layer === "report" || layer === "reportEffect") && reportStep !== "reason" && reportStep !== "done";
  const width = wide ? Math.min(460, window.width) : window.width;
  const close = () => {
    if (persistent) return;
    setReportStep("reason");
    if (layer === "profile" || card) closeProfile();
    else leaveLayer();
  };
  const identityKey = identity && target ? `${target.userId}:${target.serverId}` : null;
  const showIdentity = identityServer && identityKey && (Platform.OS !== "ios" || gone === identityKey);

  return (
    <>
      <Modal
        visible={visible}
        transparent
        // wide screens: the card fades in over the page (web dialog), a phone's sheet slides up
        animationType={wide || reduceMotion ? "fade" : "slide"}
        statusBarTranslucent
        supportedOrientations={["portrait", "portrait-upside-down", "landscape", "landscape-left", "landscape-right"]}
        onRequestClose={close}
        onDismiss={() => setGone(identityKey)}
      >
        <GestureRoot>
        <KeyboardSafeScreen inset={insets.bottom}>
          {/* the card floats over the page as the web's popover: no dimming, a tap beside it closes it */}
          <View style={{ flex: 1, backgroundColor: card ? "transparent" : palette.sheetScrim, justifyContent: wide ? "center" : "flex-end", alignItems: "center" }}>
            <Pressable style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }} onPress={close} accessibilityLabel={t`Close`} testID="profile-sheet-scrim" />
            {target && card ? (
              <ProfileCardPopover target={target} />
            ) : target && layer === "profile" ? (
              <ProfileSheetCard target={target} width={width} wide={wide} />
            ) : target ? (
              <View
                testID="profile-layer-sheet"
                style={
                  wide
                    ? { width: Math.min(440, window.width - 32), maxHeight: "80%", backgroundColor: palette.frame, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.popoverBorder, paddingTop: 8, paddingBottom: 16 }
                    : { width, maxHeight: "86%", backgroundColor: palette.frame, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 12, paddingBottom: 16 + insets.bottom }
                }
              >
                <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: radius.bar, backgroundColor: "transparent", marginBottom: 12 }} />
                <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }} bounces={false} keyboardShouldPersistTaps="handled">
                  <Layer key={`${target.userId}:${target.layer}`} target={target} onReportStep={setReportStep} />
                </ScrollView>
              </View>
            ) : null}
          </View>
        </KeyboardSafeScreen>
        </GestureRoot>
      </Modal>
      {showIdentity && target && target.userId !== client.user?.id ? (
        // a moderator editing someone else's identity
        <IdentitySheet
          serverId={identityServer.id}
          userId={target.userId}
          onClose={() => {
            setGone(null);
            leaveLayer();
          }}
        />
      ) : showIdentity ? (
        <ServerIdentitySheet
          server={identityServer}
          onClose={() => {
            setGone(null);
            leaveLayer();
          }}
        />
      ) : null}
    </>
  );
}
