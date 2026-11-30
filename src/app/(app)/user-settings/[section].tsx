import { router, useLocalSearchParams } from "expo-router";

import { useWide } from "@/ui/app/useWide";
import { UserSectionContent, UserSettingsPanes } from "@/ui/settings/UserSettingsPanes";

/** One user-settings page (web: UserSettings on a phone: list, then a page; wide: the list beside it) */
export default function UserSettingsSection() {
  const { section, tab } = useLocalSearchParams<{ section: string; tab?: string }>();
  const wide = useWide();
  // wide: a pick from the list beside the page swaps it in place (no history piles up)
  if (wide) return <UserSettingsPanes section={section ?? "account"} tab={tab} onPick={(next) => router.setParams({ section: next, tab: undefined })} />;
  return <UserSectionContent section={section} tab={tab} />;
}
