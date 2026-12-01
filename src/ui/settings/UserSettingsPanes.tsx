import { useSideMenuSlot } from "@/ui/app/sideMenuSlot";

import { SettingsShellProvider, leaveSettings, useSettingsShell } from "./shell";
import { AccountPage } from "./user/Account";
import { ActivityPage } from "./user/Activity";
import { AdvancedPage } from "./user/Advanced";
import { AppearancePage } from "./user/Appearance";
import { ConnectedAppsPage } from "./user/ConnectedApps";
import { ConnectionsPage } from "./user/Connections";
import { FeatherPage } from "./user/Feather";
import { FeedbackPage } from "./user/Feedback";
import { LanguagePage } from "./user/Language";
import { MyDataPage } from "./user/MyData";
import { NoticesPage } from "./user/Notices";
import { NotificationsPage } from "./user/Notifications";
import { PrivacyPage } from "./user/Privacy";
import { ProfilePage } from "./user/Profile";
import { SaveDataPage } from "./user/SaveData";
import { SessionsPage } from "./user/Sessions";
import { SupportPage } from "./user/Support";
import { VoicePage } from "./user/Voice";
import { UserSettingsList } from "./UserSettingsList";
import type { UserSectionId } from "./userSections";

/** One user-settings page by its id (web: UserSettings pages) */
export function UserSectionContent({ section, tab }: { section: string; tab?: string }) {
  switch (section) {
    case "account":
      return <AccountPage />;
    case "profile":
    case "badges":
      return <ProfilePage tab={section === "badges" || tab === "badges" ? "badges" : "profile"} />;
    case "privacy":
      return <PrivacyPage />;
    case "sessions":
      return <SessionsPage />;
    case "connections":
      return <ConnectionsPage />;
    case "activity":
      return <ActivityPage />;
    case "connected-apps":
      return <ConnectedAppsPage />;
    case "my-data":
      return <MyDataPage />;
    case "plus":
    case "subscriptions":
      return <FeatherPage />;
    case "support":
      return <SupportPage />;
    case "feedback":
    case "reports":
      return <FeedbackPage tab={section === "reports" ? "reports" : "feedback"} />;
    case "voice":
      return <VoicePage />;
    case "appearance":
      return <AppearancePage />;
    case "notifications":
      return <NotificationsPage />;
    case "data":
      return <SaveDataPage />;
    case "language":
      return <LanguagePage />;
    case "notices":
      return <NoticesPage />;
    case "advanced":
      return <AdvancedPage />;
    default:
      return <AccountPage />;
  }
}

/**
 * User settings in two panes (wide windows): the list in the side panel,
 * `section` beside it; a pick calls `onPick` (after "Discard" if the page
 * has unsaved changes).
 */
export function UserSettingsPanes({ section, tab, onPick }: { section: string; tab?: string; onPick: (section: UserSectionId) => void }) {
  const { value, guard } = useSettingsShell();
  useSideMenuSlot(<UserSettingsList selected={section} onBack={leaveSettings} onOpen={(id) => id !== section && guard(() => onPick(id))} />, { cover: true });
  return (
    <SettingsShellProvider value={value}>
      <UserSectionContent key={`${section}/${tab ?? ""}`} section={section} tab={tab} />
    </SettingsShellProvider>
  );
}
