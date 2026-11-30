import { createContext, createElement, type ReactNode, useCallback, useContext, useState } from "react";
import { type LayoutChangeEvent, useWindowDimensions } from "react-native";

/**
 * The width a screen is given, not the window's. On an iPad in the wide
 * layout (ui/app/useWide.ts) the rail and side menu take about 372 px, so a
 * screen that sizes itself from the window draws too wide for its pane.
 *
 * Put `onLayout` on the screen's own container; until it has been measured
 * the width is the one a parent shares through `PaneWidthProvider`, else
 * the last pane measured at this window width (the next screen in the same
 * pane starts right), else the window's.
 */

const PaneWidthContext = createContext<number | undefined>(undefined);

/** The last measured pane, for the first frame of the next screen */
let last = { window: 0, width: 0 };

/** The width the first frame uses, before the container is measured (pure, tested) */
export function paneFallback(windowWidth: number, shared: number | undefined, previous: { window: number; width: number }): number {
  if (shared && shared > 0) return shared;
  if (previous.window === windowWidth && previous.width > 0 && previous.width <= windowWidth) return previous.width;
  return windowWidth;
}

export function usePaneWidth(): { width: number; onLayout: (e: LayoutChangeEvent) => void } {
  const window = useWindowDimensions().width;
  const shared = useContext(PaneWidthContext);
  const [measured, setMeasured] = useState<{ window: number; width: number }>();
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const width = Math.round(e.nativeEvent.layout.width);
      if (width <= 0) return;
      last = { window, width };
      setMeasured((m) => (m?.width === width && m.window === window ? m : { window, width }));
    },
    [window],
  );
  // a window that changed (rotation, Split View) is measured again; until then the fallback
  const width = measured && measured.window === window ? measured.width : paneFallback(window, shared, last);
  return { width, onLayout };
}

/** Share a measured pane width with everything inside it */
export function PaneWidthProvider({ width, children }: { width: number; children: ReactNode }) {
  return createElement(PaneWidthContext.Provider, { value: width }, children);
}
