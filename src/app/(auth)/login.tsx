import { InviteBanner } from "@/ui/auth/InviteBanner";
import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { type TextInputInstance, View } from "react-native";

import { useAuth } from "@/auth/AuthProvider";
import { Captcha, type CaptchaHandle } from "@/auth/Captcha";
import { deviceName } from "@/auth/deviceName";
import { errorDetails, errorText } from "@/auth/errorText";
import { type AccountRestriction, type MfaMethod, login, submitMfa, toAuthError } from "@/auth/flow";
import { useSubmit } from "@/auth/useSubmit";
import { checkEmail, required } from "@/auth/validate";
import { API_URL, fetchInstanceConfig } from "@/lib/apiUrl";
import { AuthPage } from "@/ui/auth/AuthPage";
import { FlowMfaStep } from "@/ui/auth/FlowMfaStep";
import { FlowRestricted } from "@/ui/auth/FlowRestricted";
import {
  AuthButton,
  ErrorBox,
  FlowActions,
  FlowLink,
  FlowLinks,
  FlowTitle,
  TextField,
} from "@/ui/auth/parts";

/** Log in (web: FlowLogin), with the "logged out" state and the second step */
export default function Login() {
  const { t, i18n } = useLingui();
  const { api, acceptLogin, mfa, cancelMfa, sessionEnded, dismissSessionEnded } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [checks, setChecks] = useState<{ email?: string; password?: string }>({});
  const [captchaKey, setCaptchaKey] = useState<string>();
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [mfaError, setMfaError] = useState<string>();
  const [mfaBusy, setMfaBusy] = useState(false);
  // a banned or suspended account: the card says so instead of the form (web FlowRestricted)
  const [restricted, setRestricted] = useState<{ restriction?: AccountRestriction } | null>(null);
  const { status, error, run } = useSubmit();
  const passwordRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const captchaRef = useRef<CaptchaHandle>(null);
  // "Keep my account" was pressed: the sign-in again, and its code step, cancel the deletion
  const keepAccount = useRef(false);

  if (sessionEnded) {
    return (
      <AuthPage>
        <FlowTitle
          subtitle={t`Your session ended, possibly because you logged out on another device. Log in again to continue.`}
        >
          {t`You've been logged out`}
        </FlowTitle>
        <FlowActions>
          <AuthButton onPress={dismissSessionEnded} testID="login-again">
            {t`Log in again`}
          </AuthButton>
        </FlowActions>
      </AuthPage>
    );
  }

  if (restricted) {
    return (
      <AuthPage>
        <FlowRestricted
          restriction={restricted.restriction}
          onBack={() => {
            keepAccount.current = false;
            setRestricted(null);
          }}
          onKeep={keepIt}
        />
      </AuthPage>
    );
  }

  /**
   * "Keep my account" (Zrzur 26.5): the same sign-in again, now cancelling
   * the deletion; the code is asked again if the account has one
   */
  async function keepIt() {
    setRestricted(null);
    await signIn(true);
  }

  /** The form's own sign-in: never cancels a deletion by itself */
  const submit = () => signIn(false);

  async function signIn(keep: boolean) {
    keepAccount.current = keep;
    const next = { email: checkEmail(i18n, email), password: required(i18n, password) };
    setChecks(next);
    if (next.email) return emailRef.current?.focus();
    if (next.password) return passwordRef.current?.focus();
    await run(async () => {
      try {
        const result = await login(api, {
          email,
          password,
          friendlyName: deviceName(i18n),
          captcha: captcha ?? undefined,
          keepAccount: keepAccount.current,
        });
        const outcome = await acceptLogin(result);
        if (outcome === "disabled") setRestricted({ restriction: result.kind === "disabled" ? result.restriction : undefined });
      } catch (err) {
        const failure = toAuthError(err);
        // many wrong passwords: the server asks for the security check
        if (failure.type === "CaptchaFailed") {
          const config = await fetchInstanceConfig(API_URL).catch(() => null);
          if (config?.captchaKey) setCaptchaKey(config.captchaKey);
        }
        captchaRef.current?.reset();
        throw failure;
      }
    });
  }

  async function confirmMfa(method: MfaMethod, value: string): Promise<boolean> {
    if (!mfa) return false;
    setMfaBusy(true);
    setMfaError(undefined);
    try {
      const result = await submitMfa(api, {
        ticket: mfa.ticket,
        method,
        value,
        friendlyName: deviceName(i18n),
        keepAccount: keepAccount.current,
      });
      const outcome = await acceptLogin(result);
      if (outcome === "disabled") setRestricted({ restriction: result.kind === "disabled" ? result.restriction : undefined });
      return true;
    } catch (err) {
      setMfaError(errorText(i18n, toAuthError(err)));
      return false;
    } finally {
      setMfaBusy(false);
    }
  }

  // the second step turns the card (web FlowMfaStep); Back returns to the form
  if (mfa) {
    return (
      <AuthPage>
        <FlowMfaStep
          key={mfa.ticket}
          methods={mfa.methods}
          busy={mfaBusy}
          error={mfaError}
          onSubmit={confirmMfa}
          onBack={() => {
            cancelMfa();
            setMfaError(undefined);
          }}
        />
      </AuthPage>
    );
  }

  return (
    <AuthPage>
      <FlowTitle greeting subtitle={t`Log in to pick up right where you left off.`}>{t`Welcome back`}</FlowTitle>
      <InviteBanner />
      <View style={{ gap: 16 }}>
        <TextField
          ref={emailRef}
          label={t`Email`}
          placeholder={t`Please enter your email.`}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            if (checks.email) setChecks((c) => ({ ...c, email: undefined }));
          }}
          error={checks.email}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          inputMode="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          testID="login-email"
        />
        <TextField
          ref={passwordRef}
          label={t`Password`}
          placeholder={t`Enter your current password.`}
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            if (checks.password) setChecks((c) => ({ ...c, password: undefined }));
          }}
          error={checks.password}
          password
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          testID="login-password"
        />
        {/* the one help link, small and under the field it is about (owner: few buttons) */}
        <View style={{ alignItems: "flex-end", marginTop: -8 }}>
          <FlowLink onPress={() => router.push({ pathname: "/reset" })} testID="link-reset">
            {t`Forgot password?`}
          </FlowLink>
        </View>
        {captchaKey ? (
          <Captcha ref={captchaRef} siteKey={captchaKey} onToken={setCaptcha} onError={() => setCaptcha(null)} />
        ) : null}
        {error ? <ErrorBox message={errorText(i18n, error)} details={errorDetails(error)} /> : null}
        <FlowActions>
          <AuthButton status={status} onPress={submit} testID="login-submit">
            {t`Log in`}
          </AuthButton>
        </FlowActions>
      </View>
      {/* sending the email again is offered only to an account that is not activated yet */}
      {error?.code === "UnverifiedAccount" ? (
        <FlowLinks label={t`Account help`}>
          <FlowLink onPress={() => router.push("/resend")} testID="link-resend">
            {t`Resend verification`}
          </FlowLink>
        </FlowLinks>
      ) : null}
    </AuthPage>
  );
}
