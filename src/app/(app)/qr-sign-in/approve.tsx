import { useLingui } from "@lingui/react/macro";
import { ApiError } from "@zrzur/sdk";
import { Redirect, router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { allowFailure, type AllowFailure, type HandoffLook, platformLabel, type QrRequest, readRequest, takeScannedCode } from "@/auth/qrSignIn";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { ScreenHeader } from "@/ui/app/parts";
import { AText, Button, Card, EmptyState, Icon, Skeleton } from "@/ui/kit";
import { buzz } from "@/ui/kit/haptics";

/** Leave the screen: back where it was opened, else home */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/home");
}

type State =
  | { kind: "loading" }
  | { kind: "ready"; request: QrRequest }
  | { kind: "failed"; failure: AllowFailure | "unknown"; detail?: string }
  | { kind: "done"; request: QrRequest };

/**
 * Approve a computer's QR sign-in (proposal 0058 D2): which computer asks,
 * a warning, then the three numbers. Only a code this app's scanner has just
 * read gets here (takeScannedCode, once, in memory); opened any other way the
 * screen goes back to the scanner, so a sent link can never ask for approval.
 *
 * Before: which computer asks,
 * a warning, then the three numbers. The right one signs the computer in
 * with its own new session; a wrong one ends the code on the server, so the
 * computer has to show a new one.
 */
