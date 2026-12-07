import { useLingui } from "@lingui/react/macro";
import type { Server } from "@zrzur/sdk/solid";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";

import { useFields, useSelfId } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { foldSearch } from "@/ui/app/ConversationList";
import { SearchField } from "@/ui/app/parts";
import { useSideMenuSlot } from "@/ui/app/sideMenuSlot";
import { AText } from "@/ui/kit/Text";
import { Avatar } from "@/ui/Avatar";
import { useTournamentsAvailable } from "@/ui/tournaments/hooks";

import { type Section, type SectionId, serverSections } from "../serverSections";
import { SettingsShellProvider, leaveSettings, useSettingsShell } from "../shell";
import { AppsPage } from "./Apps";
import { AuditLogPage } from "./AuditLog";
import { BansPage } from "./Bans";
import { ChannelsPage } from "./Channels";
import { ListCategory, ListHead, ListRow, ListScreen } from "./controls";
import { EmojiPage } from "./Emoji";
import { InsightsPage } from "./Insights";
import { JoiningPage } from "./Joining";
import { MembersPage } from "./Members";
import { OverviewPage } from "./Overview";
import { RolesPage } from "./Roles";
import { SafetyPage } from "./Safety";
import { SoundboardPage } from "./Soundboard";
import { TournamentsSettingsPage } from "./TournamentsSettings";
import { WingsPage } from "./Wings";

/** One server-settings page by its id */
export function ServerSectionContent({ server, section }: { server: Server; section: string }) {
  switch (section) {
    case "overview":
      return <OverviewPage server={server} />;
    case "channels":
      return <ChannelsPage server={server} />;
    case "roles":
      return <RolesPage server={server} />;
    case "members":
      return <MembersPage server={server} />;
    case "bans":
      return <BansPage server={server} />;
    case "emoji":
      return <EmojiPage server={server} />;
    case "joining":
      return <JoiningPage server={server} />;
    case "safety":
      return <SafetyPage server={server} />;
    case "log":
      return <AuditLogPage server={server} />;
    case "insights":
      return <InsightsPage server={server} />;
    case "soundboard":
      return <SoundboardPage server={server} />;
    case "tournaments":
      return <TournamentsSettingsPage server={server} />;
    case "apps":
      return <AppsPage server={server} />;
    case "wings":
      return <WingsPage server={server} />;
    default:
      return <OverviewPage server={server} />;
  }
}

/** The pages this person may open, in web order (permissions can change while settings are open) */
export function useServerSections(server: Server | undefined): Section[] {
  const { i18n } = useLingui();
  const selfId = useSelfId();
  const tournaments = useTournamentsAvailable();
  const permissionKey = useSolid(useCallback(() => (server ? `${server.permission}|${server.ownerId}` : ""), [server]));
  return useMemo(
    () => (server ? serverSections(i18n, server, selfId, { tournaments }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [server, selfId, i18n.locale, permissionKey, tournaments],
  );
}

/**
 * The server settings list (web: ServerSettings sidebar): Back, the server
 * card, the search, the pages by category. In two panes `selected` is the
 * page shown beside it.
 */
export function ServerSettingsList({
  server,
  sections,
  onOpen,
  onBack,
  selected,
}: {
  server: Server;
  sections: Section[];
  onOpen: (section: SectionId) => void;
  onBack: () => void;
  selected?: string;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const head = useFields(server, (s) => ({ name: s.name, icon: s.iconURL }));
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = foldSearch(query.trim());
    return q ? sections.filter((s) => foldSearch(s.title).includes(q)) : sections;
  }, [sections, query]);
  const groups = useMemo(() => {
    const map = new Map<string, Section[]>();
    for (const s of shown) map.set(s.category, [...(map.get(s.category) ?? []), s]);
    return [...map.entries()];
  }, [shown]);
  const menu = selected !== undefined;
  return (
    <ListScreen testID="server-settings-list" menu={menu}>
      <ListHead backTestID="settings-close" onBack={onBack} leading={<Avatar url={head?.icon} name={head?.name} size={36} square />} name={head?.name ?? ""} sub={t`Server settings`} />
      <View style={{ paddingHorizontal: 2 }}>
        <View style={{ flexDirection: "row", minHeight: 44 }}>
          <SearchField value={query} onChange={setQuery} placeholder={t`Search settings`} testID="search-settings" />
        </View>
      </View>
      {groups.length === 0 ? (
        <AText variant="smallLoose" color={palette.muted} accessibilityRole="text" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 12 }}>
          {t`Nothing found`}
        </AText>
      ) : null}
      {groups.map(([category, list]) => (
        <ListCategory key={category} title={category}>
          {list.map((s, i) => (
            <ListRow key={s.id} first={i === 0} icon={s.icon} title={s.title} testID={`server-section-${s.id}`} selected={menu ? selected === s.id : undefined} onPress={() => onOpen(s.id)} />
          ))}
        </ListCategory>
      ))}
    </ListScreen>
  );
}

/**
 * Server settings in two panes (wide windows): the list in the side panel,
 * the page beside it (the first one the person may open when `section` is
 * missing or no longer allowed).
 */
export function ServerSettingsPanes({ server, section, onPick }: { server: Server; section?: string; onPick: (section: SectionId) => void }) {
  const sections = useServerSections(server);
  const { value, guard } = useSettingsShell();
  const shown = sections.find((s) => s.id === section)?.id ?? sections[0]?.id ?? "overview";
  useSideMenuSlot(<ServerSettingsList server={server} sections={sections} selected={shown} onBack={leaveSettings} onOpen={(id) => id !== shown && guard(() => onPick(id))} />, { cover: true });
  return (
    <SettingsShellProvider value={value}>
      <ServerSectionContent key={`${server.id}/${shown}`} server={server} section={shown} />
    </SettingsShellProvider>
  );
}
