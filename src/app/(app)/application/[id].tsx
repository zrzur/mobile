import { useLocalSearchParams } from "expo-router";

import { ApplicationScreen } from "@/ui/applications/ApplicationScreen";

/** One application; `server` is the server id */
export default function Application() {
  const { id, server } = useLocalSearchParams<{ id: string; server: string }>();
  return <ApplicationScreen serverId={server} applicationId={id} />;
}
