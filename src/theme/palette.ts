/**
 * The web app's tokens as they resolve on a phone (≤600 px), default theme,
 * accent #E0195F. Source: web `packages/client/components/ui` on beta.
 */
export type Palette = {
  dark: boolean;
  /** the server rail's strip, a step darker than the pages beside it (desktop app #0A0B12) */
  rail: string;
  frame: string;
  /** the 1 px edge of a box of rows or a card (desktop card border) */
  cardBorder: string;
  /** the edge of the floating dock: the tab bar and the composer (desktop dock border, text at 9 %) */
  dockBorder: string;
  /** a text field's fill (desktop field_bg, a step above the boxes) */
  input: string;
  field: string;
  floating: string;
  fg: string;
  header: string;
  fg2: string;
  muted: string;
  iconMuted: string;
  accent: string;
  accentHover: string;
  accentPressed: string;
  onAccent: string;
  accentText: string;
  focus: string;
  link: string;
  danger: string;
  navHover: string;
  navSelected: string;
  outlineBorder: string;
  fieldBorder: string;
  fieldBorderHover: string;
  borderStrong: string;
  borderSoft: string;
  popoverBorder: string;
  online: string;
  /** online / success as text (the dot colour is too pale on light surfaces) */
  onlineText: string;
  /** warning / owner labels as text (idle is the dot colour) */
  warningText: string;
  /** destructive filled buttons (white text) */
  dangerFill: string;
  dangerFillPressed: string;
  /** text on a success fill (web --z-on-success: dark ink on the pale dark-theme green, white on the light one) */
  onSuccess: string;
  /** text on a danger fill (web --z-on-danger) */
  onDanger: string;
  tonal: string;
  tonalHover: string;
  tonalBorder: string;
  scrim: string;
  mark: string;
  // signed-in app (web phone tokens)
  barFill: string;
  pill: string;
  mentionBadge: string;
  mentionBg: string;
  mentionBar: string;
  unread: string;
  borderSubtle: string;
  divider: string;
  iconNeutral: string;
  iconHover: string;
  idle: string;
  busy: string;
  focusPresence: string;
  offline: string;
  sheetScrim: string;
  /** the Toggle knob and other white marks on fills */
  knob: string;
  /** a mention drawn as a pill in a message (web mentionPill / mentionText) */
  mentionPill: string;
  mentionText: string;
  /** code in messages: the same dark block in both themes (web) */
  codeBg: string;
  codeFg: string;
  /** a private bot reply ("only you can see this"): accent wash */
  accentWash: string;
  /** the off Toggle's rim and the card edge of a choice (fg at 12 %) */
  toggleBorder: string;
  /** drop shadows of floating bars and cards */
  shadow: string;
  /**
   * Over pictures and video (the same in both themes, the picture decides
   * the backdrop): chips and buttons on video, the banner shade, white text.
   */
  overlayScrim: string;
  overlayScrimPressed: string;
  /** a light shade over a banner or a picture tile so white text reads */
  overlayShade: string;
  /** a stronger shade over a picture tile behind its label */
  overlayShadeStrong: string;
  /** a very light shade (a tile that already carries its own picture) */
  overlayShadeFaint: string;
  /** text and icons on an overlay */
  onOverlay: string;
  /** the soft shadow under white text on pictures */
  overlayTextShadow: string;
  /** a hairline on a coloured (user-themed) card */
  onOverlayDivider: string;
  /** dark glass over a banner (a profile's status bubble): the same in both themes */
  glassFill: string;
  glassEdge: string;
  glassTextShadow: string;
};

const OVERLAY = {
  overlayScrim: "rgba(6,8,12,0.6)",
  overlayScrimPressed: "rgba(6,8,12,0.8)",
  overlayShade: "rgba(13,14,22,0.35)",
  overlayShadeStrong: "rgba(0,0,0,0.45)",
  overlayShadeFaint: "rgba(0,0,0,0.15)",
  onOverlay: "#FFFFFF",
  overlayTextShadow: "rgba(0,0,0,0.75)",
  onOverlayDivider: "rgba(255,255,255,0.25)",
  glassFill: "rgba(0,0,0,0.42)",
  glassEdge: "rgba(255,255,255,0.18)",
  glassTextShadow: "rgba(0,0,0,0.35)",
} as const;

