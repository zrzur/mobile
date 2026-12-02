import { useLingui } from "@lingui/react/macro";
import { type ReactNode, useState } from "react";
import { type GestureResponderEvent, type LayoutChangeEvent, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/auth/parts";
import { Icon, type IconName } from "@/ui/Icon";

import { snap } from "./userPrefs";

import { radius } from "@/theme/tokens";
import { ListRow } from "@/ui/kit/ListRow";
import { Pill as KitPill } from "@/ui/kit/Pill";
import { Loading, LoadError } from "@/ui/kit/States";

/**
 * Small building blocks shared by the user settings pages written here
 * (Feather, Support, Feedback, Notifications, Appearance, Language, Save
 * data, Voice). They follow the phone look of src/ui/settings/parts.tsx.
 */

// the one look of tabs and segmented choices lives in the kit
export { Segmented, Tabs } from "@/ui/kit/Tabs";

/** A row with icon, title, description and a caret (or an external-link mark) */
export function NavRow({
  icon,
  title,
  description,
  onPress,
  first,
  external,
  danger,
  testID,
  aside,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  onPress: () => void;
  first?: boolean;
  external?: boolean;
  danger?: boolean;
  testID?: string;
  aside?: ReactNode;
}) {
  return <ListRow first={first} icon={icon} title={title} description={description} end={aside} chevron={external ? "external" : true} danger={danger} onPress={onPress} testID={testID} />;
}

/** A plain info row: icon + text, no control */
export function InfoRow({ icon, text, first }: { icon: IconName; text: string; first?: boolean }) {
  return <ListRow first={first} icon={icon} title={text} quiet alignTop />;
}

/** A small status pill */
export function Pill({ children, tone }: { children: string; tone?: "accent" | "ok" | "warn" | "danger" }) {
  return <KitPill label={children} tone={tone === "ok" ? "success" : tone === "warn" ? "warning" : (tone ?? "neutral")} />;
}

/** A row whose control sits under the text (segmented groups, sliders) */
export function StackRow({ icon, title, description, children, first }: { icon?: IconName; title: string; description?: string; children: ReactNode; first?: boolean }) {
  const { palette } = useTheme();
  return (
    <View style={{ gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: first ? 0 : 1, borderTopColor: palette.borderSubtle }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {icon ? (
          <View style={{ width: 24, alignItems: "center" }}>
            <Icon name={icon} size="lg" color={palette.iconNeutral} />
          </View>
        ) : null}
        <View style={{ flex: 1, gap: 2 }}>
          <AText variant="label" weight="medium" color={palette.fg}>
            {title}
          </AText>
          {description ? (
            <AText variant="small" color={palette.muted}>
              {description}
            </AText>
          ) : null}
        </View>
      </View>
      {children}
    </View>
  );
}

/**
 * A slider (role adjustable): drag or tap the track; screen readers use
 * increment / decrement. Built here because RN has no slider of its own.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  valueText,
  disabled,
  testID,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  valueText: string;
  disabled?: boolean;
  testID?: string;
}) {
  const { palette } = useTheme();
  const { i18n } = useLingui();
  const [width, setWidth] = useState(0);
  const rtl = i18n.locale === "ar";
  const ratio = max === min ? 0 : (value - min) / (max - min);
  const pick = (e: GestureResponderEvent) => {
    if (!width || disabled) return;
    const x = e.nativeEvent.locationX;
    const r = Math.min(1, Math.max(0, x / width));
    onChange(snap(min + (rtl ? 1 - r : r) * (max - min), min, max, step));
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, opacity: disabled ? 0.5 : 1 }}>
      <View
        testID={testID}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: valueText }}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          if (disabled) return;
          onChange(snap(value + (e.nativeEvent.actionName === "increment" ? step : -step), min, max, step));
        }}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderGrant={pick}
        onResponderMove={pick}
        style={{ flex: 1, height: 44, justifyContent: "center" }}
      >
        <View pointerEvents="none" style={{ height: 4, borderRadius: radius.full, backgroundColor: palette.borderStrong }}>
          <View style={{ position: "absolute", start: 0, top: 0, bottom: 0, width: `${ratio * 100}%`, borderRadius: radius.bar, backgroundColor: palette.accent }} />
        </View>
        <View
          pointerEvents="none"
          style={{ position: "absolute", start: `${ratio * 100}%`, marginStart: -12, width: 24, height: 24, borderRadius: radius.full, backgroundColor: palette.knob, borderWidth: 2, borderColor: palette.accent }}
        />
      </View>
      <AText variant="caption" weight="medium" color={palette.fg2} style={{ minWidth: 48, textAlign: "center", writingDirection: "ltr" }}>
        {valueText}
      </AText>
    </View>
  );
}

/** A spinner line, an error with Try again, or nothing */
export function LoadLine({ state, error, onRetry, loadingText }: { state: "loading" | "error" | "ready"; error?: string; onRetry: () => void; loadingText?: string }) {
  if (state === "ready") return null;
  if (state === "loading") return <Loading text={loadingText} />;
  return <LoadError text={error ?? ""} onRetry={onRetry} />;
}
