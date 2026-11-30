import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect } from "react";

import { useClient } from "@/client/ClientProvider";
import { useServer } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useWide } from "@/ui/app/useWide";
import { ScreenLoading } from "@/ui/settings/server/controls";
import { ServerSectionContent, ServerSettingsPanes } from "@/ui/settings/server/ServerSettingsPanes";

/** One server-settings page (wide: the section list beside it) */
export default function ServerSection() {
  const { id, section } = useLocalSearchParams<{ id: string; section: string }>();
  const client = useClient();
  const server = useServer(id);
  const wide = useWide();
  const ready = useSolid(useCallback(() => client.ready(), [client]));
  useEffect(() => {
    if (ready && !server) router.back();
  }, [ready, server]);
  if (!server) return <ScreenLoading />;
  // wide: a pick from the list beside the page swaps it in place (no history piles up)
  if (wide) return <ServerSettingsPanes server={server} section={section} onPick={(next) => router.setParams({ section: next })} />;
  return <ServerSectionContent server={server} section={section} />;
}
