import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";

import { Image } from "expo-image";

import { emojiUrl } from "@/chat/emojiUrl";
import { Decorated, StyledName } from "@/ui/designs/parts";
import { decorationUrl, userStyleOf } from "@/ui/designs/style";
import { useCdn } from "@/ui/invite/media";
import { statusLine } from "@/ui/profile/logic";
import { call, callStore } from "@/voice/call";
import { useStoreFields } from "@/voice/store";
import { Avatar, UserAvatar } from "../Avatar";
import { MentionDot } from "./railMarks";
import { AText } from "../kit/Text";
import { Icon, type IconName } from "../Icon";
import { PressScale } from "../kit/Press";
import { ConversationList } from "./ConversationList";
import { Rail } from "./Rail";
import { ServerSheet } from "../server/ServerSheet";
import { ServerFirstOpen } from "../onboarding/ServerFirstOpen";
import { ServerPanel } from "./ServerPanel";
import { YouSheet } from "./YouSheet";
import { radius } from "@/theme/tokens";
import { FlatSettingsMenu } from "../settings/server/controls";
import { useSideMenuSlotCover, useSideMenuSlotNode } from "./sideMenuSlot";
import { RAIL_WIDTH, SIDEBAR_WIDTH } from "./useWide";

/** Tablets and wide windows get the web's desktop arrangement (menu beside the content) */
export { useWide } from "./useWide";

/** The account row at the bottom of the list (web: user panel) */
/** The account card's height and gap: the same as the message box (web --z-dock-height / --z-dock-gap) */
const DOCK_HEIGHT = 56;
const DOCK_GAP = 8;
/** a custom emoji's id (web statusLine keeps it as the id) */
const CUSTOM_EMOJI = /^[0-9A-HJKMNP-TV-Z]{26}$/;

function AccountRow({ onPress, compact }: { onPress: () => void; compact?: boolean }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const client = useClient();
  const self = useSolid(useCallback(() => (client.ready() ? client.user : undefined), [client]));
  if (compact) {
    // web AccountBar compact: no card squeezed into the rail, just the avatar, centred like the server icons
    return (
      <PressScale
        testID="tab-you"
        accessibilityRole="button"
        accessibilityLabel={t`Profile and status`}
        scale={0.94}
        onPress={onPress}
        style={({ pressed, hovered }) => ({
          position: "absolute",
          bottom: DOCK_GAP,
          start: (RAIL_WIDTH - 52) / 2,
          width: 52,
          height: 52,
          borderRadius: radius.card,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pressed ? palette.navSelected : hovered ? palette.field : "transparent",
        })}
      >
        <UserAvatar user={self} size={44} showPresence />
      </PressScale>
    );
  }
  return (
    // web AccountBar: one card floating across the rail and the list, level with the message box
    // (the layout's safe area already ends above the home indicator, as the chat does)
    <View
      style={{
        position: "absolute",
        start: DOCK_GAP,
        end: DOCK_GAP,
        bottom: DOCK_GAP,
        flexDirection: "row",
        alignItems: "center",
        gap: 2,
        minHeight: DOCK_HEIGHT,
        paddingVertical: 6,
        paddingStart: 6,
        paddingEnd: 6,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: palette.tonalBorder,
        backgroundColor: palette.field,
        shadowColor: palette.shadow,
        shadowOpacity: 0.28,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
      }}
    >
      <PressScale
        testID="tab-you"
        accessibilityRole="button"
        accessibilityLabel={t`Profile and status`}
        scale={0.98}
        onPress={onPress}
        style={({ pressed, hovered }) => ({
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minHeight: 44,
          paddingHorizontal: 4,
          borderRadius: radius.row,
          backgroundColor: pressed || hovered ? palette.navSelected : "transparent",
        })}
      >
        <AccountIdentity />
      </PressScale>
      <AccountControls />
    </View>
  );
}

