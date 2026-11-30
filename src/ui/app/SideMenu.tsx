import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";

import { UserAvatar } from "../Avatar";
import { AText } from "../kit/Text";
import { Icon } from "../Icon";
import { PressScale } from "../kit/Press";
import { ConversationList } from "./ConversationList";
import { Rail } from "./Rail";
import { ServerSheet } from "../server/ServerSheet";
import { ServerFirstOpen } from "../onboarding/ServerFirstOpen";
import { ServerPanel } from "./ServerPanel";
import { YouSheet } from "./YouSheet";
import { radius } from "@/theme/tokens";
import { openFromMenu } from "./openFromMenu";
import { useSideMenuSlotNode } from "./sideMenuSlot";
import { RAIL_WIDTH, SIDEBAR_WIDTH } from "./useWide";

/** Tablets and wide windows get the web's desktop arrangement (menu beside the content) */
export { useWide } from "./useWide";

/** The account row at the bottom of the list (web: user panel) */
/** The account card's height and gap: the same as the message box (web --z-dock-height / --z-dock-gap) */
const DOCK_HEIGHT = 56;
const DOCK_GAP = 8;

function AccountRow({ onPress, compact }: { onPress: () => void; compact?: boolean }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const client = useClient();
  const self = useSolid(useCallback(() => (client.ready() ? client.user : undefined), [client]));
  const me = useFields(self, (u) => ({ name: u.displayName ?? u.username, username: u.username }));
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
    <PressScale
      testID="tab-you"
      accessibilityRole="button"
      accessibilityLabel={t`You`}
      scale={0.98}
      onPress={onPress}
      style={({ pressed, hovered }) => ({
        // web AccountBar: one card floating across the rail and the list, level with the message box
        // (the layout's safe area already ends above the home indicator, as the chat does)
        position: "absolute",
        start: DOCK_GAP,
        end: DOCK_GAP,
        bottom: DOCK_GAP,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: DOCK_HEIGHT,
        paddingVertical: 8,
        paddingStart: 8,
        paddingEnd: 6,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: palette.tonalBorder,
        backgroundColor: pressed || hovered ? palette.navSelected : palette.field,
        shadowColor: palette.shadow,
        shadowOpacity: 0.28,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
      })}
    >
      <UserAvatar user={self} size={36} showPresence />
      <View style={{ flex: 1 }}>
        <AText autoDir variant="label" weight="semibold" color={palette.fg} numberOfLines={1}>
          {me?.name ?? ""}
        </AText>
        <AText autoDir variant="caption" color={palette.muted} numberOfLines={1}>
          {me?.username ?? ""}
        </AText>
      </View>
      <Icon name="gear-six" size="lg" color={palette.iconMuted} />
    </PressScale>
  );
}

/**
 * The left side on a tablet (web desktop MainBar): the rail (with Discover
 * and Mentions under Home), the list panel (web --z-sidebar-width 260 px:
 * rounded where it meets the frame, hairlines on its frame-facing edges)
 * and the account card floating across both. The page opens beside it.
 * Full pages (Discover, Designs) keep only the rail, as on the web, and the
 * account card shrinks to the avatar on the rail.
 */
export function SideMenu({ serverId, fullPage }: { serverId?: string; fullPage?: boolean }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const [you, setYou] = useState(false);
  const [menu, setMenu] = useState(false);
  // a page's own menu (settings, Discover, Designs) takes the list's place
  const pageMenu = useSideMenuSlotNode();
  const panel = !fullPage || pageMenu != null;
  const extra = (icon: "compass" | "at", label: string, open: () => void, testID: string) => (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      scale={0.94}
      onPress={open}
      style={({ pressed, hovered }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.lg,
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "center",
        // web rail buttons: raised on hover, the selected fill while pressed
        backgroundColor: pressed || hovered ? palette.navSelected : palette.field,
      })}
    >
      <Icon name={icon} size="xxl" color={palette.iconNeutral} />
    </PressScale>
  );
  // the rail and the list end above the floating account card
  const dockRoom = DOCK_HEIGHT + DOCK_GAP * 2;
  return (
    <View style={{ width: panel ? RAIL_WIDTH + SIDEBAR_WIDTH : RAIL_WIDTH, flexDirection: "row" }}>
      <View style={{ width: RAIL_WIDTH, paddingBottom: panel ? dockRoom : 52 + DOCK_GAP * 2 }}>
        <View style={{ gap: 8, paddingTop: 12 }}>
          {extra("compass", t`Discover`, () => openFromMenu("/discover"), "tab-discover")}
          {extra("at", t`Mentions`, () => router.push("/notifications"), "tab-mentions")}
        </View>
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
