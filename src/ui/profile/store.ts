/**
 * Which profile is open, and which of its layers shows. One store for the
 * whole app so that any screen can open a profile without props, and so
 * that only one modal is up at a time: the profile, its menu, a moderation
 * step or the report flow replace each other in the same sheet.
 */

export type ProfileLayer =
  | "profile"
  /** the small card at the finger (web UserCard): tablet only, a phone shows the profile */
  | "card"
  | "menu"
  | "roles"
  | "timeout"
  | "untimeout"
  | "kick"
  | "ban"
  | "banUser"
  | "report"
  | "reportEffect"
  | "identity";

export type ProfileTarget = {
  userId: string;
  serverId?: string;
  layer: ProfileLayer;
  /** where a step returns to when it is cancelled or done ("profile", "card", or nothing: close) */
  back?: "profile" | "card" | "menu";
  /** where the tap that opened it landed (window points): the card stands beside it */
  at?: TapPoint;
  /** the chat it was opened from (web: the menu's channel): Mention, Remove from group */
  channelId?: string;
};

export type TapPoint = { x: number; y: number };

/** The window point of a press, for a card opened by it (undefined when the event has none) */
export function tapPoint(e?: { nativeEvent?: { pageX?: number; pageY?: number } } | null): TapPoint | undefined {
  const x = e?.nativeEvent?.pageX;
  const y = e?.nativeEvent?.pageY;
  return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}

let current: ProfileTarget | null = null;
const listeners = new Set<() => void>();

function set(next: ProfileTarget | null) {
  current = next;
  for (const fn of [...listeners]) fn();
}

export const profileStore = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  get: () => current,
};

/**
 * Open a person's profile (from a server: with their roles there). With the
 * point of the tap, a tablet shows the small card beside it (web UserCard);
 * a phone always shows the full profile sheet.
 */
export function openProfile(userId: string, serverId?: string, at?: TapPoint, channelId?: string) {
  set(at ? { userId, serverId, layer: "card", at, channelId } : { userId, serverId, layer: "profile", channelId });
}

/** Open a person's profile from anywhere (from a server: with their roles there) */
export function useOpenProfile(): (userId: string, serverId?: string, at?: TapPoint, channelId?: string) => void {
  return openProfile;
}

/** Open only the user menu (web: right-click on a user) */
export function openUserMenu(userId: string, serverId?: string, channelId?: string) {
  set({ userId, serverId, layer: "menu", channelId });
}

/** Go to another layer of the same person; it returns to where it came from */
export function showLayer(layer: ProfileLayer) {
  if (!current) return;
  const from = current.layer === "profile" || current.layer === "card" ? current.layer : current.back === "profile" || current.back === "card" ? current.back : undefined;
  set({ ...current, layer, back: layer === "profile" || layer === "card" ? undefined : from });
}

/** Leave a step: back to the profile or card when it came from there, else close */
export function leaveLayer() {
  if (!current) return;
  const back = current.back;
  if (current.layer !== "profile" && current.layer !== "card" && (back === "profile" || back === "card")) set({ ...current, layer: back, back: undefined });
  else set(null);
}

export function closeProfile() {
  set(null);
}

/** Show a layer for a person: the same sheet when it is open for them, else a new one */
export function openLayer(userId: string, serverId: string | undefined, layer: ProfileLayer) {
  if (current && current.userId === userId) showLayer(layer);
  else set({ userId, serverId, layer });
}