/** The avatar with its decoration, the styled name and the status line (web AccountBar identity) */
function AccountIdentity() {
  const { palette } = useTheme();
  const { t } = useLingui();
  const client = useClient();
  const cdn = useCdn();
  const self = useSolid(useCallback(() => (client.ready() ? client.user : undefined), [client]));
  const me = useFields(self, (u) => ({
    name: u.displayName ?? u.username,
    avatar: u.animatedAvatarURL ?? u.avatarURL,
    presence: u.presence as string | undefined,
    style: userStyleOf(u),
    emoji: u.statusEmoji,
    text: u.status?.text?.trim() || undefined,
  }));
  const presenceWords: Record<string, string> = {
    Online: t`Online`,
    Busy: t`Do not disturb`,
    Focus: t`Focus`,
    Idle: t`Idle`,
    Invisible: t`Invisible`,
  };
  // the custom status when set, else the presence itself (web statusText)
  const custom = me?.emoji && CUSTOM_EMOJI.test(me.emoji) ? emojiUrl(cdn, me.emoji) : undefined;
  const words = me && (me.emoji || me.text) ? statusLine(custom ? undefined : me.emoji, me.text) : (presenceWords[me?.presence ?? ""] ?? t`Offline`);
  return (
    <>
      <Decorated size={40} art={me?.style ? decorationUrl(me.style, cdn) : undefined} still={me?.style ? decorationUrl(me.style, cdn, false) : undefined}>
        <Avatar url={me?.avatar} name={me?.name} size={40} presence={(me?.presence ?? "Invisible") as never} ring={palette.field} />
      </Decorated>
      <View style={{ flex: 1, minWidth: 0 }}>
        <StyledName text={me?.name ?? ""} style={me?.style} variant="label" weight="semibold" color={palette.fg} dark={palette.dark} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {custom ? <Image source={{ uri: custom }} style={{ width: 14, height: 14 }} contentFit="contain" /> : null}
          <AText autoDir variant="caption" color={palette.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
            {words}
          </AText>
        </View>
      </View>
    </>
  );
}

/** Mentions, mute, deafen and settings beside the name (web AccountBar Controls) */
function AccountControls() {
  const { palette } = useTheme();
  const { t } = useLingui();
  const client = useClient();
  const voice = useStoreFields(callStore, ["status", "micOn", "deafen", "canSpeak", "canListen"] as const);
  const mentions = useSolid(
    useCallback(() => {
      let count = 0;
      for (const channel of client.channels.values()) count += channel.mentions?.size ?? 0;
      return count;
    }, [client]),
  );
  // outside a call there is nothing to mute yet: the controls stay neutral (web offCall)
  const offCall = voice.status === "idle";
  const micOff = !offCall && (!voice.micOn || voice.deafen);
  const deaf = !offCall && (voice.deafen || !voice.canListen);
  const button = (
    icon: IconName,
    label: string,
    onPress: () => void,
    testID: string,
    opts: { danger?: boolean; disabled?: boolean; badge?: number } = {},
  ) => (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: opts.disabled }}
      disabled={opts.disabled}
      scale={0.92}
      onPress={onPress}
      hitSlop={6}
      // web controlButton: colour only, no shape behind the icon
      style={{ width: 32, height: 32, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", opacity: opts.disabled ? 0.4 : 1 }}
    >
      {({ hovered }) => (
        <>
          <Icon name={icon} size="lg" color={opts.danger ? palette.danger : hovered ? palette.fg : palette.iconNeutral} />
          {opts.badge ? <MentionDot count={opts.badge} /> : null}
        </>
      )}
    </PressScale>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      {button("at", mentions ? t`Mentions, ${mentions} unread` : t`Mentions`, () => router.push("/notifications"), "tab-mentions", { badge: mentions })}
      {button(micOff ? "microphone-slash" : "microphone", offCall || !micOff ? t`Mute` : t`Unmute`, () => void call.toggleMute(), "dock-mute", {
        danger: micOff,
        disabled: !offCall && !voice.canSpeak,
      })}
      {button(deaf ? "headphones-slash" : "headphones", deaf ? t`Undeafen` : t`Deafen`, () => void call.toggleDeafen(), "dock-deafen", {
        danger: deaf,
        disabled: !offCall && !voice.canListen,
      })}
      {button("gear-six", t`User settings`, () => router.push("/settings"), "dock-settings")}
    </View>
  );
}

/**
 * The left side on a tablet (web desktop MainBar): the rail (Discover
 * under the add button), the list panel (web --z-sidebar-width 260 px:
 * rounded where it meets the frame, hairlines on its frame-facing edges)
 * and the account card floating across both. The page opens beside it.
 * Full pages (Discover, Designs) keep only the rail, as on the web, and the
 * account card shrinks to the avatar on the rail.
 */
export function SideMenu({ serverId, fullPage }: { serverId?: string; fullPage?: boolean }) {
  const { palette } = useTheme();
  const [you, setYou] = useState(false);
  const [menu, setMenu] = useState(false);
  // a page's own menu (settings, Discover, Designs) takes the list's place
  const pageMenu = useSideMenuSlotNode();
  const panel = !fullPage || pageMenu != null;
  // settings fill the window on the web: their menu takes the rail's place too, no account card
  const cover = useSideMenuSlotCover() && pageMenu != null;
  if (cover)
    return (
      <View style={{ width: SIDEBAR_WIDTH, paddingTop: 8 }}>
        <FlatSettingsMenu.Provider value>{pageMenu}</FlatSettingsMenu.Provider>
      </View>
    );
  // the rail and the list end above the floating account card
  const dockRoom = DOCK_HEIGHT + DOCK_GAP * 2;
  return (
    <View style={{ width: panel ? RAIL_WIDTH + SIDEBAR_WIDTH : RAIL_WIDTH, flexDirection: "row" }}>
      <View style={{ width: RAIL_WIDTH, paddingBottom: panel ? dockRoom : 52 + DOCK_GAP * 2 }}>
        <View style={{ flex: 1 }}>
          <Rail selected={serverId} />
        </View>
      </View>
      {!panel ? null : (
        <View
          style={{
            flex: 1,
            marginTop: 8,
            paddingBottom: dockRoom,
            borderTopStartRadius: radius.md,
            borderTopWidth: 1,
            borderStartWidth: 1,
            // a full page draws the hairline between the panel and itself
            borderEndWidth: fullPage ? 0 : 1,
            borderColor: palette.borderSubtle,
            overflow: "hidden",
          }}
        >
          {pageMenu != null ? (
            pageMenu
          ) : serverId ? (
            <ServerPanel
              serverId={serverId}
              onServerMenu={() => setMenu(true)}
              onInvite={() => router.push({ pathname: "/invite/[serverId]", params: { serverId } })}
            />
          ) : (
            <ConversationList onAddFriend={() => router.push("/friends?add=1")} onCreateGroup={() => router.push("/new-group")} />
          )}
        </View>
      )}
      <AccountRow onPress={() => setYou(true)} compact={!panel} />
      {serverId ? <ServerSheet serverId={serverId} visible={menu} onClose={() => setMenu(false)} /> : null}
      {/* the server's welcome questions: on a tablet its page is under the channel opened beside the list */}
      {serverId ? <ServerFirstOpen key={serverId} serverId={serverId} /> : null}
      <YouSheet visible={you} onClose={() => setYou(false)} />
    </View>
  );
}
