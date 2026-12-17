/**
 * GestureRoot: the gesture-handler root view. One sits at the app root
 * (src/app/_layout.tsx); every RN `Modal` is its own native root on iOS, so
 * each Modal-based surface (Sheet, ConfirmDialog, viewers, pickers) puts one
 * directly inside the Modal too. Without it, pans and swipes inside silently
 * never fire.
 *
 * It is also where a tap on empty space closes the keyboard, app-wide (see
 * kit/keyboard): it claims a touch only while the keyboard is up and only
 * when nothing deeper (a button, a row, a field, a scroll view) handled it.
 *
 * Inside a Modal it also holds that window's toast layer (kit/toast), so a
 * note sent while a sheet is open shows above the sheet. The app's root one
 * passes `toasts={false}`: its layer sits inside the theme, in the layout.
 */
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { dismissKeyboardResponder } from "./keyboard";
import { ScreenEdges } from "./screenInsets";
import { ToastLayer } from "./toast";

export function GestureRoot({ children, style, toasts = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; toasts?: boolean }) {
  return (
    <GestureHandlerRootView style={[{ flex: 1 }, style]} {...dismissKeyboardResponder}>
      {/* a Modal covers the whole screen, even one opened from the tablet's page pane */}
      <ScreenEdges>
        {children}
        {toasts ? <ToastLayer /> : null}
      </ScreenEdges>
    </GestureHandlerRootView>
  );
}
