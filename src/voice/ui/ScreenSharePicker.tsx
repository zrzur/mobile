import { useEffect, useRef, useState } from "react";
import { findNodeHandle, Platform } from "react-native";

import { callStore } from "../call";
import { screenCapturePickerView } from "../native";
import { setScreenPickerTag } from "../screenPicker";
import { useStore } from "../store";

/**
 * iPhone and iPad: the system broadcast picker LiveKit's WebRTC opens for
 * screen sharing (an RPSystemBroadcastPickerView, preferring this app's
 * ScreenShareExtension). It has to be in the view tree to be opened, so it
 * is mounted, hidden, while there is a call; "Share screen" opens it.
 */
export function ScreenSharePicker() {
  const inCall = useStore(callStore, (s) => s.status !== "idle");
  if (Platform.OS !== "ios" || !inCall) return null;
  return <HiddenPicker />;
}

function HiddenPicker() {
  // loaded once, on the first call (Expo Go has no such native view)
  const [Picker] = useState(screenCapturePickerView);
  const ref = useRef(null);
  useEffect(() => {
    if (!Picker) return;
    setScreenPickerTag(findNodeHandle(ref.current));
    return () => setScreenPickerTag(undefined);
  }, [Picker]);
  if (!Picker) return null;
  return (
    <Picker
      ref={ref}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", top: 0, start: 0, width: 1, height: 1, opacity: 0 }}
    />
  );
}
