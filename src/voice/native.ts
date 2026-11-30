/**
 * LiveKit on the phone, loaded only where its native code is there: a
 * development or store build with @livekit/react-native-webrtc. Expo Go has
 * no such module, so nothing is required there and the voice screens show
 * "Voice isn't available right now" instead of crashing. The web preview
 * uses native.web.ts.
 */
import { type HostComponent, NativeModules, Platform, type ViewProps } from "react-native";

import type * as LiveKitClient from "livekit-client";
import type * as LiveKitNative from "@livekit/react-native";

export type VoiceRuntime = {
  lk: typeof LiveKitClient;
  rn: typeof LiveKitNative;
};

let cached: VoiceRuntime | null | undefined;

/** Whether this build carries the native voice modules */
export function hasNativeVoice(): boolean {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return false;
  return !!NativeModules.LKRNWebRTCModule || !!NativeModules.WebRTCModule || !!NativeModules.LivekitReactNativeModule;
}

/** LiveKit, or null where this build has no native voice */
export function voiceRuntime(): VoiceRuntime | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (!hasNativeVoice()) return cached;
  try {
    // required here, not imported: the modules' own top level touches the
    // native side, which Expo Go does not have
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rn = require("@livekit/react-native") as typeof LiveKitNative;
    rn.registerGlobals();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const lk = require("livekit-client") as typeof LiveKitClient;
    cached = { lk, rn };
  } catch (error) {
    console.warn("[voice] LiveKit could not load", error);
    cached = null;
  }
  return cached;
}

/**
 * Whether this build can share the screen: Android (MediaProjection), and
 * iPhone and iPad with the broadcast picker of LiveKit's WebRTC (the
 * ScreenShareExtension target, plugins/withScreenShareExtension.js)
 */
export function canShareScreen(): boolean {
  if (!hasNativeVoice()) return false;
  if (Platform.OS === "android") return true;
  return Platform.OS === "ios" && !!NativeModules.LKRNScreenCapturePickerViewManager;
}

let picker: HostComponent<ViewProps> | null | undefined;

/** iOS: the system broadcast picker's view (LiveKit's ScreenCapturePickerView), or null */
export function screenCapturePickerView(): HostComponent<ViewProps> | null {
  if (picker !== undefined) return picker;
  picker = null;
  if (Platform.OS !== "ios" || !canShareScreen() || !voiceRuntime()) return picker;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    picker = (require("@livekit/react-native-webrtc") as { ScreenCapturePickerView: HostComponent<ViewProps> }).ScreenCapturePickerView;
  } catch (error) {
    console.warn("[voice] screen picker could not load", error);
  }
  return picker;
}

/**
 * iOS: opens the system broadcast picker (the one mounted last); false when
 * there is none. The person then starts the broadcast in it.
 */
export function showScreenPicker(tag: number | null | undefined): boolean {
  const manager = NativeModules.LKRNScreenCapturePickerViewManager as { show?: (tag: number) => void } | undefined;
  if (tag === undefined || !manager?.show) return false;
  // the native side presses the picker it made last; the tag is only passed on
  manager.show(tag ?? 0);
  return true;
}
