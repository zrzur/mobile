import { useLocalSearchParams } from "expo-router";

import { MatchScreen } from "@/ui/tournaments/MatchScreen";

/** One match of a tournament; `server` and `tournament` name where it belongs */
export default function TournamentMatch() {
  const { id, server, tournament } = useLocalSearchParams<{ id: string; server: string; tournament: string }>();
  return <MatchScreen serverId={server} tournamentId={tournament} matchId={id} />;
}
