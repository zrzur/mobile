/**
 * The animation editor's data (web: components/ui/motion/presets.ts): the
 * parts of the app that animate on a phone, the styles each can use, their
 * defaults, and how a setting turns into a pose (Reanimated views) or a
 * native-stack transition (screens). Pure, no React Native, so it can be
 * unit tested; the hooks are in useMotion.ts.
 *
 * Left out from the web: context menus and tooltips (a phone has neither),
 * the blur and glide styles (no blur filter on views) and separate opening
 * and closing controls (the editor sets both, like the web's simple view).
 */

/** Parts of the app with their own settings, in the web's order */
export const MOTION_AREAS = ["servers", "channels", "settings", "popouts", "messages", "channelList", "modals", "backdrop", "panels"] as const;
export type MotionArea = (typeof MOTION_AREAS)[number];

export type MotionPhase = "enter" | "exit";

/** The web's styles (MOTION_STYLES); each part offers those it can do well */
export const MOTION_STYLES = ["none", "fade", "slide", "scale", "blur", "rise", "glide", "pop", "unfold"] as const;
export type MotionStyle = (typeof MOTION_STYLES)[number];

export const MOTION_DIRECTIONS = ["up", "down", "start", "end"] as const;
export type MotionDirection = (typeof MOTION_DIRECTIONS)[number];

export const MOTION_EASINGS = ["smooth", "settle", "accelerate", "even", "bouncy", "linear"] as const;
export type MotionEasing = (typeof MOTION_EASINGS)[number];

/** The web's curves (EASING_CURVES) as cubic-bezier points; linear has none */
export const EASING_POINTS: Record<MotionEasing, readonly [number, number, number, number] | null> = {
  smooth: [0.2, 0, 0, 1],
  settle: [0, 0, 0.2, 1],
  accelerate: [0.4, 0, 1, 1],
  even: [0.65, 0, 0.35, 1],
  bouncy: [0.3, 1.45, 0.55, 1],
  linear: null,
};

export const MIN_DURATION = 0;
export const MAX_DURATION = 800;
/** The slider's step (web: 10 ms) */
export const DURATION_STEP = 10;

export type PhaseSettings = { style: MotionStyle; duration: number; easing: MotionEasing; direction: MotionDirection };
export type AreaSettings = { enabled: boolean; enter: PhaseSettings; exit: PhaseSettings };
export type MotionAreas = Record<MotionArea, AreaSettings>;

/**
 * How a part moves on the phone:
 *   screen    a native-stack page transition (curves cannot be set there)
 *   view      a view animated with Reanimated (sheets, dialogs, rows)
 *   backdrop  the dimmed page behind a sheet or dialog (opacity only)
 */
export type AreaKind = "screen" | "view" | "backdrop";

type AreaDefinition = { kind: AreaKind; styles: MotionStyle[]; directions: MotionDirection[]; defaults: AreaSettings };

const phase = (style: MotionStyle, duration: number, easing: MotionEasing, direction: MotionDirection = "up"): PhaseSettings => ({ style, duration, easing, direction });

/** Native stack: fade, a slide from below or the side, and fade_from_bottom as "rise" */
const SCREEN_STYLES: MotionStyle[] = ["none", "fade", "slide", "rise"];
const SCREEN_DIRECTIONS: MotionDirection[] = ["up", "end"];
/** Views: everything but the blur-based styles */
const VIEW_STYLES: MotionStyle[] = ["none", "fade", "slide", "scale", "rise", "pop", "unfold"];
const ALL_DIRECTIONS = [...MOTION_DIRECTIONS];

/**
 * Phone defaults. Pages and sheets keep the motion the app had (the
 * platform push, the sheet sliding up from the bottom edge), so turning
 * animations on changes nothing until a part is edited; messages and
 * channel categories, which did not move before, take the web's defaults.
 */
