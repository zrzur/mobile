/**
 * Which shared screen a call shows large (web: DmCallRoom Tiles and
 * rtc/callFocus.ts). Pure so it is unit tested.
 *
 * - Someone else starts sharing: their screen large, the faces in a strip
 *   under it (equal tiles made the screen small, and so blurry: the picture
 *   is sent at the size it is shown).
 * - Your own share stays a tile: you have the real screen in front of you.
 * - A share already shown large keeps the stage when another one starts.
 * - When the focused share stops, the focus is forgotten: the same person
 *   sharing again later takes the stage again as a new share.
 */

export type ScreenFocus = {
  /** The person whose shared screen is large */
  focus?: string;
  /** The shares already seen, so only a new one takes the stage by itself */
  seen: readonly string[];
};

export const NO_SCREEN_FOCUS: ScreenFocus = { seen: [] };

/** The tile facts this needs */
export type ShareTile = { id: string; local: boolean; screen: boolean };

/** Others who share a screen now, in call order */
export function remoteShares(tiles: readonly ShareTile[]): string[] {
  return tiles.filter((tile) => tile.screen && !tile.local).map((tile) => tile.id);
}

/** The shares changed: follow them */
export function nextScreenFocus(state: ScreenFocus, shares: readonly string[]): ScreenFocus {
  const focus = state.focus && shares.includes(state.focus) ? state.focus : undefined;
  const fresh = shares.find((id) => !state.seen.includes(id));
  const next: ScreenFocus = { focus: focus ?? fresh, seen: [...shares] };
  const same = next.focus === state.focus && next.seen.length === state.seen.length && next.seen.every((id, i) => id === state.seen[i]);
  return same ? state : next;
}

/** A tap on someone's share in the strip: show that one large */
export function chooseScreen(state: ScreenFocus, id: string, shares: readonly string[]): ScreenFocus {
  return shares.includes(id) && state.focus !== id ? { ...state, focus: id } : state;
}
