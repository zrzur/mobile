import { useLingui } from "@lingui/react/macro";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useIsFocused } from "expo-router";
import { useRef } from "react";
import { Linking, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { APPROVAL_HREF, codeFromScan, handScannedCode } from "@/auth/qrSignIn";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { ScreenHeader } from "@/ui/app/parts";
import { AText, Button, EmptyState } from "@/ui/kit";
import { buzz } from "@/ui/kit/haptics";

/** The square the code is read in (the camera reads the whole view; this guides the aim) */
const FRAME = 248;

/**
 * "Sign in on a computer" (proposal 0058 D2): the camera reads the QR the
 * Zrzur app on a computer shows, then the approval screen asks for the
 * number beside it. The camera runs only while this screen is in front, and
 * only this exact link shape is ever taken (qrSignIn codeFromScan).
 */
export default function QrScanner() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const focused = useIsFocused();
  const [permission, request] = useCameraPermissions();
  // one code per visit: the scanner reports the same code many times a second
  const taken = useRef(false);

  function onScan(data: string) {
    if (taken.current) return;
    const code = codeFromScan(data);
    if (!code) return;
    taken.current = true;
    buzz("selection");
    // in memory only: the approval screen takes no code from an address
    handScannedCode(code);
    router.replace(APPROVAL_HREF as never);
  }

  const header = (
    <ScreenHeader back modal>
      <AText variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>
        {t`Sign in on a computer`}
      </AText>
    </ScreenHeader>
  );

  if (!permission?.granted) {
    const asked = permission && !permission.canAskAgain;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
        {header}
        <EmptyState
          icon="desktop"
          title={t`Scan the code on your computer`}
          text={
            asked
              ? t`Zrzur needs the camera to read the code. Allow it in your phone's settings.`
              : t`Zrzur uses the camera only on this screen, to read the code. Nothing is recorded.`
          }
          action={
            permission ? (
              <Button
                label={asked ? t`Open settings` : t`Allow camera`}
                onPress={() => void (asked ? Linking.openSettings() : request())}
                testID="qr-camera-allow"
              />
            ) : null
          }
          testID="qr-camera-ask"
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      {header}
      <View style={{ flex: 1, padding: 16, gap: 20, alignItems: "center" }}>
        <View
          style={{ width: FRAME + 32, height: FRAME + 32, borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#000" }}
          testID="qr-camera"
        >
          {focused ? (
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={({ data }) => onScan(data)}
            />
          ) : null}
          {/* the aim: a rounded outline in the accent colour */}
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 16,
              start: 16,
              width: FRAME,
              height: FRAME,
              borderRadius: radius.lg,
              borderWidth: 2,
              borderColor: palette.accent,
            }}
          />
        </View>
        <View style={{ gap: 6, maxWidth: 360 }}>
          <AText variant="subheading" weight="bold" color={palette.header} style={{ textAlign: "center" }}>
            {t`Scan the code on your computer`}
          </AText>
          <AText variant="label" color={palette.fg2} style={{ textAlign: "center" }}>
            {t`On the computer, open Zrzur and choose Sign in with your phone.`}
          </AText>
          <AText variant="caption" color={palette.muted} style={{ textAlign: "center" }}>
            {t`Only scan a code on your own screen. Never scan a code someone sent you.`}
          </AText>
        </View>
      </View>
    </SafeAreaView>
  );
}
