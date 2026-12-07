import { useLocalSearchParams } from "expo-router";

import { TeamScreen } from "@/ui/teams/TeamScreen";

/** One team (web: /team/:team) */
export default function Team() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TeamScreen teamId={id} />;
}
