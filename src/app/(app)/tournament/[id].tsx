import { useLocalSearchParams } from "expo-router";

import { TournamentScreen } from "@/ui/tournaments/TournamentScreen";

/** One tournament (web: /server/:server/tournaments/:tournament); `server` is the server id */
export default function Tournament() {
  const { id, server } = useLocalSearchParams<{ id: string; server: string }>();
  return <TournamentScreen serverId={server} tournamentId={id} />;
}
