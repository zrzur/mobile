/**
 * The colour and effect of an author's name in a message (web
 * legacy/Username.tsx, legacy/roleInk.ts and profiles/userStyle.ts
 * nameStyle): a role colour first, else the person's own name colour, else
 * the text colour. The name effect (halo, edge, lifted) is drawn as React
 * Native's one text shadow, in the role colour or the person's own colour.
 * A gradient role cannot clip text without another native module, so its
 * first colour is used (the same colour the web draws its effect in).
 */
import type { TextStyle } from "react-native";

import { luminance } from "@/theme/presets";
import type { UserStyle } from "@/ui/designs/style";
import { contrast, mixColours } from "@/ui/profile/theme";

const HEX = /^#[0-9a-f]{6}$/i;
const NAME_EFFECTS = ["halo", "edge", "lifted", "sheen"] as const;

/** A role's ink: its colour, or the first colour of a gradient (web roleInk) */
export function roleInk(colour: string | null | undefined): string | undefined {
  if (!colour) return undefined;
  if (!colour.includes("gradient")) return colour;
  return colour.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/i)?.[0] ?? undefined;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(c: number[]) {
  return `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
}

/** A light theme darkens a chosen colour until it reads at 4.5:1 (web nameColourForLight) */
export function nameColourForLight(hex: string): string {
  if (!HEX.test(hex)) return hex;
  const base = rgb(hex);
  const rail = luminance("#E4E6F0") + 0.05;
  for (let k = 1; k > 0; k -= 0.02) {
    const shade = toHex(base.map((v) => v * k));
    if (rail / (luminance(shade) + 0.05) >= 4.5) return shade;
  }
  return "#000000";
}

/** `colour` at a share of opacity; colours that are not #RRGGBB stay as they are */
function alpha(colour: string, share: number) {
  if (!HEX.test(colour)) return colour;
  const [r, g, b] = rgb(colour);
  return `rgba(${r},${g},${b},${share})`;
}

/** `colour` mixed with black (web color-mix(in srgb, c N%, #000)) */
function darken(colour: string, share: number) {
  if (!HEX.test(colour)) return "rgba(0,0,0,0.55)";
  return toHex(rgb(colour).map((v) => v * share));
}

/**
 * `effect` is the shadow on the letters; `under` a second shadow the web
 * stacks behind it (a halo's far glow, a lift's soft drop, an edge's
 * outline), drawn by a copy of the name laid behind (see `InkName`).
 */
export type AuthorInk = { color: string; effect?: TextStyle; under?: TextStyle; colours?: string[] };

export type NameEffect = (typeof NAME_EFFECTS)[number];

/** The effect a style asks for, if it is one the app knows */
export function nameEffectOf(style: UserStyle | undefined): NameEffect | undefined {
  const effect = style?.name_effect;
  return effect && (NAME_EFFECTS as readonly string[]).includes(effect) ? (effect as NameEffect) : undefined;
}

/**
 * A name effect as React Native's one text shadow, round each letter (web
 * nameStyle `text-shadow`; owner, 2026-11-29: "only on the letters").
 * `glow` is the colour the letters are drawn in (an edge and a lift come
 * from it), `shine` the colour as chosen (a halo is light: on a light
 * surface it keeps the bright colour, not the darkened letters), `ring` an
 * edge's second colour. A sheen passes over clipped letters, which a text
 * shadow cannot draw: it shows its first colour only.
 */
export function effectShadow(effect: NameEffect | undefined, colours: { glow: string; shine?: string; ring?: string; light: boolean }): TextStyle | undefined {
  const { glow, light } = colours;
  // web: 0 0 6px near, 0 0 14px far; the one shadow keeps the near one
  if (effect === "halo") return { textShadowColor: alpha(colours.shine ?? glow, light ? 0.6 : 0.7), textShadowRadius: 6, textShadowOffset: { width: 0, height: 0 } };
  if (effect === "edge") return { textShadowColor: colours.ring ?? darken(glow, 0.4), textShadowRadius: 1, textShadowOffset: { width: 0, height: 0 } };
  // web: 0 1px 0 and 0 2px 0 in the colour mixed with black
  if (effect === "lifted") return { textShadowColor: darken(glow, 0.45), textShadowRadius: 0, textShadowOffset: { width: 0, height: 2 } };
  return undefined;
}

/**
 * The second of the web's stacked shadows, for a copy of the name laid
 * behind it: a halo's far glow (0 0 14px at 40 %, 30 % on light), an edge's
 * outline (the web's eight 1–1.5 px offsets, here one tight blur), a lift's
 * soft drop (0 4px 6px).
 */
export function effectUnder(effect: NameEffect | undefined, colours: { glow: string; shine?: string; ring?: string; light: boolean }): TextStyle | undefined {
  const { glow, light } = colours;
  if (effect === "halo") return { textShadowColor: alpha(colours.shine ?? glow, light ? 0.3 : 0.4), textShadowRadius: 14, textShadowOffset: { width: 0, height: 0 } };
  if (effect === "edge") return { textShadowColor: colours.ring ?? darken(glow, 0.4), textShadowRadius: 2, textShadowOffset: { width: 0, height: 0 } };
  if (effect === "lifted") return { textShadowColor: light ? "rgba(23,25,37,0.28)" : "rgba(0,0,0,0.55)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 4 } };
  return undefined;
}

/** The ink with both layers of its effect */
function withEffect(color: string, effect: NameEffect | undefined, colours: { glow: string; shine?: string; ring?: string; light: boolean }): AuthorInk {
  const front = effectShadow(effect, colours);
  if (!front) return { color };
  const under = effectUnder(effect, colours);
  return under ? { color, effect: front, under } : { color, effect: front };
}

/**
 * The colour and shadow of a name. `role` is the member's role colour (or
 * gradient); `style` the person's own name style (none for a masquerade).
 * A role colour comes first and keeps their effect, drawn on each letter in
 * the role's own colour, never the ink round it (web Username, d1096efe,
 * fb9b259f); else their own colours with their effect; else the text
 * colour, the effect drawn in it (web `currentColor`).
 */
export function authorInk(role: string | null | undefined, style: UserStyle | undefined, fallback: string, dark: boolean): AuthorInk {
  const ink = roleInk(role);
  const chosen = (style?.name_colour ?? []).filter((c) => HEX.test(c));
  const list = ink ? [] : dark ? chosen : chosen.map(nameColourForLight);
  const color = ink ?? list[0] ?? fallback;
  const out = withEffect(color, nameEffectOf(style), { glow: color, shine: ink ?? chosen[0] ?? fallback, ring: list[1], light: !dark });
  // a gradient or spectrum is painted across the letters (web: background-clip text); a role colour wins
  return list.length >= 2 ? { ...out, colours: list } : out;
}

/**
 * The name on a profile (web profileNameStyle): one name on screen. A themed
 * profile is a dark surface whatever the app's theme: each chosen colour that
 * does not read on it is lightened until it does, so a blue stays blue; only
 * when no shade of one reads does the name take the profile's ink. The
 * effect stays either way. Without a theme the name is drawn as anywhere
 * else in the app.
 */
export function profileNameInk(style: UserStyle | undefined, surface: { themed?: string[]; ink: string; dark: boolean }): AuthorInk {
  if (!surface.themed?.length) return authorInk(undefined, style, surface.ink, surface.dark);
  const chosen = (style?.name_colour ?? []).filter((c) => HEX.test(c));
  const shades = chosen.map((c) => readableNameColour(c, surface.themed!));
  const reads = shades.every((s): s is string => !!s);
  const color = reads ? (shades[0] ?? surface.ink) : surface.ink;
  const out = withEffect(color, nameEffectOf(style), { glow: color, shine: color, ring: reads ? shades[1] : undefined, light: false });
  return reads && shades.length >= 2 ? { ...out, colours: shades as string[] } : out;
}

/**
 * A name colour that reads at 4.5:1 on every one of these dark surfaces:
 * the colour itself when it does, else the same hue lightened step by step
 * toward white (web readableNameColour). Undefined when no shade reads.
 */
export function readableNameColour(hex: string, surfaces: string[]): string | undefined {
  if (!HEX.test(hex) || !surfaces.every((s) => HEX.test(s))) return undefined;
  for (let lift = 0; lift <= 1.0001; lift += 0.02) {
    const shade = mixColours(hex, "#ffffff", Math.min(lift, 1));
    if (surfaces.every((surface) => contrast(shade, surface) >= 4.5)) return shade;
  }
  return undefined;
}
