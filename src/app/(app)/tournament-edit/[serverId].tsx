import { useLocalSearchParams } from "expo-router";

import { TournamentEditor } from "@/ui/tournaments/TournamentEditor";

/** Create a tournament, or edit one (`id`) */
export default function TournamentEdit() {
  const { serverId, id } = useLocalSearchParams<{ serverId: string; id?: string }>();
  return <TournamentEditor serverId={serverId} tournamentId={id || undefined} />;
}
