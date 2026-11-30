import { Redirect } from "expo-router";

/**
 * The old "Edit profile" page. Every way in now leads to the full Profile
 * settings page (web settings › Profile), so a saved or linked address
 * still lands somewhere.
 */
export default function ProfileSettingsRedirect() {
  return <Redirect href={{ pathname: "/user-settings/[section]", params: { section: "profile" } }} />;
}