export const AREA_DEFINITIONS: Record<MotionArea, AreaDefinition> = {
  servers: { kind: "screen", styles: SCREEN_STYLES, directions: SCREEN_DIRECTIONS, defaults: { enabled: true, enter: phase("fade", 150, "smooth"), exit: phase("fade", 150, "accelerate") } },
  channels: { kind: "screen", styles: SCREEN_STYLES, directions: SCREEN_DIRECTIONS, defaults: { enabled: true, enter: phase("slide", 350, "smooth", "end"), exit: phase("slide", 350, "accelerate", "end") } },
  settings: { kind: "screen", styles: SCREEN_STYLES, directions: SCREEN_DIRECTIONS, defaults: { enabled: true, enter: phase("slide", 350, "smooth", "end"), exit: phase("slide", 350, "accelerate", "end") } },
  popouts: { kind: "view", styles: VIEW_STYLES, directions: ALL_DIRECTIONS, defaults: { enabled: true, enter: phase("slide", 320, "smooth"), exit: phase("slide", 250, "settle") } },
  messages: { kind: "view", styles: VIEW_STYLES, directions: ALL_DIRECTIONS, defaults: { enabled: true, enter: phase("rise", 180, "smooth"), exit: phase("fade", 160, "accelerate") } },
  channelList: { kind: "view", styles: VIEW_STYLES, directions: ALL_DIRECTIONS, defaults: { enabled: true, enter: phase("slide", 150, "smooth", "down"), exit: phase("fade", 110, "accelerate") } },
  modals: { kind: "view", styles: VIEW_STYLES, directions: ALL_DIRECTIONS, defaults: { enabled: true, enter: phase("slide", 320, "smooth"), exit: phase("slide", 250, "settle") } },
  backdrop: { kind: "backdrop", styles: ["none", "fade"], directions: [], defaults: { enabled: true, enter: phase("fade", 320, "smooth"), exit: phase("fade", 250, "settle") } },
  panels: { kind: "screen", styles: SCREEN_STYLES, directions: SCREEN_DIRECTIONS, defaults: { enabled: true, enter: phase("slide", 350, "smooth", "end"), exit: phase("slide", 350, "accelerate", "end") } },
};

const clone = (a: AreaSettings): AreaSettings => ({ enabled: a.enabled, enter: { ...a.enter }, exit: { ...a.exit } });

export function defaultAreas(): MotionAreas {
  return Object.fromEntries(MOTION_AREAS.map((area) => [area, clone(AREA_DEFINITIONS[area].defaults)])) as MotionAreas;
}

const oneOf = <T extends string>(list: readonly T[], value: unknown) => (list.includes(value as T) ? (value as T) : undefined);

/** Clean one phase, falling back to the defaults (web cleanPhase) */
export function cleanPhase(input: Partial<Record<keyof PhaseSettings, unknown>> | undefined, fallback: PhaseSettings, area: MotionArea): PhaseSettings {
  const { styles, directions } = AREA_DEFINITIONS[area];
  const duration = Number(input?.duration);
  return {
    style: oneOf(styles, input?.style) ?? fallback.style,
    duration: input?.duration !== undefined && input?.duration !== "" && Number.isFinite(duration) ? Math.round(Math.min(MAX_DURATION, Math.max(MIN_DURATION, duration))) : fallback.duration,
    easing: oneOf(MOTION_EASINGS, input?.easing) ?? fallback.easing,
    direction: oneOf(directions.length ? directions : MOTION_DIRECTIONS, input?.direction) ?? fallback.direction,
  };
}