export default function QrApprove() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  // the scanned code, taken once when the screen opens
  const [code] = useState(() => takeScannedCode());
  const [state, setState] = useState<State>({ kind: "loading" });
  const [picked, setPicked] = useState<number>();

  useEffect(() => {
    if (!code) return;
    let alive = true;
    client.api
      .get(`/auth/session/handoff/${code}` as never)
      .then((raw: unknown) => {
        if (!alive) return;
        const request = readRequest(raw);
        setState(request ? { kind: "ready", request } : { kind: "failed", failure: "unknown" });
      })
      .catch((err: unknown) => {
        if (!alive) return;
        const type = err instanceof ApiError ? err.type : undefined;
        setState({ kind: "failed", failure: type === "NotFound" ? "expired" : "other", detail: err instanceof ApiError ? describeError(err) : undefined });
      });
    return () => {
      alive = false;
    };
  }, [client, code]);

  async function choose(number: number, request: QrRequest) {
    if (picked !== undefined) return;
    setPicked(number);
    try {
      await client.api.post(`/auth/session/handoff/${code}/allow` as never, { number } as never);
      buzz("success");
      setState({ kind: "done", request });
    } catch (err) {
      buzz("error");
      const type = err instanceof ApiError ? err.type : undefined;
      // a wrong number ends the handoff on the server; an account that may
      // not sign others in yet leaves it: read it again to tell which
      const look: HandoffLook =
        type === "InvalidOperation"
          ? await client.api.get(`/auth/session/handoff/${code}` as never).then(
              () => "there" as const,
              (again: unknown) => (again instanceof ApiError && again.type === "NotFound" ? "gone" : "unknown"),
            )
          : "unknown";
      setState({ kind: "failed", failure: allowFailure(type, look), detail: err instanceof ApiError ? describeError(err) : undefined });
    }
  }

  if (!code) return <Redirect href={"/qr-sign-in" as never} />;

  // the computer's name in this phone's language, from its platform only
  // (the server takes no free text for a QR sign-in)
  const computerName = (request: QrRequest) => {
    const platform = platformLabel(request.platform);
    return t`Zrzur for ${platform}`;
  };

  const header = (
    <ScreenHeader back={leave} modal>
      <AText variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>
        {t`Sign in on a computer`}
      </AText>
    </ScreenHeader>
  );

  const failureText = (failure: AllowFailure | "unknown", detail?: string) => {
    switch (failure) {
      case "expired":
        return t`This code ran out or was already used. Show a new code on the computer and scan it again.`;
      case "wrong-number":
        return t`That number did not match the computer, so the code was cancelled to keep your account safe. Show a new code on the computer and scan it again.`;
      case "not-allowed":
        return t`This account can't sign in other devices yet. Confirm your email first.`;
      case "uncertain":
        return t`Zrzur could not be reached, so it is not clear whether the computer was signed in. Look under Sessions before you scan again.`;
      case "unknown":
        return t`This is not a Zrzur sign-in code.`;
      default:
        return detail ?? t`Something went wrong.`;
    }
  };

  let body;
  if (state.kind === "loading") {
    body = (
      <View style={{ alignItems: "center", gap: 12, paddingTop: 32 }} testID="qr-loading" accessibilityLabel={t`Loading…`}>
        <Skeleton width={48} height={48} />
        <Skeleton width="60%" height={20} />
        <Skeleton width="80%" height={16} />
      </View>
    );
  } else if (state.kind === "failed") {
    body = (
      <EmptyState
        icon="warning"
        // it may have worked: "can't sign in" would contradict the text under it
        title={state.failure === "uncertain" ? t`Not clear if the computer was signed in` : t`Can't sign in`}
        text={failureText(state.failure, state.detail)}
        alert
        action={
          // wraps: in German on a 320 dp phone the two buttons ran past the page's edges
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12 }}>
            {state.failure === "uncertain" ? (
              <Button
                label={t`Open Sessions`}
                variant="tonal"
                onPress={() => router.replace({ pathname: "/user-settings/[section]", params: { section: "sessions" } })}
                testID="qr-open-sessions"
              />
            ) : null}
            <Button label={t`Scan again`} onPress={() => router.replace("/qr-sign-in" as never)} testID="qr-rescan" />
          </View>
        }
        testID="qr-failed"
      />
    );
  } else if (state.kind === "done") {
    body = (
      <EmptyState
        icon="desktop"
        title={t`Signed in`}
        text={t`${computerName(state.request)} is now signed in to your account. You can sign it out at any time under Sessions.`}
        action={<Button label={t`Done`} onPress={leave} testID="qr-done" />}
        testID="qr-done-state"
      />
    );
  } else {
    const { request } = state;
    body = (
      <View style={{ gap: 20 }}>
        <View style={{ alignItems: "center", gap: 8, paddingTop: 8 }}>
          <Icon name="desktop" size="art" color={palette.iconMuted} />
          <AText autoDir variant="subheading" weight="bold" color={palette.header} numberOfLines={2} style={{ alignSelf: "stretch", textAlign: "center" }}>
            {computerName(request)}
          </AText>
          {/* stretch: centred, Android measured the Arabic line short and dropped its last word */}
          <AText variant="label" color={palette.fg2} style={{ alignSelf: "stretch", textAlign: "center" }}>
            {t`wants to sign in to your Zrzur account`}
          </AText>
        </View>

        <Card>
          <AText variant="smallLoose" weight="semibold" color={palette.fg2} accessibilityRole="header">
            {t`Choose the number shown on the computer`}
          </AText>
          <View style={{ flexDirection: "row", gap: 12 }} accessibilityRole="radiogroup">
            {request.choices.map((n) => {
              const chosen = picked === n;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: chosen, disabled: picked !== undefined }}
                  accessibilityLabel={String(n)}
                  disabled={picked !== undefined}
                  onPress={() => void choose(n, request)}
                  testID={`qr-number-${n}`}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 72,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: radius.md,
                    borderWidth: chosen ? 2 : 1,
                    borderColor: chosen ? palette.accent : palette.outlineBorder,
                    backgroundColor: pressed ? palette.navSelected : palette.frame,
                    opacity: picked !== undefined && !chosen ? 0.5 : 1,
                    transform: [{ scale: pressed ? 0.97 : 1 }],
                  })}
                >
                  {/* digits stay left to right in Arabic too */}
                  <AText variant="display" weight="bold" color={palette.header} style={{ writingDirection: "ltr", fontVariant: ["tabular-nums"] }}>
                    {String(n)}
                  </AText>
                </Pressable>
              );
            })}
          </View>
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="warning" size="md" color={palette.warningText} />
              <AText variant="caption" color={palette.fg2} style={{ flexShrink: 1 }}>
                {t`Only continue if you are in front of this computer yourself. Never for a code someone sent you.`}
              </AText>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name={request.sameNetwork ? "wifi-high" : "globe"} size="md" color={palette.muted} />
              <AText variant="caption" color={palette.muted} style={{ flexShrink: 1 }}>
                {request.sameNetwork ? t`The computer is on the same network as this phone.` : t`The computer is on another network than this phone.`}
              </AText>
            </View>
          </View>
        </Card>
        <Button label={t`Cancel`} variant="outline" fill onPress={leave} disabled={picked !== undefined} testID="qr-cancel" />
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      {header}
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>{body}</ScrollView>
    </SafeAreaView>
  );
}
