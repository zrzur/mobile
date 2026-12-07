import { useLocalSearchParams } from "expo-router";

import { TeamEditScreen } from "@/ui/teams/TeamCreateScreen";

/** Edit a team, for its captain (web: /team/:team/edit) */
export default function TeamEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TeamEditScreen teamId={id} />;
}