/*
 * "توت ليلي" (Night Raspberry), chosen by Maher 2026-12-08
 * (docs/design/palette/tut-layli-colours.md, web zrzurTheme.ts on release/26.5)
 * as the web draws it on a phone (styles.css, ≤600 px, Maher 2026-11-17:
 * "the boxes and colours of server settings, everywhere"): the page is the
 * frame #0A0B12; every box, field and row is the text colour mixed into it
 * (box 5 %, sheet 2 %, chosen 11 %, secondary text 74 %). Everything else
 * neutral is the same family, so no two greys fight (Maher 2026-12-13, "the
 * colours don't go together"): muted text 60 %, offline 50 %, lines 9-15 %,
 * secondary buttons 13 % (hover 18 %), hairlines the text colour at low
 * alpha. Raspberry is the one brand colour. Every text level is 4.5:1 or more
 * on every surface (palette.test).
 */
/*
 * 2026-12-24 (Maher: "the same designs and colours as my desktop app"): the
 * surfaces and greys are now the desktop app's own (native-trial
 * crates/zrzur-design tokens.rs, the web's zrzurTheme.ts): pages #11121C on
 * a #0A0B12 rail, boxes the dock colour #161826 with a card edge, blue-slate
 * secondary text and lines. Raspberry stays the one brand colour.
 *
 * 2026-12-31: boxes and cards take the desktop's card colour (dark #141522,
 * light #EEF0F7 on white pages); the dock colour stays on the tab bar and
 * the composer. Light keeps darker muted, link, warning and online text than
 * the desktop: on a phone they are read small and outdoors (palette.test).
 */
export const DARK: Palette = {
  dark: true,
  rail: "#0A0B12",
  cardBorder: "rgba(160,170,255,0.08)",
  dockBorder: "rgba(240,241,248,0.09)",
  input: "#1D1F31",
  frame: "#11121C",
  field: "#141522",
  floating: "#191B2A",
  fg: "#F0F1F8",
  header: "#F7F8FC",
  fg2: "#A1A5B8",
  muted: "#979BB1",
  iconMuted: "#9A9EB3",
  accent: "#E0195F",
  accentHover: "#C8155A",
  accentPressed: "#B0124F",
  onAccent: "#FFFFFF",
  accentText: "#FF7AA8",
  focus: "#F03C78",
  link: "#64A9FF",
  danger: "#F27488",
  navHover: "#181A27",
  navSelected: "#1D1F31",
  outlineBorder: "rgba(240,241,248,0.16)",
  fieldBorder: "rgba(160,170,255,0.10)",
  fieldBorderHover: "rgba(160,170,255,0.16)",
  borderStrong: "#2E3249",
  borderSoft: "#22253A",
  popoverBorder: "#212335",
  online: "#55DCC8",
  onlineText: "#55DCC8",
  warningText: "#F3B96B",
  // Night dangerFill (Maher, round 20): a clear red, white words 4.5:1
  dangerFill: "#D93A40",
  dangerFillPressed: "#C4313A",
  onSuccess: "#0A0B12",
  onDanger: "#FFFFFF",
  // secondary buttons: flat, a step of the same grey as the boxes (13 % text in the frame), not a navy
  tonal: "#20233A",
  tonalHover: "#292D45",
  tonalBorder: "#2E3249",
  scrim: "rgba(3,4,8,0.72)",
  mark: "#FFFFFF",
  barFill: "#161826",
  pill: "#292D45",
  mentionBadge: "#E0195F",
  mentionBg: "rgba(224,25,95,0.09)",
  mentionBar: "#E0195F",
  unread: "#F7F8FC",
  borderSubtle: "rgba(255,255,255,0.06)",
  divider: "#22253A",
  iconNeutral: "#A1A5B8",
  iconHover: "#E5E6EF",
  idle: "#F3B96B",
  busy: "#F27488",
  focusPresence: "#5B9BFF",
  offline: "#7E8299",
  sheetScrim: "rgba(3,4,8,0.6)",
  knob: "#FFFFFF",
  toggleBorder: "rgba(160,170,255,0.16)",
  mentionPill: "rgba(255,122,168,0.20)",
  mentionText: "#FFC4DA",
  codeBg: "#0D0E17",
  codeFg: "#C9D1D9",
  accentWash: "rgba(224,25,95,0.07)",
  shadow: "#000000",
  ...OVERLAY,
};

