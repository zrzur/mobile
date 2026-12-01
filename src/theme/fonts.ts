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

/** The font for a language: Plex Sans Arabic for Arabic (it has Latin too) */
export function fontFamily(locale: string, weight: Weight = "regular"): string {
  return (locale === "ar" ? ARABIC : LATIN)[weight];
}
