/**
 * Picture-in-picture for a shared screen being watched (like YouTube: leave
 * the app and the video keeps playing in a small window).
 *
 * Android: while someone else shares their screen in your call, the app's
 * window may become the small window (Android 12+ by itself when you go
 * Home, older versions on your leave; modules/call-service). While it is
 * small, this draws the shared screen alone over the whole app, no buttons.
 *
 * iOS: the shared screen's own view starts picture-in-picture when the app
 * goes to the background (ScreenStage: LiveKit's iosPIP); nothing here.
 */
import { requireOptionalNativeModule } from "expo";
import { useEffect, useMemo } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { call, callStore } from "./call";
import { voiceRuntime } from "./native";
import { pipShape, pipShare } from "./pipLogic";
import { remoteShares } from "./screenFocus";
import { createStore, useStore } from "./store";

type PipModule = {
  setPictureInPicture(enabled: boolean, width: number, height: number): boolean;
  isInPictureInPicture(): boolean;
  addListener(event: "onPictureInPicture", listener: (e: { active: boolean }) => void): { remove(): void };
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<PipModule>("ZrzurCallService") : null;

/** The share the call shows large (ScreenStage tells it), so the small window shows the same one */
export const shownLargeStore = createStore<string | undefined>(undefined);

/** Whether the app is the small window now (Android) */
export const pipActiveStore = createStore<boolean>(false);

/** Whether picture-in-picture can be offered in this build */
export function pipAvailable(): boolean {
  return Platform.OS === "ios" || !!native;
}

/** The shared screen the small window shows, if any */
export function usePipShare(): string | undefined {
  const key = useStore(callStore, (s) => remoteShares(s.tiles).join(","));
  const shownLarge = useStore(shownLargeStore, (s) => s);
  const shares = useMemo(() => (key ? key.split(",") : []), [key]);
  return pipShare(shares, shownLarge);
}

/**
 * Mounted once (app layout): offers the small window while a share is
 * watched, and fills it with that share while it is open.
 */
export function PipController() {
  const share = usePipShare();
  const active = useStore(pipActiveStore, (s) => s);
  // the share's size arrives with its first frames: asked again when the tiles change
  const tiles = useStore(callStore, (s) => s.tiles);
  const size = share ? call.videoSize(share, "screen") : undefined;
  const shape = pipShape(size);

  useEffect(() => {
    if (!native) return;
    const sub = native.addListener("onPictureInPicture", (e) => pipActiveStore.set(!!e.active));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!native) return;
    native.setPictureInPicture(!!share, shape.width, shape.height);
  }, [share, shape.width, shape.height, tiles]);

  // off when the controller goes (signed out, app closed)
  useEffect(() => () => void native?.setPictureInPicture(false, 16, 9), []);

  if (!native || !active) return null;
  return <PipStage id={share} />;
}

/** The small window's content: the shared screen alone, letterboxed on black */
function PipStage({ id }: { id: string | undefined }) {
  const VideoView = voiceRuntime()?.rn.VideoView;
  useStore(callStore, (s) => s.tiles);
  const track = id ? call.videoTrack(id, "screen") : undefined;
  return (
    <View testID="voice-pip-stage" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#000", zIndex: 1000, elevation: 1000 }]}>
      {VideoView && track ? <VideoView videoTrack={track} objectFit="contain" style={StyleSheet.absoluteFill} /> : null}
    </View>
  );
}

/** Keeps "shown large" in step with the call screen's choice */
export function useTellShownLarge(id: string | undefined) {
  useEffect(() => {
    shownLargeStore.set(id);
    return () => {
      if (shownLargeStore.get() === id) shownLargeStore.set(undefined);
    };
  }, [id]);
}
