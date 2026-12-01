/**
 * Zrzur design tokens for the phone app: every shared size lives here, the
 * colours live in ./palette (one Palette per theme, read with useTheme()).
 *
 * Source of truth: the web client as it looks on a phone (600 px and under):
 * `components/ui/styles.css` (phone block), `themes/zrzurTheme.ts`,
 * `themes/typeScale.test.ts`, the menu rows in `app/menus/ContextMenu.tsx`
 * and the Button. Screens never invent a radius, a text size or an icon
 * size; `src/theme/__tests__/tokens-usage.test.ts` keeps it that way.
 */

/**
 * Corner radii. Rounded, never sharp (owner): controls 10, the boxes and
 * groups of a phone page 14, menu and list rows 8, pills and avatars full.
 */
export const radius = {
  /** meters, progress and grabber lines */
  bar: 2,
  /** tags, keyboard keys, tiny badges */
  xs: 4,
  /** inline chips, code, small thumbnails */
  sm: 6,
  /** menu rows and list rows that light up when pressed (web menus, 2026-11-29) */
  row: 8,
  /** buttons, fields, controls (web `--z-radius`) */
  md: 10,
  /** segmented controls, cards inside a box, media */
  card: 12,
  /** boxes and setting groups on a phone page (web `--z-box-radius` 14 px) */
  lg: 14,
  /** server icons, big tiles, folders */
  tile: 16,
  /** the phone's message box: half its 44 px resting height, round ends that stay round when it grows */
  composer: 22,
  /** sheets, dialogs and floating bars */
  xl: 20,
  /** the phone tab bar capsule and other large capsules */
  sheet: 28,
  /** pills, avatars, dots: anything round */
  full: 999,
} as const;

export type RadiusToken = keyof typeof radius;

/** Buttons and fields (web `--z-radius`) */
export const CONTROL_RADIUS = radius.md;

/** A text size and its line height (px). Arabic adds 2 px to the line in AText. */
export type TypeStyle = { size: number; line: number };

/**
 * The type scale: the web's sizes (10 to 28) with the line heights the web
 * pairs them with. The default of each size comes first; "Tight" and "Loose"
 * are the other line heights the web uses for that size (one-line rows,
 * reading text).
 */
export const type = {
  /** the Designs heroes (the flock, a creator's name) */
  heroLarge: { size: 48, line: 52 },
  hero: { size: 30, line: 38 },
  /** big emoji and glyphs shown on their own */
  glyph: { size: 40, line: 48 },
  /** page heroes (an event, a call) */
  display: { size: 28, line: 36 },
  /** big numbers on a stats card, the name on a call */
  headline: { size: 24, line: 32 },
  /** screen and sheet titles */
  title: { size: 22, line: 30 },
  titleTight: { size: 22, line: 28 },
  /** section heroes, prices, big numbers */
  heading: { size: 20, line: 28 },
  headingTight: { size: 20, line: 26 },
  /** card and dialog titles */
  subheading: { size: 18, line: 26 },
  subheadingTight: { size: 18, line: 24 },
  /** chat messages, primary row titles */
  bodyLarge: { size: 16, line: 22 },
  bodyLargeTight: { size: 16, line: 20 },
  /** buttons, menu rows, body text */
  body: { size: 15, line: 22 },
  bodyTight: { size: 15, line: 20 },
  bodyLoose: { size: 15, line: 24 },
  /** row titles, labels, field text */
  label: { size: 14, line: 20 },
  labelTight: { size: 14, line: 18 },
  labelLoose: { size: 14, line: 22 },
  /** secondary lines, hints, tooltips */
  small: { size: 13, line: 18 },
  smallLoose: { size: 13, line: 20 },
  /** captions, timestamps, section labels */
  caption: { size: 12, line: 16 },
  captionLoose: { size: 12, line: 20 },
  /** badges and counters */
  micro: { size: 11, line: 14 },
  microLoose: { size: 11, line: 16 },
  /** the smallest marks (a count on an avatar) */
  tiny: { size: 10, line: 14 },
} as const satisfies Record<string, TypeStyle>;

export type TypeToken = keyof typeof type;

/** Every text size the app may use: the web's scale, plus the glyph and the Designs heroes */
export const TYPE_SCALE = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 30, 40, 48] as const;

/** Icon sizes (Hugeicons, 1.5 px stroke). Menus use `menu` (18) everywhere (web, 2026-11-29). */
export const iconSize = {
  /** marks on a badge or a lock beside a name */
  xxs: 10,
  xs: 12,
  sm: 14,
  /** inline with small text, sm buttons */
  md: 16,
  /** menu rows, buttons, list rows */
  menu: 18,
  /** header and tool buttons */
  lg: 20,
  /** the tab bar */
  xl: 22,
  /** large tool buttons, call controls */
  xxl: 24,
  /** tiles and the middle of a picture */
  hero: 28,
  /** empty states */
  empty: 32,
  /** illustrations on a page of their own */
  art: 48,
  artLarge: 64,
} as const;

export type IconSizeToken = keyof typeof iconSize;

/** Touch: every control keeps a 44 × 44 tap box (Apple HIG, web phone) */
export const hit = {
  min: 44,
  /** a full-width tappable row on a phone page (web phone menu rows) */
  row: 48,
  /** the height of fields and lg buttons */
  control: 44,
  /** md buttons, drawn inside their 44 px box */
  controlMd: 36,
  /** sm buttons, drawn inside their 44 px box (web sm) */
  controlSm: 32,
} as const;

/** The 4 px grid; 2 and 6 / 10 / 14 are the web's half steps */
export const space = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  2.5: 10,
  3: 12,
  3.5: 14,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

/** The usual spacing of a phone page */
export const layout = {
  /** side gutter of a page */
  gutter: 16,
  /** between boxes on a page */
  sectionGap: 24,
  /** inside a box or a group row */
  boxPadding: 16,
  /** between an icon and its words in a row (web menus) */
  rowGap: 12,
  /** menu rows: side padding and the inset of their dividers */
  menuRowPadding: 12,
  menuDividerInset: 10,
} as const;

/** Hairlines and focus rings */
export const border = {
  hairline: 1,
  focus: 2,
} as const;
