/**
 * The app's one dialog (the web Dialog on a phone): a sheet from the bottom
 * with an icon and a title, an error note, the text, a body (fields), then
 * its buttons, full width, the main one first. Every dismissal (scrim, a
 * drag, Back) calls `onClose`.
 *
 *   <Dialog visible title={t`Delete this?`} text={…} onClose={close}
 *     actions={[{ label: t`Delete`, kind: "danger", onPress: del, busy }, { label: t`Cancel`, onPress: close }]} />
 *
 * ConfirmDialog (a question with one confirm button) and the account
 * dialogs (MfaFlow's DialogSheet) are this.
 */
import type { ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";

import type { IconName } from "../Icon";
import { Button } from "./Button";
import { KeyboardScrollView } from "./keyboard";
import { SheetHeader } from "./Layout";
import { SheetModal } from "./Sheet";
import { NoteBox } from "./States";
import { AText } from "./Text";

export type DialogAction = {
  label: string;
  onPress: () => void;
  /** primary = the accent fill, danger = the danger fill, tonal = quiet */
  kind?: "primary" | "danger" | "tonal";
  disabled?: boolean;
  busy?: boolean;
  testID?: string;
};

export function Dialog({
  visible,
  onClose,
  icon,
  title,
  text,
  error,
  actions,
  children,
  dismissible = true,
  role,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  icon?: IconName;
  title: string;
  text?: string;
  error?: string | null;
  actions: DialogAction[];
  children?: ReactNode;
  /** false while something is being done: a drag or a scrim tap does not close it */
  dismissible?: boolean;
  /** "alert": a question that interrupts (read out as such) */
  role?: "alert";
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <SheetModal visible={visible} onClose={onClose} testID={testID} role={role} dismissible={dismissible} handleOnly maxShare={0.88} panelStyle={{ paddingTop: 24 }}>
      {/* the text and fields scroll (keyboard props, the focused field into view); the buttons stay pinned under them */}
      <KeyboardScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 4, gap: 16 }} bounces={false}>
        <SheetHeader title={title} icon={icon} />
        {error ? <NoteBox tone="danger">{error}</NoteBox> : null}
        {text ? (
          <AText variant="body" color={palette.fg2}>
            {text}
          </AText>
        ) : null}
        {children}
      </KeyboardScrollView>
      <View style={{ gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
        {actions.map((a) => (
          <Button key={a.label} testID={a.testID} label={a.label} onPress={a.onPress} variant={a.kind ?? "tonal"} disabled={a.disabled} status={a.busy ? "submitting" : "ready"} fill />
        ))}
      </View>
    </SheetModal>
  );
}
