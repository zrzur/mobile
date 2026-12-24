import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useUpdates } from "expo-updates";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Keyboard, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useClient } from "@/client/ClientProvider";
import { useConversationIds, useServerIds, useSelf } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { applyUpdate, watchForUpdates } from "@/ui/home/updateCheck";
import { isSpamFriendNow, isSpamNow, useShieldTick } from "@/ui/shield/store";
import { callStore } from "@/voice/call";

import { UserAvatar } from "../Avatar";
import { Icon, type IconName } from "../Icon";
import { ChromeScale } from "../kit/fontScale";
import { AText } from "../kit/Text";
import { PressScale } from "../kit/Press";
import { scrollTabToTop } from "../kit/scrollToTop";
import { lastServer } from "./lastServer";
import { useWide } from "./useWide";
import { CountBadge } from "./parts";
import { radius } from "@/theme/tokens";
import { ON_PHONE } from "@/ui/phoneScope";

export type Tab = "servers" | "messages" | "friends" | "discover" | "mentions";

const SHADOW = {
  shadowOpacity: 0.45,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 12 },
  elevation: 12,
} as const;

function TabButton({
  icon,
  label,
  active,
  badge,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  active: boolean;
  badge?: number;
  onPress: () => void;
  testID: string;
}) {
  const { palette } = useTheme();
  // a narrow phone (under 400 pt, four tabs) has no room for a word beside the
  // others: the tab is a lit pill around its icon, as "N…" read like a fault
  const { width } = useWindowDimensions();
  const named = active && width >= 400;
  return (
    <PressScale
      testID={testID}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      haptic="selection"
      scale={0.94}
      onPress={onPress}
      style={{
        minWidth: 44,
        minHeight: 44,
        borderRadius: radius.full,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        // web Tab: 6 px to the label; a resting tab is its 44 px box alone
        gap: 6,
        paddingStart: named ? 12 : active ? 10 : 0,
        paddingEnd: named ? 14 : active ? 10 : 0,
        backgroundColor: active ? palette.pill : "transparent",
        flexShrink: active ? 1 : 0,
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={icon} size="xxl" color={active ? palette.accent : palette.fg2} />
        {badge ? (
          // web Badge: top -7 at 62 %; the 2 px ring sits outside the 18 px face
          <View style={{ position: "absolute", top: -9, start: "62%", marginStart: -2 }}>
            <CountBadge count={badge} ring />
          </View>
        ) : null}
      </View>
      {named ? (
        <AText variant="small" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </AText>
      ) : null}
    </PressScale>
  );
}

/**
 * Phones: a new release is ready (web: PhoneUpdateRow). One quiet row on
 * top of the tab bar; the app restarts only when "Update" is tapped. Left
 * out during a call.
 */
function UpdateRow() {
  const { t } = useLingui();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const { isUpdatePending } = useUpdates();
  const inCall = useSyncExternalStore(callStore.subscribe, () => callStore.get().status !== "idle");
  useEffect(() => watchForUpdates(), []);
  if (!isUpdatePending || inCall) return null;
  return (
    <View
      testID="phone-update-row"
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
      style={{
        position: "absolute",
        start: 0,
        end: 0,
        // on top of the floating tab bar (56 px, 8 px above the system bar)
        bottom: 72 + insets.bottom,
        minHeight: 48,
        paddingStart: 16 + insets.left,
        paddingEnd: 4 + insets.right,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: palette.field,
        borderTopWidth: 1,
        borderTopColor: palette.borderSubtle,
      }}
    >
      <Icon name="arrow-clockwise" size="lg" color={palette.iconNeutral} />
      <AText variant="label" color={palette.fg} style={{ flex: 1 }}>
        {t`A new version of Zrzur is ready`}
      </AText>
      <PressScale
        testID="phone-update-apply"
        accessibilityRole="button"
        haptic="light"
        onPress={applyUpdate}
        style={({ pressed }) => ({ minWidth: 44, minHeight: 44, paddingHorizontal: 12, borderRadius: radius.sm, justifyContent: "center", backgroundColor: pressed ? palette.navSelected : "transparent" })}
      >
        <AText variant="label" weight="semibold" color={palette.accentText}>
          {t`Update`}
        </AText>
      </PressScale>
    </View>
  );
}

type AppClient = ReturnType<typeof useClient>;

/*
 * The Shield's tick is an argument, not a bare `void tick` read: the React
 * Compiler drops that, and the count would never follow the Spam folder.
 */

/** A request in the Spam folder never shows as unread (proposal 0026) */
function unreadCount(client: AppClient, ids: string[], tick: number): number {
  if (tick < 0) return 0;
  return ids.filter((id) => {
    const channel = client.channels.get(id);
    return !!channel?.unread && !isSpamNow(client, channel);
  }).length;
}

function mentionsCount(client: AppClient, tick: number): number {
  if (tick < 0) return 0;
  let count = 0;
  for (const channel of client.channels.values()) if (!isSpamNow(client, channel)) count += channel.mentions?.size ?? 0;
  for (const user of client.users.values()) if (user.relationship === "Incoming" && !isSpamFriendNow(client, user.id)) count++;
  return count;
}

/** Conversations with something new (Messages badge) */
function useMessagesBadge() {
  const client = useClient();
  const ids = useConversationIds();
  const tick = useShieldTick();
  return useSolid(useCallback(() => unreadCount(client, ids, tick), [client, ids, tick]));
}

/**
 * Mentions in every channel plus incoming friend requests (Mentions badge);
 * nothing in the Spam folder counts (proposal 0026)
 */
export function useMentionsBadge() {
  const client = useClient();
  const tick = useShieldTick();
  return useSolid(useCallback(() => mentionsCount(client, tick), [client, tick]));
}

/**
 * The floating tab bar (web: PhoneTabs): the round "You" picture, then a
 * capsule with Servers, Messages, Friends and Mentions (Discover only where
 * the phone has it, K44). The open tab is a
 * pill with its name. Steps aside while the keyboard is open.
 */
export function PhoneTabs({ current, onYou }: { current: Tab; onYou: () => void }) {
  const insets = useSafeAreaInsets();
  const { t } = useLingui();
  const { palette } = useTheme();
  const self = useSelf();
  const serverIds = useServerIds();
  const messages = useMessagesBadge();
  const mentions = useMentionsBadge();
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const wide = useWide();
  // a phone on its side (Apple's compact tab bar): a lower bar, closer to the edge, more page in view
  const short = useWindowDimensions().height < 500;
  if (keyboard || wide) return null;
  const bar = short ? 48 : 56;

  // tabs replace each other (no history, a cross-fade: see transitions.ts);
  // a tap on the open tab scrolls its list to the top
  const go = (tab: Tab, open: () => void) => () => {
    if (tab === current) scrollTabToTop(tab);
    else open();
  };
  const openServers = () => {
    const id = lastServer.get() ?? serverIds[0];
    if (id) router.replace({ pathname: "/server/[id]", params: { id } });
    else router.push("/add-server");
  };

  return (
    <ChromeScale>
      <UpdateRow />
      <View
        accessibilityRole="tablist"
        accessibilityLabel={t`Main navigation`}
        style={{
          position: "absolute",
          start: 8 + insets.left,
          end: 12 + insets.right,
          bottom: (short ? 4 : 8) + insets.bottom,
          minHeight: bar,
          flexDirection: "row",
          alignItems: "center",
          gap: 16,
        }}
      >
        <PressScale
          testID="tab-you"
          accessibilityRole="button"
          accessibilityLabel={t`You`}
          onPress={onYou}
          style={{
            width: bar,
            height: bar,
            borderRadius: radius.sheet,
            backgroundColor: palette.barFill,
            // the desktop dock's edge
            borderWidth: 1,
            borderColor: palette.dockBorder,
            alignItems: "center",
            justifyContent: "center",
            shadowColor: palette.shadow,
            ...SHADOW,
          }}
        >
          <UserAvatar user={self} size={short ? 36 : 44} />
        </PressScale>
        <View
          style={{
            flex: 1,
            minHeight: bar,
            paddingHorizontal: 6,
            borderRadius: radius.sheet,
            backgroundColor: palette.barFill,
            // the desktop dock's edge
            borderWidth: 1,
            borderColor: palette.dockBorder,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            shadowColor: palette.shadow,
            ...SHADOW,
          }}
        >
          <TabButton testID="tab-servers" icon="squares-four" label={t`Servers`} active={current === "servers"} onPress={go("servers", openServers)} />
          <TabButton
            testID="tab-messages"
            icon="chat-circle"
            label={t`Messages`}
            active={current === "messages"}
            badge={messages}
            onPress={go("messages", () => router.replace("/home"))}
          />
          {/* the desktop's main page; incoming requests count on Mentions, never twice */}
          <TabButton testID="tab-friends" icon="users" label={t`Friends`} active={current === "friends"} onPress={go("friends", () => router.replace("/friends"))} />
          {ON_PHONE.discover ? <TabButton testID="tab-discover" icon="compass" label={t`Discover`} active={current === "discover"} onPress={go("discover", () => router.replace("/discover"))} /> : null}
          <TabButton
            testID="tab-mentions"
            icon="at"
            label={t`Mentions`}
            active={current === "mentions"}
            badge={mentions}
            onPress={go("mentions", () => router.replace("/notifications"))}
          />
        </View>
      </View>
    </ChromeScale>
  );
}
