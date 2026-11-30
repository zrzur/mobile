/**
 * Settings in two panes on a wide window (web settings _layout: Sidebar and
 * Content). The section list sits in the side panel (ui/app/sideMenuSlot),
 * 260 px like the web's settings sidebar; the chosen page fills the pane
 * beside it. A pick swaps the page in place (no history piles up); a page
 * with unsaved changes asks first, as leaving it would.
 */
import { router } from "expo-router";
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";

import { confirmDiscard } from "@/ui/kit/leaveGuard";

type Shell = {
  /** a top-level page's Back: in two panes it is not drawn (the list is beside it) */
  rootBack: () => void;
  /** the open page's save bar reports unsaved changes */
  reportDirty: (dirty: boolean) => void;
};

const ShellContext = createContext<Shell | null>(null);

/** Leave settings: back where they were opened from, or Home */
export function leaveSettings() {
  if (router.canGoBack()) router.back();
  else router.replace("/home");
}

/** Inside the two-pane settings (null on a phone) */
export function useSettingsShellContext() {
  return useContext(ShellContext);
}

/** The shell's state for a settings route: the context to provide and the guard for picks */
export function useSettingsShell() {
  const dirty = useRef(false);
  const value = useMemo<Shell>(
    () => ({
      rootBack: leaveSettings,
      reportDirty: (next) => {
        dirty.current = next;
      },
    }),
    [],
  );
  /** Run `go` (another page) now, or after "Discard" when the page has unsaved changes */
  const guard = useCallback((go: () => void) => {
    if (!dirty.current) return go();
    confirmDiscard(() => {
      dirty.current = false;
      go();
    });
  }, []);
  return { value, guard };
}

export function SettingsShellProvider({ value, children }: { value: Shell; children: ReactNode }) {
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

/** For the save bar: tell the shell while there are unsaved changes */
export function useReportDirty(dirty: boolean) {
  const shell = useContext(ShellContext);
  useEffect(() => {
    if (!shell) return;
    shell.reportDirty(dirty);
    return () => shell.reportDirty(false);
  }, [shell, dirty]);
}
