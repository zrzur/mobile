import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { useClient } from "@/client/ClientProvider";
import { useServer } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useWide } from "@/ui/app/useWide";
import { ScreenLoading } from "@/ui/settings/server/controls";
import { ServerSettingsList, ServerSettingsPanes, useServerSections } from "@/ui/settings/server/ServerSettingsPanes";
import type { SectionId } from "@/ui/settings/serverSections";
import { leaveSettings } from "@/ui/settings/shell";

/**
 * Server settings (web: ServerSettings). A phone shows the section list and
 * pushes a page; a wide window shows the list in the side panel and the
 * first page beside it, and a pick swaps the page in place.
 */
export default function ServerSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const client = useClient();
  const server = useServer(id);
  const wide = useWide();
  const sections = useServerSections(server);
  const [section, setSection] = useState<SectionId>();

  const ready = useSolid(useCallback(() => client.ready(), [client]));
  useEffect(() => {
    // the server was deleted or left while settings were open
    if (ready && !server) router.back();
  }, [ready, server]);

  // still connecting: a spinner, never "Nothing found" for an empty list
  if (!server) return <ScreenLoading />;
  if (wide) return <ServerSettingsPanes server={server} section={section} onPick={setSection} />;
  return (
    <ServerSettingsList
      server={server}
      sections={sections}
      onBack={leaveSettings}
      onOpen={(next) => router.push({ pathname: "/server-section/[id]/[section]", params: { id, section: next } })}
    />
  );
}
