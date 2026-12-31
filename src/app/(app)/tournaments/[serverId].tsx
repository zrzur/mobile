import { useLocalSearchParams } from "expo-router";

import { TournamentsScreen } from "@/ui/tournaments/TournamentsScreen";

/** A server's tournaments (web: /server/:server/tournaments) */
export default function Tournaments() {
  const { serverId } = useLocalSearchParams<{ serverId: string }>();
  return <TournamentsScreen serverId={serverId} />;
}
