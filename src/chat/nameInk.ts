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

export type AuthorInk = { color: string; effect?: TextStyle };

/**
 * The colour and shadow of a name. `role` is the member's role colour (or
 * gradient); `style` the person's own name style (none for a masquerade).
 */
export function authorInk(role: string | null | undefined, style: UserStyle | undefined, fallback: string, dark: boolean): AuthorInk {
  const ink = roleInk(role);
  const own = style?.name_colour?.[0];
  const ownColour = !ink && own && HEX.test(own) ? (dark ? own : nameColourForLight(own)) : undefined;
  const color = ink ?? ownColour ?? fallback;
  const effect = (NAME_EFFECTS as readonly string[]).includes(style?.name_effect ?? "") ? style?.name_effect : undefined;
  // the effect is drawn in the role's ink, or the person's own first colour as chosen
  const glow = ink ?? (own && HEX.test(own) ? own : undefined);
  if (!effect || !glow) return { color };
  if (effect === "halo") return { color, effect: { textShadowColor: alpha(glow, dark ? 0.7 : 0.6), textShadowRadius: 6, textShadowOffset: { width: 0, height: 0 } } };
  if (effect === "edge") {
    const ring = style?.name_colour?.[1] && HEX.test(style.name_colour[1]) ? style.name_colour[1] : darken(glow, 0.4);
    return { color, effect: { textShadowColor: ring, textShadowRadius: 1, textShadowOffset: { width: 0, height: 0 } } };
  }
  if (effect === "lifted") return { color, effect: { textShadowColor: darken(glow, 0.45), textShadowRadius: 0, textShadowOffset: { width: 0, height: 2 } } };
  return { color };
}
