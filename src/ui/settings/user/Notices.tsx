import { useLingui } from "@lingui/react/macro";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/auth/parts";

import { SettingsPage, SettingsSection } from "../parts";
import { PACKAGE_LICENSES, noticeParagraphs } from "./thirdPartyNotices";

/**
 * Third-party notices (web: THIRD-PARTY-NOTICES.txt, opened from the last
 * card of the settings list). The phone shows its own NOTICE file and the
 * licence of every package it ships, as readable text instead of a file.
 */
export function NoticesPage() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const paragraphs = noticeParagraphs();

  return (
    <SettingsPage title={t`Third-party notices`} testID="user-notices">
      <SettingsSection title={t`Notices`}>
        <View style={{ gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: palette.field }} testID="notices-text">
          {paragraphs.map((p, i) => (
            <AText key={i} variant="smallLoose" color={i === 0 ? palette.fg : palette.fg2} weight={i === 0 ? "semibold" : "regular"} selectable>
              {p}
            </AText>
          ))}
        </View>
      </SettingsSection>
      <SettingsSection title={t`Packages`}>
        <View style={{ borderRadius: radius.lg, backgroundColor: palette.field, overflow: "hidden" }} testID="notices-packages">
          {PACKAGE_LICENSES.map((pkg, i) => (
            <View
              key={pkg.name}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                minHeight: 44,
                paddingVertical: 10,
                paddingHorizontal: 16,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: palette.borderSubtle,
              }}
            >
              <AText variant="label" color={palette.fg} style={{ flex: 1, writingDirection: "ltr" }} selectable>
                {pkg.name}
              </AText>
              <AText variant="small" color={palette.muted} style={{ writingDirection: "ltr" }}>
                {pkg.license}
              </AText>
            </View>
          ))}
        </View>
      </SettingsSection>
    </SettingsPage>
  );
}
