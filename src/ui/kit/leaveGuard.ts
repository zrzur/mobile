/**
 * Leaving a form with unsaved changes.
 *
 *   useLeaveGuard(dirty)  on a screen with a form: while `dirty`, Back, the
 *                         header arrow, the swipe-back edge and a modal's
 *                         swipe-down stop and ask (the native stack keeps the
 *                         screen); "Discard" leaves anyway.
 *   confirmDiscard(go)    the same question for a form inside a Modal
 *                         (event editor): calls `go` when the person discards.
 *
 * Asked in the app's own dialog (appDialog.ts), not Android's grey system
 * alert: "Discard changes?", what is lost, Discard and Keep editing.
 */
import { msg } from "@lingui/core/macro";
import { usePreventRemove } from "expo-router";

import { i18n } from "@/i18n/i18n";

import { showAppDialog } from "./appDialog";

export function confirmDiscard(go: () => void) {
  // the dialog gives the warning tap as it opens
  showAppDialog({
    title: i18n._(msg`Discard changes?`),
    text: i18n._(msg`What you entered here will be lost.`),
    confirm: i18n._(msg`Discard`),
    cancel: i18n._(msg`Keep editing`),
    onConfirm: go,
  });
}

export function useLeaveGuard(dirty: boolean) {
  usePreventRemove(dirty, ({ repeat }) => confirmDiscard(repeat));
}
