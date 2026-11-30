import { createContext, useContext } from "react";
import { useWindowDimensions } from "react-native";

/** The width and height from which the tablet layout (rail and side menu always shown) is used */
export const WIDE_MIN_WIDTH = 744;
export const WIDE_MIN_HEIGHT = 500;

/**
 * The web's desktop breakpoint (Breakpoint.ts: tablet is max-width 840 or
 * max-height 600): wider and taller than that, the member list is a column
 * beside the chat; below it, it lies over the chat on demand.
 */
export const DESKTOP_MIN_WIDTH = 841;
export const DESKTOP_MIN_HEIGHT = 601;

/** The wide layout's columns (web: server rail 72, --z-sidebar-width 260, member sidebar 240) */
export const RAIL_WIDTH = 72;
export const SIDEBAR_WIDTH = 260;
export const MEMBER_WIDTH = 240;

/**
 * Tablet layout: 744 px wide and more (every iPad full screen, the iPad
 * mini's 744 portrait too; the web is a tablet from 601). It follows the window, so iPad Split
 * View, Slide Over and Stage Manager switch between the phone layout (1/3,
 * 1/2 and the narrow 2/3 panes) and the tablet one as the window changes.
 * A phone turned sideways (Android: no portrait lock there) is wide but
 * short, and keeps the phone layout.
 */
export function isWide(width: number, height: number) {
  return width >= WIDE_MIN_WIDTH && height >= WIDE_MIN_HEIGHT;
}

/** The web's desktop layout (an iPad in landscape, a large Stage Manager window) */
export function isDesktop(width: number, height: number) {
  return width >= DESKTOP_MIN_WIDTH && height >= DESKTOP_MIN_HEIGHT;
}

export function useWide() {
  const { width, height } = useWindowDimensions();
  return isWide(width, height);
}

/** "phone", "tablet" (wide, member list on demand) or "desktop" (member column), from the window */
export function useLayoutKind(): "phone" | "tablet" | "desktop" {
  const { width, height } = useWindowDimensions();
  if (!isWide(width, height)) return "phone";
  return isDesktop(width, height) ? "desktop" : "tablet";
}


/**
 * True inside the page pane of the wide layout (beside the side menu, not
 * in a modal): its top already sits 8 px under the status bar on a hairline,
 * so a screen header there is the web's 56 px, and a page the menu opened
 * needs no Back arrow to an empty page (ui/app/parts ScreenHeader).
 */
export const WidePaneContext = createContext(false);

export function useInWidePane() {
  return useContext(WidePaneContext);
}
