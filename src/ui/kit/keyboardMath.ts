/** Pure keyboard maths (worklets), kept apart from kit/keyboard so tests need no reanimated */

/**
 * The bottom padding of a bar that rides on the keyboard.
 * - `keyboard`: the keyboard's height over the screen bottom (0 when down)
 * - `safe`: the home indicator / navigation bar inset
 * - `inset`: how far the bar's container already ends above the screen bottom
 *   (a SafeAreaView with the bottom edge: the safe inset)
 * - `gap`: the bar's own bottom padding
 */
export function footerPadding(keyboard: number, safe: number, inset: number, gap: number): number {
  "worklet";
  return Math.max(0, Math.max(keyboard, safe) - inset) + gap;
}

/** How far a screen's content must end above its bottom edge so the keyboard does not cover it */
export function keyboardLift(keyboard: number, inset: number): number {
  "worklet";
  return Math.max(0, keyboard - inset);
}

/**
 * The space under the message box: the keyboard's part over the safe area,
 * or the "+" panel (or a sheet holding the keyboard's place), whichever is taller.
 * - `keyboard`: the keyboard's height over the screen bottom
 * - `panel`: the height kept for the panel
 * - `safe`: the bottom inset the screen already leaves (home indicator / navigation bar)
 */
export function composerSpace(keyboard: number, panel: number, safe: number): number {
  "worklet";
  return Math.max(0, keyboard - safe, panel);
}

/**
 * Where a chat list scrolled to its end must be so its newest message stays
 * on the box while the space under the box changes: the list's current height
 * (`viewport`, laid out with the space `before`) shrinks by the change.
 */
export function pinnedOffset(content: number, viewport: number, before: number, now: number): number {
  "worklet";
  return Math.max(0, content - (viewport - (now - before)));
}

/**
 * Whether the space kept for the panel may go now that the keyboard comes
 * up in its place: once the keyboard covers it (no jump), or once the
 * keyboard has settled smaller than the panel (a hardware keyboard's bar).
 */
export function keyboardCoversPanel(keyboard: number, safe: number, panel: number, settled: boolean): boolean {
  "worklet";
  return keyboard - safe >= panel - 0.5 || settled;
}

/**
 * How far a scroll view must scroll so a focused field shows: its bottom
 * above the keyboard (and `margin` more), its top under the scroll view's top.
 * Window coordinates; `keyboardTop` is undefined while the keyboard is down.
 * A field taller than the room shows its top.
 */
export function revealDelta(
  frame: { y: number; height: number },
  field: { y: number; height: number },
  keyboardTop: number | undefined,
  margin: number,
): number {
  const top = frame.y + 12;
  const bottom = Math.min(frame.y + frame.height, keyboardTop ?? Infinity) - margin;
  if (bottom <= top) return 0;
  if (field.height > bottom - top || field.y < top) return field.y - top;
  if (field.y + field.height > bottom) return field.y + field.height - bottom;
  return 0;
}

/**
 * Android: RN's keyboardDidShow `endCoordinates.height` is the IME inset minus
 * the system bars (ReactRootView.checkForKeyboardEvents), while reanimated's
 * edge-to-edge height (and every consumer here) counts from the screen bottom.
 * Adding the navigation bar inset back gives the same measure, so nothing
 * subtracts the bottom inset twice.
 */
export function eventKeyboardHeight(eventHeight: number, navInset: number): number {
  "worklet";
  return eventHeight > 0 ? eventHeight + navInset : 0;
}

/**
 * The keyboard height to lay out with: reanimated's, or the Keyboard-event
 * fallback, whichever is taller, until reanimated has shown it sees this
 * window (`seen`: it reported a height once); from then on reanimated's alone,
 * so its curve (and an interactive close) is not held up by the later event.
 */
export function mergedKeyboard(animated: number, fallback: number, seen: boolean): number {
  "worklet";
  return seen ? animated : Math.max(animated, fallback);
}

/**
 * iPad sheet cards (pageSheet / formSheet) need not reach the screen bottom,
 * and the keyboard is measured from the screen bottom. How far a container
 * ends above the screen bottom, from its window frame (measureInWindow) and
 * the window height; under a pixel counts as none, a container off screen
 * (still sliding in) as none too.
 */
export function distanceBelow(y: number, height: number, windowHeight: number): number {
  "worklet";
  const below = windowHeight - (y + height);
  return below >= 1 ? below : 0;
}

/**
 * The inset to lay out with (keyboardLift / footerPadding): the container's
 * own (`inset`: a safe-area padding under it) or its measured distance to the
 * screen bottom (`below`, 0 where nothing is measured: phones), whichever is
 * larger. A card 120 above the bottom then lifts by keyboard − 120, not by the
 * whole keyboard.
 */
export function bottomInset(inset: number, below: number): number {
  "worklet";
  return Math.max(inset, below);
}

/**
 * The space under the chat's message box as laid out (Android). Shrinking
 * (the keyboard or the panel going) it drops to where it is going at once,
 * one re-layout, and a transform lifts the chat by the rest (`live - layout`,
 * never below 0, so no gap opens under the header) while it comes down.
 * Growing it follows the live space frame by frame: the list gets shorter
 * then, and Android caps a scroll at the list's current end, so one big step
 * could not keep the newest message in place (small steps catch up).
 * With `perFrame` (iOS; a finger dragging the list) it always follows.
 */
export function laidOutSpace(previous: number, previousLive: number, live: number, target: number, settled: boolean, perFrame: boolean): number {
  "worklet";
  if (perFrame) return live;
  let next: number;
  if (live > previousLive) {
    // growing: by as much as the live space grew this frame (frame by frame)
    next = previous + (live - previousLive);
  } else {
    // shrinking or still: straight to where it is going
    next = Math.min(previous, Math.max(0, target));
  }
  // at rest the layout is the whole space (catches up after a move that turned round)
  if (settled) next = live;
  return Math.max(0, Math.min(next, live));
}

/**
 * Whether a keyboard height set aside as left over (useChatKeyboard) counts
 * again: once the height itself changes, or once the keyboard starts coming
 * up (state OPENING = 1, OPEN = 2). Not on its going down (CLOSING, CLOSED):
 * Android may say so after keyboardDidHide while reanimated keeps the old
 * height, and the message box floated over an empty space where the
 * keyboard had been (tablet, owner 2026-12-03).
 */
export function leftoverEnds(before: { h: number; s: number }, now: { h: number; s: number }): boolean {
  "worklet";
  if (now.h !== before.h) return true;
  return now.s !== before.s && (now.s === 1 || now.s === 2);
}
