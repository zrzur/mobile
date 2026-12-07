import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { Pressable, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { AText } from "@/ui/kit/Text";

import { type ShownTeam, useShownTeam } from "./store";

/** Open a team's page */
export function openTeam(id: string) {
  router.push({ pathname: "/team/[id]", params: { id } });
}

/**
 * The team tag beside a name ("[ZRZ] Maher"), as the bot label: 16 px high,
 * micro bold. The tag is Latin or Arabic capitals and digits and always
 * reads left to right, also inside Arabic. Pressing it opens the team.
 */
export function TeamTag({ userId, team, inert, testID }: { userId?: string; team?: ShownTeam; inert?: boolean; testID?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const live = useShownTeam(team ? undefined : userId);
  const shown = team ?? live;
  if (!shown?.tag) return null;
  const label = t`Team tag ${shown.tag}`;
  const body = (
    <AText
      variant="micro"
      weight="bold"
      color={shown.colour ?? palette.fg2}
      maxFontSizeMultiplier={1.2}
      // the tag reads left to right inside Arabic text
      style={{ writingDirection: "ltr", letterSpacing: 0.4 }}
    >
      {shown.tag}
    </AText>
  );
  const box = { height: 16, paddingHorizontal: 5, borderRadius: radius.xs, backgroundColor: palette.tonal, justifyContent: "center" as const, flexShrink: 0 };
  if (inert)
    return (
      <View testID={testID ?? `team-tag-${shown.id}`} accessible accessibilityLabel={label} style={box}>
        {body}
      </View>
    );
  return (
    <Pressable
      testID={testID ?? `team-tag-${shown.id}`}
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => openTeam(shown.id)}
      hitSlop={8}
      style={({ pressed }) => [box, { opacity: pressed ? 0.7 : 1 }]}
    >
      {body}
    </Pressable>
  );
}
