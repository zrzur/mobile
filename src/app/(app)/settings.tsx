import { router } from "expo-router";
import { useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";

import { useTheme } from "@/theme/ThemeProvider";
import { useWide } from "@/ui/app/useWide";
import { leaveSettings } from "@/ui/settings/shell";
import { UserSettingsList } from "@/ui/settings/UserSettingsList";
import { UserSettingsPanes } from "@/ui/settings/UserSettingsPanes";
import type { UserSectionId } from "@/ui/settings/userSections";

/**
 * User settings (web: UserSettings). A phone shows the page list first and
 * pushes a page; a wide window shows the list in the side panel and My
 * account beside it, and a pick swaps the page in place.
 */
export default function Settings() {
  const { palette } = useTheme();
  const wide = useWide();
  const [section, setSection] = useState<UserSectionId>("account");
  if (wide) return <UserSettingsPanes section={section} onPick={setSection} />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <UserSettingsList onBack={leaveSettings} onOpen={(id) => router.push({ pathname: "/user-settings/[section]", params: { section: id } })} />
    </SafeAreaView>
  );
}
