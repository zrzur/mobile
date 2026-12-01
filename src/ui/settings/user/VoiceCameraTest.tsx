import { useLingui } from "@lingui/react/macro";
import type { MediaStream, RTCView as RTCViewType, mediaDevices as MediaDevicesType } from "@livekit/react-native-webrtc";
import { requestCameraPermissionsAsync } from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";

import { callActive } from "@/media/playback";
import { explainPermission, permissionOutcome } from "@/lib/permissions";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { Button } from "@/ui/kit/Button";
import { hasNativeVoice } from "@/voice/native";

import { ControlRow, SettingsSection } from "../parts";

type Status = "off" | "starting" | "on" | "failed" | "in-call";
type WebRtc = { mediaDevices: typeof MediaDevicesType; RTCView: typeof RTCViewType };

let webrtc: WebRtc | null | undefined;

/**
 * The native WebRTC module, or null where this build has none (Expo Go, the
 * web preview, Jest): required here, not imported, like voice/native.ts
 */
function loadWebRtc(): WebRtc | null {
  if (webrtc !== undefined) return webrtc;
  webrtc = null;
  if (!hasNativeVoice()) return webrtc;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@livekit/react-native-webrtc") as WebRtc;
    webrtc = mod?.mediaDevices ? mod : null;
  } catch (error) {
    console.warn("[camera test] WebRTC could not load", error);
  }
  return webrtc;
}

/** Let the camera go */
function release(stream: MediaStream | undefined) {
  for (const track of stream?.getTracks() ?? []) {
    try {
      track.stop();
    } catch {
      // stopped already
    }
  }
  try {
    stream?.release();
  } catch {
    // released already
  }
}

/**
 * Camera test (web: CameraTestOptions): see yourself at the size a call
 * sends (720p). Nothing is recorded or sent, and the camera is let go as
 * soon as the preview stops, the page closes or the app goes away. Only in
 * a build with the native call modules; a call holds the camera, so the
 * test waits until it is over.
 */
export function VoiceCameraTest() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [status, setStatus] = useState<Status>("off");
  const [size, setSize] = useState<string>();
  const [stream, setStream] = useState<MediaStream>();
  const opened = useRef<MediaStream | undefined>(undefined);
  const wanted = useRef(false);
  const runtime = loadWebRtc();

  const stop = () => {
    wanted.current = false;
    release(opened.current);
    opened.current = undefined;
    setStream(undefined);
    setSize(undefined);
    setStatus("off");
  };

  useEffect(() => {
    // the camera is never held in the background
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" && opened.current) stop();
    });
    return () => {
      sub.remove();
      wanted.current = false;
      release(opened.current);
      opened.current = undefined;
    };
  }, []);

  if (!runtime) return null;

  const start = async () => {
    if (callActive()) {
      setStatus("in-call");
      return;
    }
    wanted.current = true;
    setStatus("starting");
    try {
      const outcome = permissionOutcome(await requestCameraPermissionsAsync());
      if (outcome !== "granted") {
        explainPermission("camera-call", outcome);
        throw new Error("camera permission");
      }
      // what a call captures (web rtc/state.tsx videoCaptureDefaults)
      const media = await runtime.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } });
      // stopped while the camera was opening
      if (!wanted.current) {
        release(media);
        return;
      }
      opened.current = media;
      const settings = media.getVideoTracks()[0]?.getSettings() as { width?: number; height?: number } | undefined;
      setSize(settings?.width && settings.height ? `${settings.width} × ${settings.height}` : undefined);
      setStream(media);
      setStatus("on");
    } catch (error) {
      console.warn("[camera test]", error);
      if (wanted.current) setStatus("failed");
      wanted.current = false;
    }
  };

  const idle = status === "off" || status === "failed" || status === "in-call";
  const description =
    status === "failed"
      ? t`The camera could not be opened. Check that Zrzur may use it and that no other app holds it.`
      : status === "in-call"
        ? t`The camera test can't run during a call.`
        : status === "on" && size
          ? t`What others see in a call: ${size}.`
          : t`See yourself as others do in a call.`;
  const { RTCView } = runtime;

  return (
    <SettingsSection title={t`Camera`} description={t`Nothing is recorded or sent.`}>
      <RowGroup>
        <ControlRow
          first
          icon="video-camera"
          title={t`Check your camera`}
          description={description}
          control={
            <Button
              size="sm"
              variant={idle ? "primary" : "tonal"}
              label={idle ? t`Start` : t`Stop`}
              disabled={status === "starting"}
              onPress={() => (idle ? void start() : stop())}
              testID="voice-camera-test"
            />
          }
        />
        {status === "on" && stream ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
            <RTCView
              streamURL={stream.toURL()}
              mirror
              objectFit="cover"
              accessibilityLabel={t`Camera preview`}
              style={{ width: "100%", maxWidth: 480, aspectRatio: 16 / 9, borderRadius: radius.lg, overflow: "hidden", backgroundColor: palette.field }}
              testID="voice-camera-preview"
            />
          </View>
        ) : null}
      </RowGroup>
    </SettingsSection>
  );
}
