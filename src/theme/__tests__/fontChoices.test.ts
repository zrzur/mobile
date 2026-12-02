import {
  DEFAULT_FONT,
  DEFAULT_MONO_FONT,
  FONT_DEFAULTS,
  INTERFACE_FONTS,
  MONO_FONTS,
  familyFor,
  familyName,
  findFont,
  fontFiles,
  fontUrl,
  nearestWeight,
  parseFontPrefs,
} from "../fontChoices";

// the web's lists (components/ui/themes/fonts.ts FONTS / MONOSPACE_FONTS)
const WEB_FONTS = [
  "Inter",
  "Open Sans",
  "OpenDyslexic",
  "Atkinson Hyperlegible",
  "Roboto",
  "Noto Sans",
  "Noto Sans Arabic",
  "Bitter",
  "Lato",
  "Lexend",
  "Montserrat",
  "Poppins",
  "Raleway",
  "Ubuntu",
  "Comic Neue",
  "IBM Plex Sans Variable",
  "IBM Plex Serif",
  "Plus Jakarta Sans Variable",
  "DM Sans",
  "Nunito",
  "Figtree",
  "Manrope",
  "Rubik",
  "Work Sans",
  "Source Sans 3",
  "Karla",
  "Outfit",
];
const WEB_MONO = ["JetBrains Mono", "Fira Code", "Roboto Mono", "Source Code Pro", "Space Mono", "Ubuntu Mono", "IBM Plex Mono"];

describe("font lists", () => {
  it("offer every web font, the default first and bundled", () => {
    expect(INTERFACE_FONTS[0].id).toBe(DEFAULT_FONT);
    expect(INTERFACE_FONTS[0].source).toBeUndefined();
    expect(INTERFACE_FONTS.map((f) => f.id).sort()).toEqual([...WEB_FONTS].sort());
    // after the default, the web's sorted order
    const rest = INTERFACE_FONTS.slice(1).map((f) => f.id);
    expect(rest).toEqual([...rest].sort());
  });

  it("offer every web code font after the device's own", () => {
    expect(MONO_FONTS[0].id).toBe(DEFAULT_MONO_FONT);
    expect(MONO_FONTS[0].source).toBeUndefined();
    expect(MONO_FONTS.slice(1).map((f) => f.id).sort()).toEqual([...WEB_MONO].sort());
  });

  it("have unique ids and family names", () => {
    const all = [...INTERFACE_FONTS, ...MONO_FONTS];
    expect(new Set(all.map((f) => f.id)).size).toBe(all.length);
    const families = all.flatMap((f) => f.weights.map((w) => familyName(f, w)));
    expect(new Set(families).size).toBe(families.length);
  });
});

describe("fontUrl", () => {
  it("points at the pinned @expo-google-fonts TTF on jsDelivr", () => {
    const inter = findFont(INTERFACE_FONTS, "Inter")!;
    expect(fontUrl(inter, 600)).toBe("https://cdn.jsdelivr.net/npm/@expo-google-fonts/inter@0.4.2/600SemiBold/Inter_600SemiBold.ttf");
    const plex = findFont(MONO_FONTS, "IBM Plex Mono")!;
    expect(fontUrl(plex, 400)).toBe("https://cdn.jsdelivr.net/npm/@expo-google-fonts/ibm-plex-mono@0.4.2/400Regular/IBMPlexMono_400Regular.ttf");
  });

  it("takes OpenDyslexic from the open-dyslexic package", () => {
    const font = findFont(INTERFACE_FONTS, "OpenDyslexic")!;
    expect(fontUrl(font, 400)).toBe("https://cdn.jsdelivr.net/npm/open-dyslexic@1.0.3/ttf/OpenDyslexic-Regular.ttf");
    expect(fontUrl(font, 700)).toBe("https://cdn.jsdelivr.net/npm/open-dyslexic@1.0.3/ttf/OpenDyslexic-Bold.ttf");
  });

  it("has no address for the bundled defaults", () => {
    expect(fontUrl(INTERFACE_FONTS[0], 400)).toBeUndefined();
    expect(fontFiles(MONO_FONTS[0])).toEqual({});
  });

  it("lists one file per weight a font has", () => {
    const lato = findFont(INTERFACE_FONTS, "Lato")!;
    expect(Object.keys(fontFiles(lato))).toEqual([familyName(lato, 400), familyName(lato, 700)]);
    for (const url of Object.values(fontFiles(lato))) expect(url).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/npm\/@expo-google-fonts\/lato@0\.4\.1\/\d00\w+\/Lato_\d00\w+\.ttf$/);
  });
});

describe("nearestWeight", () => {
  it("keeps a weight the font has", () => {
    expect(nearestWeight([400, 500, 600, 700], 600)).toBe(600);
  });

  it("falls back the way CSS does", () => {
    // 500 → 400 first; 600 → heavier first; 400 → 500 first
    expect(nearestWeight([400, 700], 500)).toBe(400);
    expect(nearestWeight([400, 700], 600)).toBe(700);
    expect(nearestWeight([400, 500, 700], 600)).toBe(700);
    expect(nearestWeight([500, 700], 400)).toBe(500);
    expect(nearestWeight([300, 700], 400)).toBe(300);
    expect(nearestWeight([400], 700)).toBe(400);
  });

  it("draws the app's four weights from what a font has", () => {
    const lato = findFont(INTERFACE_FONTS, "Lato")!;
    expect(familyFor(lato, "medium")).toBe(familyName(lato, 400));
    expect(familyFor(lato, "semibold")).toBe(familyName(lato, 700));
    const ubuntu = findFont(INTERFACE_FONTS, "Ubuntu")!;
    expect(familyFor(ubuntu, "semibold")).toBe(familyName(ubuntu, 700));
    expect(familyFor(ubuntu, "medium")).toBe(familyName(ubuntu, 500));
  });
});

describe("parseFontPrefs", () => {
  it("defaults when nothing or something broken is saved", () => {
    expect(parseFontPrefs(null)).toEqual(FONT_DEFAULTS);
    expect(parseFontPrefs("{")).toEqual(FONT_DEFAULTS);
    expect(parseFontPrefs("[]")).toEqual(FONT_DEFAULTS);
  });

  it("keeps known fonts and drops unknown ones", () => {
    expect(parseFontPrefs(JSON.stringify({ interface: "Inter", mono: "Fira Code" }))).toEqual({ interface: "Inter", mono: "Fira Code" });
    expect(parseFontPrefs(JSON.stringify({ interface: "Comic Sans MS", mono: 4 }))).toEqual(FONT_DEFAULTS);
  });
});
