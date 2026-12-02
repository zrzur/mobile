import { ConfirmDialog } from "@/ui/settings/parts";
import { closeAppDialog, useAppDialog } from "@/ui/kit/appDialog";

/** Draws the question asked with showAppDialog (one at a time) */
export function AppDialogHost() {
  const dialog = useAppDialog();
  return (
    <ConfirmDialog
      visible={!!dialog}
      title={dialog?.title ?? ""}
      text={dialog?.text}
      confirm={dialog?.confirm ?? ""}
      cancel={dialog?.cancel}
      danger={dialog?.danger ?? true}
      onConfirm={() => dialog?.onConfirm()}
      onClose={closeAppDialog}
    />
  );
}
