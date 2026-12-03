/**
 * Choosing one of a few, the same two ways everywhere:
 *
 *   Tabs       words in a row over a hairline; the open one is primary text
 *              with a 2 px accent line under it (web SettingsTabs)
 *   Segmented  equal choices in a soft field track; the chosen one is raised
 *              out of it (web Segmented: Dark | Light | System)
 *
 * Every tab and choice keeps a 44 px tap box and a light tick on change.
 */
import { Pressable, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

import { Icon, type IconName } from "../Icon";
import { haptics } from "./haptics";
import { AText } from "./Text";

export function Tabs<T extends string>({ label, value, tabs, onChange }: { label: string; value: T; tabs: { id: T; title: string }[]; onChange: (id: T) => void }) {
  const { palette } = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: "row", gap: 24, borderBottomWidth: 1, borderBottomColor: palette.borderSubtle }}>
      {tabs.map((tab) => {
        const on = tab.id === value;
        return (
          <Pressable
            key={tab.id}
            testID={`tab-${tab.id}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            onPress={() => {
              if (!on) haptics.selection();
              onChange(tab.id);
            }}
            style={{ minHeight: 44, minWidth: 44, justifyContent: "flex-end", marginBottom: -1 }}
          >
            {({ pressed }) => (
              <View style={{ paddingBottom: 8, borderBottomWidth: 2, borderBottomColor: on ? palette.accent : "transparent" }}>
                <AText variant="body" weight={on ? "semibold" : "medium"} color={on || pressed ? palette.fg : palette.muted} numberOfLines={1}>
                  {tab.title}
                </AText>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export type SegmentedOption<T extends string> = { value: T; label: string; icon?: IconName };

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  fit,
  testID,
}: {
  label: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** as wide as its words (a choice at the start of a form row), not the whole width */
  fit?: boolean;
  /** each choice is `${testID}-${value}` (default `segment-${value}`) */
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: "row",
        alignSelf: fit ? "flex-start" : "stretch",
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: palette.fieldBorder,
        backgroundColor: palette.field,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={testID ? `${testID}-${o.value}` : `segment-${o.value}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled: !!disabled }}
            aria-checked={on}
            disabled={disabled}
            onPress={() => {
              if (!on) haptics.selection();
              onChange(o.value);
            }}
            style={{ flex: fit ? undefined : 1, minHeight: 44, minWidth: 44, padding: 4 }}
          >
            {({ pressed }) => (
              // a 36 px face inside the 44 px tap box
              <View
                style={{
                  flex: 1,
                  minHeight: 36,
                  borderRadius: radius.row,
                  paddingHorizontal: fit ? 12 : 8,
                  flexDirection: "row",
                  gap: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: on ? palette.tonalBorder : "transparent",
                  backgroundColor: on ? palette.tonal : pressed ? palette.navHover : "transparent",
                }}
              >
                {o.icon ? <Icon name={o.icon} size="md" color={on ? palette.fg : palette.iconMuted} /> : null}
                <AText variant="label" weight={on ? "semibold" : "medium"} color={on ? palette.fg : palette.fg2} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {o.label}
                </AText>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