export const LIGHT: Palette = {
  dark: false,
  rail: "#E4E6F0",
  cardBorder: "rgba(23,25,37,0.08)",
  dockBorder: "rgba(23,25,37,0.09)",
  input: "#E8EAF3",
  frame: "#FFFFFF",
  field: "#EEF0F7",
  floating: "#FFFFFF",
  fg: "#171925",
  header: "#171925",
  fg2: "#454A62",
  // muted text reaches 4.5:1 on every light surface incl. the field, pill and
  // pressed rows (#5E6379 was 4.34:1 on the field)
  muted: "#50556B",
  iconMuted: "#50556B",
  accent: "#C8155A",
  accentHover: "#B0124F",
  accentPressed: "#9C0F46",
  onAccent: "#FFFFFF",
  accentText: "#B0124F",
  focus: "#E0195F",
  // 5.1:1 on the field (#3F6BA4 was 3.99:1)
  link: "#2F5A8F",
  danger: "#B4233B",
  navHover: "rgba(0,0,0,0.045)",
  navSelected: "#E4E6F0",
  outlineBorder: "rgba(23,25,37,0.16)",
  fieldBorder: "rgba(23,25,37,0.09)",
  fieldBorderHover: "rgba(23,25,37,0.18)",
  borderStrong: "rgba(28,23,36,0.17)",
  borderSoft: "#DADCEA",
  popoverBorder: "rgba(23,25,37,0.11)",
  // web light "live": the dot keeps 3:1 on light surfaces; text uses onlineText
  online: "#1C8577",
  onlineText: "#0F6157",
  // 5.2:1 on the field
  warningText: "#765100",
  dangerFill: "#B4233B",
  dangerFillPressed: "#9E1E33",
  onSuccess: "#FFFFFF",
  onDanger: "#FFFFFF",
  tonal: "#E7E8F2",
  tonalHover: "#DADCEA",
  tonalBorder: "rgba(23,25,37,0.10)",
  scrim: "rgba(28,23,36,0.45)",
  mark: "#191B27",
  barFill: "#EFF0F7",
  pill: "#DADCEA",
  mentionBadge: "#B03C73",
  mentionBg: "rgba(255,91,168,0.08)",
  mentionBar: "#B03C73",
  unread: "#171925",
  borderSubtle: "rgba(28,23,36,0.09)",
  divider: "#DADCEA",
  iconNeutral: "#454A62",
  iconHover: "#171925",
  idle: "#926400",
  busy: "#B4233B",
  focusPresence: "#2F5A8F",
  offline: "#5E6379",
  sheetScrim: "rgba(28,23,36,0.45)",
  knob: "#FFFFFF",
  toggleBorder: "rgba(23,25,37,0.12)",
  mentionPill: "rgba(255,91,168,0.16)",
  mentionText: "#B03C73",
  codeBg: "#0D1117",
  codeFg: "#C9D1D9",
  accentWash: "rgba(200,21,90,0.07)",
  shadow: "#000000",
  ...OVERLAY,
};

/** Radius of controls (`--z-radius`); same as `radius.md` in ./tokens */
export { CONTROL_RADIUS as RADIUS } from "./tokens";
