import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";

/**
 * Running inside Expo Go (local testing with `expo start --go`), not the app
 * itself. Expo Go on Android has no push notifications since SDK 53: the
 * notifications module throws as soon as it is used there, so the app
 * leaves notifications off in that case. (The same check the notifications
 * module makes; `Constants.executionEnvironment` says "bare" in Expo Go.)
 */
export const inExpoGo = isRunningInExpoGo();

/** Push notifications can work here (not Expo Go on Android) */
export const pushAvailable = !(inExpoGo && Platform.OS === "android");
