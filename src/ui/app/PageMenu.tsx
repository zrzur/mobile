/**
 * A full page's own menu in the side panel (web: Discover's and Designs'
 * section sidebar where the channel list is). Drawn like the channel list:
 * the 56 px header with its hairline, small muted group titles, 36 px rows
 * in 44 px tap boxes, the open one filled with the accent mark at its start.
 */
import { ScrollView, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

import { Icon, type IconName } from "../Icon";
import { haptics } from "../kit/haptics";
import { PressableRow } from "../kit/Press";
import { AText } from "../kit/Text";

export type PageMenuRow = { id: string; icon: IconName; label: string; selected: boolean; onPress: () => void; testID?: string };
export type PageMenuGroup = { title?: string; rows: PageMenuRow[] };

function Row({ row }: { row: PageMenuRow }) {
  const { palette } = useTheme();
  return (
    <PressableRow
      highlight="transparent"
      hover="transparent"
      testID={row.testID}
      accessibilityRole="button"
      accessibilityLabel={row.label}
      accessibilityState={{ selected: row.selected }}
      onPress={() => {
        if (!row.selected) haptics.selection();
        row.onPress();
      }}
      style={{ marginHorizontal: 8, minHeight: 44, paddingVertical: 4 }}
    >
      {({ pressed, hovered }) => (
        <View
          style={{
            minHeight: 36,
            borderRadius: radius.md,
            paddingStart: 14,
            paddingEnd: 8,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            backgroundColor: row.selected ? palette.navSelected : pressed || hovered ? palette.navHover : "transparent",
          }}
        >
          {row.selected ? <View style={{ position: "absolute", start: 2, width: 3, height: 16, borderRadius: radius.full, backgroundColor: palette.accent }} /> : null}
          <Icon name={row.icon} size="lg" color={row.selected ? palette.iconHover : palette.iconMuted} />
          <AText variant="bodyTight" weight={row.selected ? "semibold" : "medium"} color={row.selected ? palette.fg : palette.fg2} numberOfLines={1} style={{ flex: 1 }}>
            {row.label}
          </AText>
        </View>
      )}
    </PressableRow>
  );
}

export function PageMenu({ title, groups, testID }: { title: string; groups: PageMenuGroup[]; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View style={{ flex: 1 }} testID={testID}>
      <View style={{ height: 56, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: palette.borderSubtle }}>
        <AText variant="bodyTight" weight="semibold" color={palette.header} numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </AText>
      </View>
      <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}>
        {groups.map((group, i) => (
          <View key={group.title ?? i} style={{ paddingTop: i ? 8 : 0 }}>
            {group.title ? (
              <View style={{ minHeight: 36, paddingStart: 16, paddingEnd: 8, justifyContent: "center", paddingTop: 4 }}>
                <AText variant="caption" weight="semibold" color={palette.muted} numberOfLines={1} accessibilityRole="header">
                  {group.title}
                </AText>
              </View>
            ) : null}
            {group.rows.map((row) => (
              <Row key={row.id} row={row} />
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
