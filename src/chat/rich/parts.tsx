
import type { ReactNode } from "react";
import { type StyleProp, type TextProps, type TextStyle, View } from "react-native";

import { type Weight } from "@/theme/fonts";

import { Button } from "@/ui/kit/Button";
import { AText } from "@/ui/kit/Text";
import { SheetModal } from "@/ui/kit/Sheet";
import { usePaneWidth } from "@/ui/kit/usePaneWidth";
import { type TypeToken, radius } from "@/theme/tokens";

/** `#RRGGBB` with an alpha, for the web's color-mix() tints */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** The phone's box (web `--z-box-*` at ≤600 px): sheet-group fill, no frame, radius 14 */
export const BOX_RADIUS = radius.lg;

/** Width of the coloured stripe at a card's start (Discord's: 4) */
export const STRIPE = 4;

/**
 * The coloured stripe of an embed or a bot's card, on the side the app's
 * language starts from. Its own box, straight inside: a thick border thins
 * out along the corner. The card cuts it (`overflow: "hidden"`).
 */
export function StartStripe({ colour }: { colour: string }) {
  return <View testID="start-stripe" pointerEvents="none" style={{ position: "absolute", start: 0, top: 0, bottom: 0, width: STRIPE, backgroundColor: colour }} />;
}
/** `--z-radius-sm` */
export const RADIUS_SM = radius.row;

/**
 * The width a message's media and cards may take: the screen less the 12 px
 * gutters, the 48 px avatar column and the 8 px end padding (as MessageRow)
 */
export function useRoom(max = 420) {
  // the chat's own pane (an iPad's wide layout), not the window
  const { width } = usePaneWidth();
  return Math.max(120, Math.min(max, width - 12 * 2 - 48 - 8));
}

/**
 * The kit's AText with a writing direction of its own: `dir` sets the
 * direction of a card's own words; without it the app language decides.
 */
export function RText({
  dir,
  style,
  ...rest
}: {
  variant?: TypeToken;
  size?: number;
  line?: number;
  weight?: Weight;
  color: string;
  dir?: "rtl" | "ltr";
  style?: StyleProp<TextStyle>;
  children: ReactNode;
} & Omit<TextProps, "style">) {
  return <AText {...rest} style={[dir ? { writingDirection: dir, textAlign: dir === "rtl" ? "right" : "left" } : null, style]} />;
}

/**
 * The app's bottom sheet (scrim, 20 px top corners, frame fill, grabber),
 * with a fixed height when the content scrolls itself (GIF grid) and the
 * keyboard pushing it up (poll fields)
 */
export function RichSheet({
  visible,
  onClose,
  children,
  testID,
  height,
  dismissable = true,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
  /** share of the screen, e.g. 0.72; omitted: as tall as the content (≤ 90 %) */
  height?: number;
  /** false while a draft would be lost: the scrim no longer closes it */
  dismissable?: boolean;
}) {
  // Sheet v2's frame: drag to dismiss, keyboard curve, spring in and out
  return (
    <SheetModal visible={visible} onClose={onClose} testID={testID} grabber handleOnly detents={height ? [height] : undefined} maxShare={0.9} dismissible={dismissable}>
      {children}
    </SheetModal>
  );
}

/** A full-width 44 px button for sheet actions (primary = accent fill, tonal otherwise) */
export function SheetButton({
  label,
  onPress,
  primary,
  disabled,
  testID,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  return <Button label={label} onPress={onPress} variant={primary ? "primary" : "tonal"} disabled={disabled} grow testID={testID} />;
}
