import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";

import { UserAvatar } from "../Avatar";
import { AText } from "../kit/Text";
import { Icon } from "../Icon";
import { ConversationList } from "./ConversationList";
import { Rail } from "./Rail";
import { ServerSheet } from "../server/ServerSheet";
import { ServerPanel } from "./ServerPanel";
import { YouSheet } from "./YouSheet";
import { radius } from "@/theme/tokens";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Tablets and wide windows get the web's desktop arrangement (menu beside the content) */
export { useWide } from "./useWide";

/** The account row at the bottom of the list (web: user panel) */
/** The account card's height and gap: the same as the message box (web --z-dock-height / --z-dock-gap) */
const DOCK_HEIGHT = 56;
const DOCK_GAP = 8;

function AccountRow({ onPress }: { onPress: () => void }) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useLingui();
  const client = useClient();
  const self = useSolid(useCallback(() => (client.ready() ? client.user : undefined), [client]));
  const me = useFields(self, (u) => ({ name: u.displayName ?? u.username, username: u.username }));
  return (
    <Pressable
      testID="tab-you"
      accessibilityRole="button"
      accessibilityLabel={t`You`}
      onPress={onPress}
      style={({ pressed }) => ({
        // web AccountBar: one card floating across the rail and the list, level with the message box
        position: "absolute",
        start: DOCK_GAP,
        end: DOCK_GAP,
        bottom: DOCK_GAP + insets.bottom,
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
        backgroundColor: pressed ? palette.navSelected : palette.field,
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
    </Pressable>
  );
}

/**
 * The left side on a tablet: the rail (with Discover and Notifications
 * under Home), the list panel and the account row. The page opens beside it.
 */
export function SideMenu({ serverId }: { serverId?: string }) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useLingui();
  const [you, setYou] = useState(false);
  const [menu, setMenu] = useState(false);
  const extra = (icon: "compass" | "at", label: string, path: "/discover" | "/notifications", testID: string) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push(path)}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.lg,
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "center",
        backgroundColor: pressed ? palette.navSelected : palette.field,
      })}
    >
      <Icon name={icon} size="xxl" color={palette.iconNeutral} />
    </Pressable>
  );
  return (
    <View style={{ width: 72 + 300, flexDirection: "row", borderEndWidth: 1, borderEndColor: palette.borderSubtle }}>
      {/* the rail and the list end above the floating account card */}
      <View style={{ width: 72, paddingBottom: DOCK_HEIGHT + DOCK_GAP * 2 + insets.bottom }}>
        <View style={{ gap: 8, paddingTop: 12 }}>
          {extra("compass", t`Discover`, "/discover", "tab-discover")}
          {extra("at", t`Mentions`, "/notifications", "tab-mentions")}
        </View>
        <View style={{ flex: 1 }}>
          <Rail selected={serverId} />
        </View>
      </View>
      <View style={{ flex: 1, paddingBottom: DOCK_HEIGHT + DOCK_GAP * 2 + insets.bottom }}>
        <View style={{ flex: 1 }}>
          {serverId ? (
            <ServerPanel
              serverId={serverId}
              onServerMenu={() => setMenu(true)}
              onInvite={() => router.push({ pathname: "/invite/[serverId]", params: { serverId } })}
            />
          ) : (
            <ConversationList onAddFriend={() => router.push("/friends?add=1")} onCreateGroup={() => router.push("/new-group")} />
          )}
        </View>
      </View>
      <AccountRow onPress={() => setYou(true)} />
      {serverId ? <ServerSheet serverId={serverId} visible={menu} onClose={() => setMenu(false)} /> : null}
      <YouSheet visible={you} onClose={() => setYou(false)} />
    </View>
  );
}
