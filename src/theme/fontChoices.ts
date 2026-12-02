/**
 * Interface and code fonts for Appearance → Fonts (web:
 * components/ui/themes/fonts.ts, FONTS and MONOSPACE_FONTS). Pure data and
 * functions, no React Native, so it can be unit tested.
 *
 * The defaults are bundled: IBM Plex Sans (with IBM Plex Sans Arabic, see
 * fonts.ts) and the device's own monospace font. Every other font is
 * downloaded only when chosen, as TTF files from jsDelivr's copy of the
 * `@expo-google-fonts/<font>` npm package (OpenDyslexic: the `open-dyslexic`
 * package). Versions are pinned; each URL was checked to answer 200.
 */

/** The weights the app draws with (fonts.ts Weight) as CSS numbers */
export const WEIGHTS = { regular: 400, medium: 500, semibold: 600, bold: 700 } as const;
export type FontWeight = keyof typeof WEIGHTS;

const WEIGHT_NAMES: Record<number, string> = { 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold" };

export type FontChoice = {
  /** the web's key (saved in the prefs, so a web name keeps working) */
  id: string;
  /** the name shown in the list */
  label: string;
  /** the weights the package has among 400–700 (missing ones fall back, see nearestWeight) */
  weights: number[];
  /** where the files are; undefined for the bundled default */
  source?: { pkg: string; version: string; prefix: string } | { dyslexic: true };
};

/** @expo-google-fonts/<pkg>@<version>, files <prefix>_<weight><Name>.ttf */
const google = (id: string, pkg: string, version: string, prefix: string, weights = [400, 500, 600, 700], label = id): FontChoice => ({
  id,
  label,
  weights,
  source: { pkg, version, prefix },
});

export const DEFAULT_FONT = "IBM Plex Sans Variable";
/** The phone's code font by default: the device's monospace (web: IBM Plex Mono, offered below) */
export const DEFAULT_MONO_FONT = "system";

/**
 * Interface fonts: the default first, then the web's list in its order
 * (FONT_KEYS, sorted). The web's variable faces load as static ones here,
 * so their names drop "Variable".
 */
export const INTERFACE_FONTS: FontChoice[] = [
  { id: DEFAULT_FONT, label: "IBM Plex Sans", weights: [400, 500, 600, 700] },
  google("Atkinson Hyperlegible", "atkinson-hyperlegible", "0.4.1", "AtkinsonHyperlegible", [400, 700]),
  google("Bitter", "bitter", "0.4.2", "Bitter"),
  google("Comic Neue", "comic-neue", "0.4.1", "ComicNeue", [400, 700]),
  google("DM Sans", "dm-sans", "0.4.2", "DMSans"),
  google("Figtree", "figtree", "0.4.1", "Figtree"),
  google("IBM Plex Serif", "ibm-plex-serif", "0.4.1", "IBMPlexSerif"),
  google("Inter", "inter", "0.4.2", "Inter"),
  google("Karla", "karla", "0.4.2", "Karla"),
  google("Lato", "lato", "0.4.1", "Lato", [400, 700]),
  google("Lexend", "lexend", "0.4.1", "Lexend"),
  google("Manrope", "manrope", "0.4.3", "Manrope"),
  google("Montserrat", "montserrat", "0.4.2", "Montserrat"),
  google("Noto Sans", "noto-sans", "0.4.2", "NotoSans"),
  google("Noto Sans Arabic", "noto-sans-arabic", "0.4.3", "NotoSansArabic"),
  google("Nunito", "nunito", "0.4.2", "Nunito"),
  google("Open Sans", "open-sans", "0.4.2", "OpenSans"),
  // not on Google Fonts: the open-dyslexic npm package has the TTFs (Bitstream Vera licence)
  { id: "OpenDyslexic", label: "OpenDyslexic", weights: [400, 700], source: { dyslexic: true } },
  google("Outfit", "outfit", "0.4.3", "Outfit"),
  google("Plus Jakarta Sans Variable", "plus-jakarta-sans", "0.4.2", "PlusJakartaSans", undefined, "Plus Jakarta Sans"),
  google("Poppins", "poppins", "0.4.1", "Poppins"),
  google("Raleway", "raleway", "0.4.2", "Raleway"),
  google("Roboto", "roboto", "0.4.3", "Roboto"),
  google("Rubik", "rubik", "0.4.2", "Rubik"),
  google("Source Sans 3", "source-sans-3", "0.4.2", "SourceSans3"),
  google("Ubuntu", "ubuntu", "0.4.1", "Ubuntu", [400, 500, 700]),
  google("Work Sans", "work-sans", "0.4.2", "WorkSans"),
];

/** Code fonts: the device's monospace first, then the web's list (MONOSPACE_FONT_KEYS, sorted); code is drawn in one weight */
export const MONO_FONTS: FontChoice[] = [
  { id: DEFAULT_MONO_FONT, label: "", weights: [400] },
  google("Fira Code", "fira-code", "0.4.1", "FiraCode", [400]),
  google("IBM Plex Mono", "ibm-plex-mono", "0.4.2", "IBMPlexMono", [400]),
  google("JetBrains Mono", "jetbrains-mono", "0.4.1", "JetBrainsMono", [400]),
  google("Roboto Mono", "roboto-mono", "0.4.2", "RobotoMono", [400]),
  google("Source Code Pro", "source-code-pro", "0.4.2", "SourceCodePro", [400]),
  google("Space Mono", "space-mono", "0.4.2", "SpaceMono", [400]),
  google("Ubuntu Mono", "ubuntu-mono", "0.4.1", "UbuntuMono", [400]),
];

export function findFont(list: FontChoice[], id: string | undefined): FontChoice | undefined {
  return list.find((f) => f.id === id);
}

/**
 * The weight to use when a font lacks the one asked for, as CSS picks it:
 * 400 tries 500 next, 500 tries 400; then lighter ones for 400–500 and
 * heavier ones above 500, then the other side.
 */
export function nearestWeight(available: number[], wanted: number): number {
  if (!available.length) return wanted;
  if (available.includes(wanted)) return wanted;
  const lighter = available.filter((w) => w < wanted).sort((a, b) => b - a);
  const heavier = available.filter((w) => w > wanted).sort((a, b) => a - b);
  if (wanted === 400 && available.includes(500)) return 500;
  if (wanted === 500 && available.includes(400)) return 400;
  const order = wanted <= 500 ? [...lighter, ...heavier] : [...heavier, ...lighter];
  return order[0];
}

/** The family name a font weight is registered under with expo-font (unique per font and weight) */
export function familyName(font: FontChoice, weight: number): string {
  return `ZrzurFont_${font.id.replace(/[^A-Za-z0-9]/g, "")}_${weight}`;
}

/** The TTF address of one weight; undefined for the bundled default */
export function fontUrl(font: FontChoice, weight: number): string | undefined {
  const source = font.source;
  if (!source) return undefined;
  if ("dyslexic" in source) return `https://cdn.jsdelivr.net/npm/open-dyslexic@1.0.3/ttf/OpenDyslexic-${weight >= 600 ? "Bold" : "Regular"}.ttf`;
  const name = `${weight}${WEIGHT_NAMES[weight]}`;
  return `https://cdn.jsdelivr.net/npm/@expo-google-fonts/${source.pkg}@${source.version}/${name}/${source.prefix}_${name}.ttf`;
}

/** Every file a font needs: one per weight it has (the app's four map onto them) */
export function fontFiles(font: FontChoice): Record<string, string> {
  const out: Record<string, string> = {};
  for (const w of font.weights) {
    const url = fontUrl(font, w);
    if (url) out[familyName(font, w)] = url;
  }
  return out;
}

/** The family to draw a weight with (after the nearest-weight fallback) */
export function familyFor(font: FontChoice, weight: FontWeight): string {
  return familyName(font, nearestWeight(font.weights, WEIGHTS[weight]));
}

export type FontPrefs = { interface: string; mono: string };
export const FONT_DEFAULTS: FontPrefs = { interface: DEFAULT_FONT, mono: DEFAULT_MONO_FONT };

/** Read the saved choice; unknown names (a font dropped from the list) fall back to the defaults */
export function parseFontPrefs(raw: string | null | undefined): FontPrefs {
  if (!raw) return FONT_DEFAULTS;
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof FontPrefs, unknown>>;
    return {
      interface: typeof v.interface === "string" && findFont(INTERFACE_FONTS, v.interface) ? v.interface : FONT_DEFAULTS.interface,
      mono: typeof v.mono === "string" && findFont(MONO_FONTS, v.mono) ? v.mono : FONT_DEFAULTS.mono,
    };
  } catch {
    return FONT_DEFAULTS;
  }
}
