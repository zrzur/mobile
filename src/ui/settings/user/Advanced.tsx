import { useLingui } from "@lingui/react/macro";

import { RowGroup } from "@/ui/app/parts";
import type { IconName } from "@/ui/Icon";

import { ControlRow, SettingsPage, SettingsSection, Toggle } from "../parts";
import { type AdvancedPrefs, setAdvancedPrefs, useAdvancedPrefs } from "./advancedPrefs";

/**
 * Advanced (web user/Advanced.tsx): Display and Developer tools. The web's
 * Extensions section (plugins, experiments) is not on the phone.
 */
export function AdvancedPage() {
  const { t } = useLingui();
  const prefs = useAdvancedPrefs();

  const row = (key: Exclude<keyof AdvancedPrefs, "messageSize">, icon: IconName, title: string, description: string, first?: boolean) => (
    <ControlRow
      first={first}
      icon={icon}
      title={title}
      description={description}
      control={<Toggle label={title} value={prefs[key]} onChange={(on) => setAdvancedPrefs({ [key]: on })} testID={`advanced-${key}`} />}
    />
  );

  return (
    <SettingsPage title={t`Advanced`} testID="user-advanced">
      <SettingsSection title={t`Display`}>
        <RowGroup>
          {row("compactMode", "list-bullets", t`Compact mode`, t`Fit more messages on screen with tighter spacing.`, true)}
          {row("profileEffects", "sparkle", t`Show profile effects`, t`Play the short effects people add to their profiles. They never play with reduced motion on.`)}
          {row("nameStyles", "text-aa", t`Show name styles`, t`Fonts, colours and effects people chose for their names. Off shows every name plain.`)}
        </RowGroup>
      </SettingsSection>
      <SettingsSection title={t`Developer tools`}>
        <RowGroup>{row("copyId", "copy", t`Show “Copy ID” in context menus`, t`Copy the ID of a user, message, channel or server.`, true)}</RowGroup>
      </SettingsSection>
    </SettingsPage>
  );
}
