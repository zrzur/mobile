import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChatToast } from "@/chat/ChatOverlays";

import { LobbyScreen } from "@/ui/lobby/LobbyScreen";

/** A server's lobby (web: /server/:server/lobby) */
export default function Lobby() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View style={{ flex: 1 }}>
      <LobbyScreen serverId={id} />
      <ChatToast bottomInset={insets.bottom} />
    </View>
  );
}
