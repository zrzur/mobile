/**
 * iOS screen sharing: the broadcast picker mounted for the call
 * (ui/ScreenSharePicker.tsx) and opening it from the call (call.ts).
 * undefined: none mounted; null: mounted, its tag not known.
 */
import { showScreenPicker } from "./native";

let pickerTag: number | null | undefined;

export function setScreenPickerTag(tag: number | null | undefined) {
  pickerTag = tag;
}

/** Opens the system's "Screen Broadcast" picker; false when none is mounted */
export function openScreenPicker(): boolean {
  return showScreenPicker(pickerTag);
}
