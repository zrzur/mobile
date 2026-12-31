import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
} from "@expo-google-fonts/ibm-plex-sans";
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from "@expo-google-fonts/ibm-plex-sans-arabic";
import { Platform } from "react-native";

import { familyFor } from "./fontChoices";
import { interfaceFont, monoFont } from "./fontPrefs";

/**
 * IBM Plex Sans (Latin) and IBM Plex Sans Arabic, weights 400/500/600/700
 * (OFL). Android builds also embed these files (app.json, expo-font plugin)
 * as assets/fonts/<key>.ttf, so the family name is the key and useFonts
 * finds them loaded at once; iOS, Expo Go and the web load them at runtime.
 * Keep the keys equal to the file names.
 */
export const FONT_FILES = {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
};

export type Weight = "regular" | "medium" | "semibold" | "bold";

const LATIN: Record<Weight, string> = {
  regular: "IBMPlexSans_400Regular",
  medium: "IBMPlexSans_500Medium",
  semibold: "IBMPlexSans_600SemiBold",
  bold: "IBMPlexSans_700Bold",
};

const ARABIC: Record<Weight, string> = {
  regular: "IBMPlexSansArabic_400Regular",
  medium: "IBMPlexSansArabic_500Medium",
  semibold: "IBMPlexSansArabic_600SemiBold",
  bold: "IBMPlexSansArabic_700Bold",
};

/**
 * The font for a language: Plex Sans Arabic for Arabic (it has Latin too),
 * else the interface font chosen in Appearance once it is loaded (fontPrefs).
 * Arabic keeps its own face whatever is chosen (web: ARABIC_FONT), except
 * Noto Sans Arabic, which is an Arabic face itself.
 */
export function fontFamily(locale: string, weight: Weight = "regular"): string {
  const chosen = interfaceFont();
  if (locale === "ar") return chosen?.id === "Noto Sans Arabic" ? familyFor(chosen, weight) : ARABIC[weight];
  return chosen ? familyFor(chosen, weight) : LATIN[weight];
}

/** The device's monospace (iOS has no font named "monospace") */
const SYSTEM_MONO = Platform.select({ ios: "Menlo", default: "monospace" });

/** The code font (web: theme.monospaceFont): the chosen one once loaded, else the device's */
export function monoFamily(): string {
  const chosen = monoFont();
  return chosen ? familyFor(chosen, "regular") : SYSTEM_MONO;
}

/**
 * The line height text gets. IBM Plex Sans Arabic draws marks down to 0.6 of
 * the size below the baseline (the dots under ي, ج), deeper than a line of
 * 1.5 holds, and Android cuts what leaves the text's box: Arabic lines are at
 * least 1.72 × the size (the font's own full height) and 2 px over the scale.
 */
export function lineHeightFor(locale: string, line: number, size: number): number {
  return locale === "ar" ? Math.max(line + 2, Math.ceil(size * 1.72)) : line;
}
