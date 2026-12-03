import { useSyncExternalStore } from "react";

/**
 * One question at a time in the app's own dialog (AppDialogHost), for code
 * that is not a screen: leaving a form with unsaved changes, a link that
 * leaves the app, a change that did not go through. Android's
 * system alert looked like another app (grey box, capital letters).
 */
export type AppDialog = {
  title: string;
  text?: string;
  confirm: string;
  /** false: a note with one button (OK) */
  cancel?: string | false;
  danger?: boolean;
  onConfirm: () => void;
};

let current: AppDialog | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function showAppDialog(dialog: AppDialog) {
  current = dialog;
  emit();
}

export function closeAppDialog() {
  current = null;
  emit();
}

export function useAppDialog(): AppDialog | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
    () => current,
  );
}
