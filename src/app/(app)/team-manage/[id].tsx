import { useLocalSearchParams } from "expo-router";

import { TeamManageScreen } from "@/ui/teams/TeamManageScreen";

/** Members, invites and applications, for the captain and co-captains (web: /team/:team/manage) */
export default function TeamManage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TeamManageScreen teamId={id} />;
}
