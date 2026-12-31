/**
 * Toasts: the app's short notes ("Copied", "Saved", "That didn't work"), on
 * Sonner (sonner-native). One call from anywhere: `showToast(text)`,
 * `showToast(text, "error")`.
 *
 * Every native root has its own layer: the app's root (ToastLayer in the root
 * layout) and each RN Modal (sheets, dialogs, viewers, the call), because on
 * Android a Modal is a window of its own and covers anything drawn under it.
 * Each GestureRoot inside a Modal mounts one; a toast goes to the layer opened
 * last, so a note sent from a sheet shows above that sheet.
 *
 * Design rules: a quiet theme surface (no washed-out fill), round corners, a
 * small coloured dot for the kind (no check mark, no icon on a disc), at the
 * top where neither the keyboard nor the composer hides it; swipe up to close.
 */
import { useLingui } from "@lingui/react";
import { useEffect, useId } from "react";
import { AccessibilityInfo, ActivityIndicator, Platform, View } from "react-native";
import { toast, Toaster } from "sonner-native";

import { describeError } from "@/auth/errorText";
import { useTheme } from "@/theme/ThemeProvider";
import { fontFamily } from "@/theme/fonts";
import { radius } from "@/theme/tokens";

import { haptics } from "./haptics";

export type ToastKind = "note" | "success" | "error" | "warning";

/* ---------- the layers, newest last ---------- */

const layers: string[] = [];

function topLayer(): string | undefined {
  return layers[layers.length - 1];
}

/** For tests: which layer a toast goes to now */
export function activeToastLayer(): string | undefined {
  return topLayer();
}

/**
 * Show a short note for about 3.5 s. Errors buzz once. The same text twice in
 * a row replaces the first instead of stacking.
 */
export function showToast(text: string, kind: ToastKind = "note") {
  if (!text) return;
  const options = { id: `${kind}:${text}`, toasterId: topLayer() };
  // VoiceOver does not read the toast's live region (Android's TalkBack does)
  if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(text);
  if (kind === "error") {
    haptics.error();
    toast.error(text, options);
  } else if (kind === "success") toast.success(text, options);
  else if (kind === "warning") toast.warning(text, options);
  else toast(text, options);
}

/** Say why something failed (describeError's words) as an error toast */
export function showError(err: unknown) {
  showToast(describeError(err), "error");
}

/** Close every toast (on sign-out, say) */
export function clearToasts() {
  toast.dismiss();
}

/* ---------- the layer ---------- */

function Dot({ color }: { color: string }) {
  return <View style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: color }} />;
}

/**
 * One toast layer for this native root. Mount it once at the app root and
 * once inside each Modal (GestureRoot does that for Modals).
 */
export function ToastLayer() {
  const id = `toasts-${useId()}`;
  const { palette } = useTheme();
  const { i18n } = useLingui();

  useEffect(() => {
    layers.push(id);
    return () => {
      const at = layers.lastIndexOf(id);
      if (at >= 0) layers.splice(at, 1);
    };
  }, [id]);

  return (
    <Toaster
      id={id}
      position="top-center"
      duration={3500}
      visibleToasts={3}
      swipeToDismissDirection="up"
      theme={palette.dark ? "dark" : "light"}
      // the Modal's own window is above the overlay on iOS: draw in place there
      fullWindowOverlay={false}
      icons={{
        success: <Dot color={palette.online} />,
        error: <Dot color={palette.danger} />,
        warning: <Dot color={palette.warningText} />,
        info: <Dot color={palette.accent} />,
        loading: <ActivityIndicator size="small" color={palette.fg2} />,
      }}
      toastOptions={{
        style: {
          backgroundColor: palette.floating,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: palette.popoverBorder,
          paddingVertical: 12,
          paddingHorizontal: 16,
          shadowColor: palette.shadow,
          shadowOpacity: 0.35,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
        },
        toastContentStyle: { gap: 12, alignItems: "center" },
        titleStyle: {
          color: palette.fg,
          fontFamily: fontFamily(i18n.locale, "medium"),
          fontWeight: undefined,
          fontSize: 15,
          lineHeight: 21,
          textAlign: "auto",
        },
        descriptionStyle: { color: palette.fg2, fontFamily: fontFamily(i18n.locale), textAlign: "auto" },
      }}
    />
  );
}
