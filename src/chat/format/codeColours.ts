/**
 * The colours of code blocks. A code block is the same dark block in both
 * themes (palette.codeBg / codeFg), so these are fixed too:
 *
 * - highlighting: the web's highlight.js theme, GitHub Dark (components/ui/styles.css)
 * - ```ansi: the eight text and background colours Discord draws (web Codeblock.tsx)
 * - ```fix: the whole block in yellow
 */
import type { CodeKind } from "./highlight";

export const CODE_COLOURS: Record<CodeKind, { color: string; backgroundColor?: string; bold?: boolean }> = {
  keyword: { color: "#ff7b72" },
  title: { color: "#d2a8ff" },
  attr: { color: "#79c0ff" },
  number: { color: "#79c0ff" },
  literal: { color: "#79c0ff" },
  variable: { color: "#79c0ff" },
  meta: { color: "#79c0ff" },
  string: { color: "#a5d6ff" },
  regexp: { color: "#a5d6ff" },
  builtin: { color: "#ffa657" },
  comment: { color: "#8b949e" },
  name: { color: "#7ee787" },
  section: { color: "#1f6feb", bold: true },
  bullet: { color: "#f2cc60" },
  addition: { color: "#aff5b4", backgroundColor: "#033a16" },
  deletion: { color: "#ffdcd7", backgroundColor: "#67060c" },
};

export const ANSI_FG: Record<number, string> = {
  30: "#4f545c",
  31: "#dc322f",
  32: "#859900",
  33: "#b58900",
  34: "#268bd2",
  35: "#d33682",
  36: "#2aa198",
  37: "#ffffff",
};

export const ANSI_BG: Record<number, string> = {
  40: "#002b36",
  41: "#cb4b16",
  42: "#586e75",
  43: "#657b83",
  44: "#839496",
  45: "#6c71c4",
  46: "#93a1a1",
  47: "#fdf6e3",
};

export const FIX_COLOUR = "#e3b341";