/** Clean every part (web cleanAreas) */
export function cleanAreas(input: Partial<Record<string, { enabled?: unknown; enter?: Partial<Record<keyof PhaseSettings, unknown>>; exit?: Partial<Record<keyof PhaseSettings, unknown>> }>> | undefined): MotionAreas {
  return Object.fromEntries(
    MOTION_AREAS.map((area) => {
      const { defaults } = AREA_DEFINITIONS[area];
      const value = input?.[area];
      return [area, { enabled: typeof value?.enabled === "boolean" ? value.enabled : defaults.enabled, enter: cleanPhase(value?.enter, defaults.enter, area), exit: cleanPhase(value?.exit, defaults.exit, area) }];
    }),
  ) as MotionAreas;
}

/**
 * Saved compactly (the phone's key store keeps about 2 KB a value): only
 * the parts that differ from the defaults, each as
 * "1|style,duration,easing,direction|style,duration,easing,direction".
 */
export function encodeAreas(areas: MotionAreas): string {
  const out: Record<string, string> = {};
  const p = (s: PhaseSettings) => `${s.style},${s.duration},${s.easing},${s.direction}`;
  for (const area of MOTION_AREAS) {
    const a = areas[area];
    const line = `${a.enabled ? 1 : 0}|${p(a.enter)}|${p(a.exit)}`;
    const d = AREA_DEFINITIONS[area].defaults;
    if (line !== `${d.enabled ? 1 : 0}|${p(d.enter)}|${p(d.exit)}`) out[area] = line;
  }
  return JSON.stringify(out);
}

export function decodeAreas(raw: string | null | undefined): MotionAreas {
  if (!raw) return defaultAreas();
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (!value || typeof value !== "object") return defaultAreas();
    const input: Parameters<typeof cleanAreas>[0] = {};
    const p = (text: string | undefined) => {
      const [style, duration, easing, direction] = (text ?? "").split(",");
      return { style, duration, easing, direction };
    };
    for (const [area, line] of Object.entries(value)) {
      if (typeof line !== "string") continue;
      const [enabled, enter, exit] = line.split("|");
      input[area] = { enabled: enabled === "1" ? true : enabled === "0" ? false : undefined, enter: p(enter), exit: p(exit) };
    }
    return cleanAreas(input);
  } catch {
    return defaultAreas();
  }
}

/** Change one part's settings for both phases at once (web Motion.setPhase "both") */
export function patchArea(areas: MotionAreas, area: MotionArea, patch: Partial<PhaseSettings>): MotionAreas {
  const current = areas[area];
  return { ...areas, [area]: { ...current, enter: { ...current.enter, ...patch }, exit: { ...current.exit, ...patch } } };
}

/** Whether animations play at all (web motionActive): "on", or "auto" on a strong device */
export function animationsActive(mode: "off" | "auto" | "on", strong: boolean): boolean {
  return mode === "on" || (mode === "auto" && strong);
}

/** What a part plays for a phase: undefined appears and goes at once */
export type ResolvedMotion = { style: MotionStyle; duration: number; easing: MotionEasing; direction: MotionDirection };

export function resolveMotion(settings: AreaSettings, phaseName: MotionPhase): ResolvedMotion | undefined {
  if (!settings.enabled) return undefined;
  const value = settings[phaseName];
  if (value.style === "none" || value.duration <= 0) return undefined;
  return value;
}

/** The hidden end of a view's animation (web hiddenPose, without blur) */
export type Pose = { opacity: number; translateX: number; translateY: number; scale: number; scaleY: number };
export const SHOWN: Pose = { opacity: 1, translateX: 0, translateY: 0, scale: 1, scaleY: 1 };

/** Offset for a direction; start and end follow the reading direction (web along) */
function along(direction: MotionDirection, distance: number, rtl: boolean): Partial<Pose> {
  switch (direction) {
    case "up":
      return { translateY: distance };
    case "down":
      return { translateY: -distance };
    case "start":
      return { translateX: rtl ? distance : -distance };
    case "end":
      return { translateX: rtl ? -distance : distance };
  }
}

