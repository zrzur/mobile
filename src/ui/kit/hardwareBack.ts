import { useEffect, useRef } from "react";
import { BackHandler } from "react-native";

/**
 * Android's system Back for a page shown inside another (a role in Roles, the
 * lobby designer in Joining): while `active`, Back runs `onBack` (like the
 * arrow at the page's top) instead of leaving the whole screen.
 */
export function useHardwareBack(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      latest.current();
      return true;
    });
    return () => sub.remove();
  }, [active]);
}
