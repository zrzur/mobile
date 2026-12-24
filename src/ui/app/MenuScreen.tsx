import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useLingui } from "@lingui/react/macro";

import { useServer } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { channelRoute } from "@/ui/forum/channelRoute";

import { AText } from "@/ui/kit/Text";
import { Logo } from "../Logo";

import { lastOpened } from "./lastServer";
import { openFromMenu } from "./openFromMenu";
import { serverLanding } from "./serverLanding";

import { PhoneTabs, type Tab } from "./PhoneTabs";
import { Rail } from "./Rail";
import { useWide } from "./useWide";
import { YouSheet } from "./YouSheet";
import { radius } from "@/theme/tokens";

/**
 * The menu side of the phone layout (web: MainBar): the server rail, the
 * list panel (Messages or a server's channels) and the floating tab bar.
 */
export function MenuScreen({ serverId, tab, children }: { serverId?: string; tab: Tab; children: ReactNode }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const wide = useWide();
  const [you, setYou] = useState(false);
  const server = useServer(wide ? serverId : undefined);
  const ready = !!server;
  useEffect(() => {
    // a tablet: a server opens on the channel left there, else its first text channel (desktop), not an empty pane
    if (!wide || !serverId || !server) return;
    const categories = server.orderedChannels;
    const id = serverLanding(categories, lastOpened.get(serverId));
    const channel = id ? categories.flatMap((c) => c.channels).find((c) => c?.id === id) : undefined;
    if (!channel) return;
    lastOpened.set(serverId, channel.id);
    openFromMenu(channelRoute({ id: channel.id, isForum: channel.isForum, isThread: channel.isThread }));
    // once per server: the channel list changing later must not pull the page away
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wide, serverId, ready]);
  if (wide) {
    // tablets: the menu sits on the left already (SideMenu)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 }}>
        <Logo size={72} color={palette.muted} />
        <AText variant="body" color={palette.muted} style={{ alignSelf: "stretch", textAlign: "center" }}>
          {t`Pick a conversation or a channel.`}
        </AText>
      </View>
    );
  }
  // the tab bar floats over the list, measured from the real bottom edge plus the
  // system bar (Android's three buttons, the iPhone home line): an absolute view
  // ignores the SafeAreaView's padding, and it sat under Samsung's buttons.
  // The server rail belongs to the Servers tab only: Messages is the list alone,
  // full width (the tab bar already reaches every server)
  const rail = tab === "servers";
  // as the desktop: the rail's darker strip runs behind the channel panel's rounded corner
  const back = rail ? palette.rail : palette.frame;
  return (
    <View style={{ flex: 1, backgroundColor: back }}>
    <SafeAreaView style={{ flex: 1, backgroundColor: back }} edges={["top", "left", "right", "bottom"]}>
      <View style={{ flex: 1, flexDirection: "row" }}>
        {rail ? <Rail selected={serverId} /> : null}
        <View
          style={
            rail
              ? {
                  flex: 1,
                  marginTop: 8,
                  borderTopStartRadius: radius.md,
                  borderTopWidth: 1,
                  borderStartWidth: 1,
                  borderColor: palette.borderSubtle,
                  backgroundColor: palette.frame,
                  overflow: "hidden",
                }
              : { flex: 1, overflow: "hidden" }
          }
        >
          {children}
        </View>
      </View>
    </SafeAreaView>
      <PhoneTabs current={tab} onYou={() => setYou(true)} />
      <YouSheet visible={you} onClose={() => setYou(false)} />
    </View>
  );
}
