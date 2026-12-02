/**
 * A small status pill beside a title ("Enabled", "Not set up", "Beta"): a
 * coloured dot and the word on a light tint of the same colour, 20 px high.
 * The one pill of the app; the settings' Pill and StatusPill are this.
 */
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";

import { AText } from "./Text";

export type PillTone = "neutral" | "success" | "accent" | "warning" | "danger";

/** A colour as rgba at `alpha` (#rgb / #rrggbb; other forms are returned as they are) */
export function tintOf(colour: string, alpha: number): string {
  const hex = colour.replace("#", "");
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return colour;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function Pill({ label, tone = "neutral", dot = true, testID }: { label: string; tone?: PillTone; dot?: boolean; testID?: string }) {
  const { palette } = useTheme();
  const colour =
    tone === "success" ? palette.onlineText : tone === "accent" ? palette.accentText : tone === "warning" ? palette.warningText : tone === "danger" ? palette.danger : palette.fg;
  return (
    <View
      testID={testID}
      style={{ height: 20, paddingHorizontal: 8, borderRadius: radius.full, backgroundColor: tintOf(colour, tone === "neutral" ? 0.07 : 0.12), alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6 }}
    >
      {dot ? <View style={{ width: 6, height: 6, borderRadius: radius.full, backgroundColor: colour }} /> : null}
      <AText variant="caption" weight="semibold" color={colour} maxFontSizeMultiplier={1.3}>
        {label}
      </AText>
    </View>
  );
}
