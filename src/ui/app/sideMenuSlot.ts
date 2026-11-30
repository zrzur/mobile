/**
 * A page's own menu in the side panel of the wide layout (web: settings,
 * Discover and Designs bring their own sidebar where the channel list is).
 *
 *   useSideMenuSlot(node)   on a page: while the page is the one in front
 *                           and the layout is wide, `node` takes the list
 *                           panel's place (pass null for none)
 *   useSideMenuSlotNode()   in SideMenu: what to draw instead of the list
 *
 * The node is drawn in the side menu's tree, outside the page's route: it
 * gets its data and callbacks as props (no route hooks inside it).
 */
import { useIsFocused } from "expo-router";
import { type ReactNode, useEffect, useId, useSyncExternalStore } from "react";
import { useWindowDimensions } from "react-native";

import { isWide } from "./useWide";

/** The web hides a full page's own menu (Discover, Designs) below this window width */
export const FULL_PAGE_MENU_MIN_WIDTH = 900;

type Slot = { owner: string; node: ReactNode } | null;

let slot: Slot = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function setSlot(owner: string, node: ReactNode) {
  slot = { owner, node };
  emit();
}

function clearSlot(owner: string) {
  if (slot?.owner !== owner) return;
  slot = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => slot;

/** The page-provided menu, or null for the side menu's own list */
export function useSideMenuSlotNode(): ReactNode | null {
  return useSyncExternalStore(subscribe, read, read)?.node ?? null;
}

/**
 * Put `node` in the side panel while this page is in front on a wide
 * window (`minWidth`: a wider window only, as the web's full pages).
 */
export function useSideMenuSlot(node: ReactNode | null, { minWidth = 0 }: { minWidth?: number } = {}) {
  const owner = useId();
  const focused = useIsFocused();
  const { width, height } = useWindowDimensions();
  const active = node != null && focused && isWide(width, height) && width >= minWidth;
  // the node is new on every render of the page: the menu follows the page's state
  useEffect(() => {
    if (active) setSlot(owner, node);
  });
  useEffect(() => {
    if (!active) clearSlot(owner);
  }, [active, owner]);
  useEffect(() => () => clearSlot(owner), [owner]);
}

/** Whether the side menu would show a page's own menu now (for pages that also have the same controls inline) */
export function useHasSideMenuSlot(): boolean {
  return useSyncExternalStore(subscribe, hasSlot, hasSlot);
}

const hasSlot = () => slot != null;
