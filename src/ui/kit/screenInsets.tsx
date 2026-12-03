/**
 * The screen's edges, for pages in the tablet layout's page pane.
 *
 * The wide layout (app/(app)/_layout) pads its row by the screen's safe area
 * and gives the page pane its own SafeAreaProvider, so a page's SafeAreaView
 * there pads only by what the pane itself covers (nothing at the bottom):
 * with the screen's provider a tablet page took the status bar and the
 * taskbar a second time, and the message box floated a taskbar's height over
 * the bottom (owner, 2026-12-03). On a phone the pane is the whole screen and
 * nothing changes.
 *
 * Two things still count from the screen itself:
 * - the keyboard: its height is measured from the screen bottom, so in the
 *   pane it counts from the pane's bottom, `paneBottom` higher (kit/keyboard);
 * - a window of its own (every RN Modal: sheets, dialogs, pickers) covers the
 *   whole screen wherever it is opened from, so <ScreenEdges> (in GestureRoot)
 *   gives what is inside the screen's insets again.
 */
import { createContext, type ReactNode, useContext } from "react";
import { type EdgeInsets, SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";

type Edges = {
  /** the screen's safe area (null outside the wide layout's pane: the provider's are the screen's) */
  screen: EdgeInsets | null;
  /** how far the pane ends above the screen bottom (0 on a phone and in a window of its own) */
  paneBottom: number;
};

const EdgesContext = createContext<Edges>({ screen: null, paneBottom: 0 });

/** Around the page pane: the screen's insets and where the pane ends */
export function PaneEdges({ screen, paneBottom, children }: { screen: EdgeInsets; paneBottom: number; children: ReactNode }) {
  return <EdgesContext.Provider value={{ screen, paneBottom }}>{children}</EdgesContext.Provider>;
}

/** Inside a window of its own (a Modal): the screen's insets again, and no pane under it */
export function ScreenEdges({ children }: { children: ReactNode }) {
  const { screen } = useContext(EdgesContext);
  if (!screen) return <>{children}</>;
  return (
    <SafeAreaInsetsContext.Provider value={screen}>
      <EdgesContext.Provider value={{ screen, paneBottom: 0 }}>{children}</EdgesContext.Provider>
    </SafeAreaInsetsContext.Provider>
  );
}

/** How far the view's container (the pane) ends above the screen bottom */
export function usePaneBottom(): number {
  return useContext(EdgesContext).paneBottom;
}

/** The screen's bottom inset (the navigation bar or taskbar), wherever this is drawn */
export function useScreenBottomInset(fallback: number): number {
  return useContext(EdgesContext).screen?.bottom ?? fallback;
}

/**
 * The screen's safe area, for a component that draws its own full-screen
 * Modal and reads the insets before it (outside the Modal's GestureRoot).
 * In the tablet's page pane the provider's insets are the pane's.
 */
export function useScreenInsets(): EdgeInsets {
  const own = useSafeAreaInsets();
  return useContext(EdgesContext).screen ?? own;
}
