import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { ScreenHeader } from "@/ui/app/parts";
import { AText } from "@/ui/auth/parts";
import { BadgeMark } from "@/ui/profile/parts";
import { SUBSCRIPTIONS_ON_PHONE } from "@/ui/settings/user/billing";
import { type BadgeHow, useBadgeText } from "@/ui/settings/user/profile-badge-text";
import { Pill } from "@/ui/settings/user/profile-parts";

import { type CatalogueBadge, criteriaChanged, shownSections } from "./guide";
import { useBadgeGuide } from "./useBadgeGuide";

/** A bulleted line (web: a list item with a disc) */
function Bullet({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <AText variant="body" color={palette.fg2}>
        •
      </AText>
      <AText variant="body" color={palette.fg} style={{ flex: 1 }}>
        {children}
      </AText>
    </View>
  );
}

/**
 * Zrzur badges (web: /badges, BadgeGuide): every badge given out today, its
 * art, what it means, how it is earned and the published criteria. Name,
 * meaning and the "how it is earned" line are the ones the app shows
 * everywhere (useBadgeText); this page adds the details below them.
 */
export function BadgeGuideScreen() {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const text = useBadgeText();
  const guide = useBadgeGuide();
  const [catalogue, setCatalogue] = useState<CatalogueBadge[]>();

  useEffect(() => {
    let live = true;
    // the live catalogue only takes out what was retired since; without it the text decides
    client.api.raw<CatalogueBadge[]>("get", "/badges/catalogue").then(
      (list) => live && setCatalogue(list),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [client]);

  const how = (value: BadgeHow) => ({ automatic: t`Automatic`, application: t`By application`, team: t`Given by the team`, none: t`Not obtainable` })[value];
  const sections = shownSections(guide.sections, catalogue, SUBSCRIPTIONS_ON_PHONE);
  const box = { padding: 16, borderRadius: radius.lg, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.borderSubtle } as const;

  return (
    <SafeAreaView testID="badge-guide" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <AText variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {t`Zrzur badges`}
        </AText>
      </ScreenHeader>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 24 }}>
        <View style={{ gap: 8 }}>
          <AText variant="title" weight="bold" color={palette.header} accessibilityRole="header">
            {t`Zrzur badges`}
          </AText>
          <AText variant="bodyLarge" color={palette.fg2}>
            {t`What each badge means and how it is earned.`}
          </AText>
        </View>

        <View style={[box, { gap: 12 }]}>
          <AText variant="subheading" weight="semibold" color={palette.header} accessibilityRole="header">
            {t`Rules for every badge`}
          </AText>
          <View accessibilityRole="list" style={{ gap: 8 }}>
            {guide.rules.map((rule) => (
              <Bullet key={rule}>{rule}</Bullet>
            ))}
          </View>
          <AText variant="small" color={palette.fg2}>
            {t`Where a badge is by application, you apply in Settings → Badges when applications are open.`}
          </AText>
        </View>

        {sections.map((section) => (
          <View key={section.id} style={{ gap: 12 }}>
            <AText variant="subheading" weight="semibold" color={palette.header} accessibilityRole="header">
              {section.title}
            </AText>
            <View accessibilityRole="list" style={{ gap: 12 }}>
              {section.entries.map((entry) => {
                const badge = text(entry.id);
                return (
                  <View key={entry.id} testID={`guide-badge-${entry.id}`} style={[box, { flexDirection: "row", gap: 12, alignItems: "flex-start" }]}>
                    <View style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}>
                      <BadgeMark id={entry.id} size={48} />
                    </View>
                    <View style={{ flex: 1, gap: 6 }}>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                        <AText variant="bodyLarge" weight="semibold" color={palette.fg} accessibilityRole="header">
                          {entry.name ?? badge.name}
                        </AText>
                        <Pill label={how(badge.how)} tone={badge.how === "automatic" ? "success" : badge.how === "application" ? "accent" : "neutral"} />
                      </View>
                      {badge.description ? (
                        <AText variant="body" color={palette.fg2}>
                          {badge.description}
                        </AText>
                      ) : null}
                      <View accessibilityLabel={t`What it takes`} style={{ gap: 4 }}>
                        {[badge.earn, ...entry.details].filter(Boolean).map((line) => (
                          <Bullet key={line}>{line}</Bullet>
                        ))}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        <View style={{ gap: 4 }}>
          <AText variant="small" color={palette.fg2}>
            {t`Retired badges are not listed here; people who have one keep it.`}
          </AText>
          <AText variant="small" color={palette.fg2}>
            {/* a call, not a name: the same message as the web's ({0}) */}
            {t`Criteria last changed on ${criteriaChanged(i18n.locale)}.`}
          </AText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
