/**
 * Android: a call goes on while the app is in the background, like Discord.
 *
 * Leaving the app for another one dropped the call and then the whole
 * connection (owner, 2026-12-04): Android pauses a background app that runs
 * no foreground service, and React Native stops its JS timers, so neither
 * the gateway's heartbeat nor LiveKit's pings were sent. While a call is on,
 * the app's own native module (modules/call-service) shows the "in a call"
 * notification (with Disconnect) and runs a headless JS task, which keeps
 * the timers going until the call ends.
 *
 * iOS needs nothing here: the call's audio session (UIBackgroundModes audio)
 * keeps the app running. Expo Go has no such module and goes on as before.
 */
import { useLingui } from "@lingui/react/macro";
import { requireOptionalNativeModule } from "expo";
import { useEffect } from "react";
import { AppRegistry, Platform } from "react-native";

import { useChannel } from "@/client/hooks";

import { call, callStore } from "./call";
import { keepsAppAwake } from "./logic";
import { useStoreFields } from "./store";
import { useCallName } from "./ui/useCall";
import { useVoiceText } from "./ui/text";

type CallServiceModule = {
  start(title: string, text: string, leave: string, group: string, since: number): boolean;
  stop(): void;
  addListener(event: "onLeave", listener: () => void): { remove(): void };
};

/** The headless task's name (CallServiceModule.KEEP_ALIVE_TASK) */
const KEEP_ALIVE_TASK = "ZrzurCallKeepAlive";

const native = Platform.OS === "android" ? requireOptionalNativeModule<CallServiceModule>("ZrzurCallService") : null;

// the task does nothing but last: while it runs, React Native keeps the timers going
if (native) {
  AppRegistry.registerHeadlessTask(KEEP_ALIVE_TASK, () => () =>
    new Promise<void>((resolve) => {
      if (!keepsAppAwake(callStore.get().status)) return resolve();
      const off = callStore.subscribe(() => {
        if (keepsAppAwake(callStore.get().status)) return;
        off();
        resolve();
      });
    }),
  );
}

/** Mounted once for the signed-in app (next to the call overlay) */
export function CallKeepAlive() {
  const { t } = useLingui();
  const { status: statusText } = useVoiceText();
  const s = useStoreFields(callStore, ["status", "channelId", "startedAt"] as const);
  const name = useCallName(useChannel(s.channelId));
  const on = keepsAppAwake(s.status);
  const text = statusText(s.status);
  const leave = t`Disconnect`;
  const group = t`Calls`;

  // "Disconnect" on the notification
  useEffect(() => {
    if (!native) return;
    const sub = native.addListener("onLeave", () => call.leave());
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!native) return;
    if (!on) {
      native.stop();
      return;
    }
    // shown again whenever the words change (connecting → connected, a renamed channel)
    native.start(name || group, text, leave, group, s.startedAt ?? Date.now());
  }, [on, name, text, leave, group, s.startedAt]);

  // the app is closed while a call is on: the notification goes with it
  useEffect(() => () => native?.stop(), []);

  return null;
}