export function hiddenPose(style: MotionStyle, direction: MotionDirection, rtl: boolean): Pose {
  switch (style) {
    case "none":
      return SHOWN;
    case "slide":
      return { ...SHOWN, opacity: 0, ...along(direction, 24, rtl) };
    case "scale":
      return { ...SHOWN, opacity: 0, scale: 0.94 };
    case "rise":
      return { ...SHOWN, opacity: 0, translateY: 8, scale: 0.98 };
    case "glide":
      return { ...SHOWN, opacity: 0, ...along(direction, 12, rtl) };
    case "pop":
      return { ...SHOWN, opacity: 0, scale: 0.82 };
    case "unfold":
      return { ...SHOWN, opacity: 0, scaleY: 0.72 };
    case "fade":
    case "blur":
      return { ...SHOWN, opacity: 0 };
  }
}

/** The pose part way: 0 is hidden, 1 shown (runs on the UI thread too) */
export function poseAt(hidden: Pose, t: number): Pose {
  "worklet";
  const mix = (from: number, to: number) => from + (to - from) * t;
  return {
    // a bouncy curve overshoots: opacity stays within 0–1
    opacity: Math.min(1, Math.max(0, mix(hidden.opacity, 1))),
    translateX: mix(hidden.translateX, 0),
    translateY: mix(hidden.translateY, 0),
    scale: mix(hidden.scale, 1),
    scaleY: mix(hidden.scaleY, 1),
  };
}

/** Which controls a part shows for its setting (direction, curve, and duration where the platform honours it) */
export function controlsFor(area: MotionArea, value: Pick<PhaseSettings, "style" | "direction">, os: string): { direction: boolean; curve: boolean; duration: boolean } {
  const { kind, directions } = AREA_DEFINITIONS[area];
  const { style } = value;
  const direction = (style === "slide" || style === "glide") && directions.length > 0;
  if (kind === "screen") {
    // native stack: no curves; only iOS times a transition, and not its own push (screenAnimation)
    const timed = os === "ios" && (style === "fade" || style === "rise" || (style === "slide" && value.direction === "up"));
    return { direction, curve: false, duration: timed };
  }
  return { direction, curve: style !== "none", duration: style !== "none" };
}

export type ScreenAnimation = "default" | "fade" | "fade_from_bottom" | "none" | "slide_from_bottom" | "ios_from_right";

/**
 * A screen part's transition for the native stack. "From the end" is the
 * platform's own push (iOS with swipe-back, Android sliding over), so the
 * default keeps the app's motion; iOS takes the duration for the styles it
 * can time. Undefined: appears at once.
 */
export function screenAnimation(settings: AreaSettings, os: string): { animation: ScreenAnimation; animationDuration?: number } {
  const motion = resolveMotion(settings, "enter");
  if (!motion) return { animation: "none" };
  const duration = os === "ios" ? motion.duration : undefined;
  switch (motion.style) {
    case "fade":
      return { animation: "fade", animationDuration: duration };
    case "rise":
      return { animation: "fade_from_bottom", animationDuration: duration };
    case "slide":
      if (motion.direction === "up") return { animation: "slide_from_bottom", animationDuration: duration };
      return { animation: os === "android" ? "ios_from_right" : "default" };
    default:
      return { animation: "fade", animationDuration: duration };
  }
}

/** Screen routes and the part each belongs to (the rest keep the plain push) */
export const ROUTE_AREAS: Record<string, MotionArea> = {
  "server/[id]": "servers",
  "channel/[id]": "channels",
  "thread/[id]": "channels",
  "forum/[id]": "channels",
  "voice/[id]": "channels",
  settings: "settings",
  "settings-profile": "settings",
  "settings-status": "settings",
  "user-settings/[section]": "settings",
  "server-settings/[id]": "settings",
  "server-section/[id]/[section]": "settings",
  "channel-settings/[id]": "settings",
  "category-settings/[id]/[category]": "settings",
  "members/[serverId]": "panels",
  "search/[id]": "panels",
  "channel-pins/[id]": "panels",
};
