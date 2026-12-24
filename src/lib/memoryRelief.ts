/**
 * Low RAM: decoded pictures are the biggest thing the app keeps in memory.
 * When the app goes to the background, or the system says memory is short,
 * the picture memory cache is emptied. The files stay in the disk cache, so
 * nothing is fetched again: a picture is only decoded again when it is seen.
 * A phone that keeps the app in the background is also less likely to end it.
 */
import { Image } from "expo-image";
import { AppState, type AppStateStatus } from "react-native";

/** Empty the picture memory cache (a failure is harmless: the next try comes soon) */
export function relieveMemory() {
  void Image.clearMemoryCache().catch(() => undefined);
}

/** Starts listening; returns the function that stops it */
export function attachMemoryRelief(): () => void {
  const change = AppState.addEventListener("change", (next: AppStateStatus) => {
    if (next === "background") relieveMemory();
  });
  const warning = AppState.addEventListener("memoryWarning", relieveMemory);
  return () => {
    change.remove();
    warning.remove();
  };
}
