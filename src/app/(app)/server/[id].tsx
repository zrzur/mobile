import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import Animated, { FadeIn } from "react-native-reanimated";

import { lastServer } from "@/ui/app/lastServer";
import { useReduceMotion } from "@/ui/kit/motion";
import { MenuScreen } from "@/ui/app/MenuScreen";
import { ServerPanel } from "@/ui/app/ServerPanel";
import { ServerFirstOpen } from "@/ui/onboarding/ServerFirstOpen";
import { ServerSheet } from "@/ui/server/ServerSheet";

/** A server's channels beside the rail */
export default function ServerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [menu, setMenu] = useState(false);
  const reduce = useReduceMotion();
  useEffect(() => {
    if (id) lastServer.set(id);
  }, [id]);
  return (
    <MenuScreen tab="servers" serverId={id}>
      {/* a new server's channels fade in over 150 ms; the rail and tab bar stay put (Rail.tsx) */}
      <Animated.View key={id} entering={reduce ? undefined : FadeIn.duration(150)} style={{ flex: 1 }}>
        <ServerPanel
          serverId={id}
          onServerMenu={() => setMenu(true)}
          onInvite={() => router.push({ pathname: "/invite/[serverId]", params: { serverId: id } })}
        />
      </Animated.View>
      <ServerSheet serverId={id} visible={menu} onClose={() => setMenu(false)} />
      {/* a tablet shows the welcome questions from its side menu (ui/app/SideMenu) */}
      <ServerFirstOpen serverId={id} />
    </MenuScreen>
  );
}
