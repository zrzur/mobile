import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import { Captcha, type CaptchaHandle } from "@/auth/Captcha";
import { describeError } from "@/auth/errorText";
import { timeLeft } from "@/auth/joinByLink";
import { mapMailProvider } from "@/auth/mailProvider";
import { useClient } from "@/client/ClientProvider";
import { useSolid } from "@/sdk/bridge";
import { API_URL, fetchInstanceConfig } from "@/lib/apiUrl";
import { useTheme } from "@/theme/ThemeProvider";
import { Sheet } from "@/ui/kit/Sheet";
import { AText } from "@/ui/kit/Text";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { openExternal } from "@/ui/kit/openLink";
import { showSnack } from "@/ui/notices/snack";

type Account = { email: string; confirm_by?: string | null };

/** A link of the strip (web: an <a> in Links, 600, accent text) */
function StripLink({ label, onPress, accessibilityLabel, testID }: { label: string; onPress: () => void; accessibilityLabel?: string; testID?: string }) {
  const { palette } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="link" accessibilityLabel={accessibilityLabel} onPress={onPress} hitSlop={4} style={{ minHeight: 44, justifyContent: "center" }}>
      {({ pressed }) => (
        <AText variant="small" weight="semibold" color={palette.accentText} style={pressed ? { textDecorationLine: "underline" } : undefined}>
          {label}
        </AText>
      )}
    </Pressable>
  );
}

/**
 * Shown across the top of the app to an account made from an invite link
 * until its email is confirmed (web: ConfirmEmailStrip): what to do, by
 * when, and a way to the mail. It goes away by itself once the address is
 * confirmed, also on another device (looked at again when the app returns).
 */
function ConfirmEmailStrip() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const client = useClient();
  const connected = useSolid(useCallback(() => client.ready(), [client]));
  const [account, setAccount] = useState<Account>();
  const [resending, setResending] = useState(false);
  const pending = !!account?.confirm_by;
  const pendingRef = useRef(pending);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  useEffect(() => {
    if (!connected) return;
    let live = true;
    const load = () =>
      (client.api.get("/auth/account/" as never) as Promise<unknown>).then(
        (answer) => live && setAccount(answer as Account),
        // not now: the next look tries again
        () => undefined,
      );
    void load();
    // confirmed in the mail app: look again on return
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && pendingRef.current) void load();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [client, connected]);

  if (!account?.confirm_by) return null;
  const left = timeLeft(account.confirm_by);
  const provider = mapMailProvider(account.email);
  return (
    <View
      testID="confirm-email"
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
      style={{
        paddingTop: insets.top,
        paddingStart: insets.left + 16,
        paddingEnd: insets.right + 16,
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 12,
        backgroundColor: palette.field,
        borderBottomWidth: 1,
        borderBottomColor: palette.borderSubtle,
      }}
    >
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 240, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Icon name="envelope" size="lg" color={palette.warningText} />
        <AText variant="small" color={palette.fg} style={{ flex: 1 }}>
          {left.unit === "days" ? t`Confirm your email within ${plural(left.count, { one: "# day", other: "# days" })} to keep this account.` : t`Confirm your email within ${plural(left.count, { one: "# hour", other: "# hours" })} to keep this account.`}
        </AText>
      </View>
      <View style={{ flexDirection: "row", gap: 16, marginStart: "auto" }}>
        {provider ? <StripLink label={t`Open mail`} onPress={() => void openExternal(provider[1])} testID="confirm-email-open" /> : null}
        <StripLink label={t`Send again`} accessibilityLabel={t`Send the email again`} onPress={() => setResending(true)} testID="confirm-email-resend" />
      </View>
      {resending ? <ResendSheet email={account.email} onClose={() => setResending(false)} /> : null}
    </View>
  );
}

/**
 * "Send again" (web: the strip's link to /login/resend). Signed in, the
 * phone cannot open the sign-in pages: the same request goes from a sheet,
 * with the security check when the server asks for one.
 */
function ResendSheet({ email, onClose }: { email: string; onClose: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [siteKey, setSiteKey] = useState<string>();
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const captchaRef = useRef<CaptchaHandle>(null);

  useEffect(() => {
    fetchInstanceConfig(API_URL).then((c) => setSiteKey(c.captchaKey), () => undefined);
  }, []);

  const send = async () => {
    if (busy || (siteKey && !captcha)) return;
    setBusy(true);
    setError(undefined);
    try {
      await client.api.post("/auth/account/reverify" as never, { email, ...(captcha ? { captcha } : {}) } as never);
      onClose();
      showSnack({ message: t`Check your email` });
    } catch (err) {
      setError(describeError(err));
      captchaRef.current?.reset();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible onClose={onClose} testID="confirm-email-sheet">
      <AText variant="bodyLarge" weight="semibold" color={palette.header} accessibilityRole="header">
        {t`Resend verification`}
      </AText>
      <AText variant="small" color={palette.fg2}>
        {email}
      </AText>
      {siteKey ? <Captcha ref={captchaRef} siteKey={siteKey} onToken={setCaptcha} onError={() => setCaptcha(null)} /> : null}
      {error ? (
        <AText variant="small" color={palette.danger} accessibilityRole="alert">
          {error}
        </AText>
      ) : null}
      <Button label={t`Resend`} onPress={() => void send()} status={busy ? "submitting" : "ready"} disabled={!!siteKey && !captcha} fill testID="confirm-email-send" />
    </Sheet>
  );
}

/**
 * The signed-in app under the strip. The pages get a safe area of their own
 * (measured below the strip), so their headers do not leave room for the
 * status bar twice; with no strip it is the window's, as before.
 */
export function ConfirmEmailFrame({ children }: { children: ReactNode }) {
  return (
    <View style={{ flex: 1 }}>
      <ConfirmEmailStrip />
      <SafeAreaProvider style={{ flex: 1 }}>{children}</SafeAreaProvider>
    </View>
  );
}
