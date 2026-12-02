import { Trans, useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Text, type TextInputInstance, View } from "react-native";

import { checkBirth } from "@/auth/age";
import { useAuth } from "@/auth/AuthProvider";
import { Captcha, type CaptchaHandle } from "@/auth/Captcha";
import { errorDetails, errorText } from "@/auth/errorText";
import { AuthError } from "@/auth/flow";
import { arrivalHref, joinBody, joinByLink, type JoinOutcome, nameTooShort } from "@/auth/joinByLink";
import { saveSession } from "@/auth/session";
import { useSubmit } from "@/auth/useSubmit";
import { checkEmail } from "@/auth/validate";
import { API_URL, type InstanceConfig, fetchInstanceConfig } from "@/lib/apiUrl";
import { secureStorage } from "@/lib/secureStorage";
import { rememberLink, takeLink } from "@/notifications/pending";
import { fontFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { AuthPage } from "@/ui/auth/AuthPage";
import { BirthMonthField } from "@/ui/auth/BirthMonthField";
import { AuthButton, ErrorBox, FlowActions, FlowLink, FlowLinks, FlowTitle, TextField } from "@/ui/auth/parts";
import { AText } from "@/ui/kit/Text";
import { useInvite } from "@/ui/invite/InviteCard";
import { openExternal } from "@/ui/kit/openLink";

/** A link inside the legal line (web: an <a> in Legal) */
function LegalLink({ url, children }: { url: string; children?: ReactNode }) {
  const { palette } = useTheme();
  const { i18n } = useLingui();
  return (
    <Text accessibilityRole="link" onPress={() => void openExternal(url)} style={{ color: palette.link, fontFamily: fontFamily(i18n.locale, "medium"), textDecorationLine: "underline" }}>
      {children}
    </Text>
  );
}

type Step = { at: "form" } | { at: "check-email" } | { at: "done"; outcome: Extract<JoinOutcome, { kind: "requested" | "refused" }> };

/**
 * Signed out with an invite link, and the server offers the short path
 * (web InvitePage's form): your name, email and month and year of birth
 * make the account, sign it in and join at once. The password comes from
 * the confirmation mail.
 */
export function JoinByLinkScreen({ code }: { code: string }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const { api, acceptLogin } = useAuth();
  const { load } = useInvite(code);
  const [config, setConfig] = useState<InstanceConfig | null>(null);
  const [step, setStep] = useState<Step>({ at: "form" });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [month, setMonth] = useState<number>();
  const [year, setYear] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, string | undefined>>({});
  const { status, error, setError, run } = useSubmit();
  const nameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const captchaRef = useRef<CaptchaHandle>(null);

  useEffect(() => {
    fetchInstanceConfig(API_URL).then(setConfig, () => setConfig(null));
  }, []);

  const data = load.state === "ready" ? load.data : undefined;

  /** Into the app; a kept invite would only open the invite again */
  const enter = async (session: Exclude<JoinOutcome, { kind: "check-email" }>["session"], href?: string) => {
    takeLink();
    if (href) rememberLink(href);
    await acceptLogin({ kind: "success", session });
  };

  async function submit() {
    const minimum = 2;
    const next = {
      name: nameTooShort(name) ? (name.trim() ? t`Use at least ${minimum} characters.` : t`Please fill in this field.`) : undefined,
      email: checkEmail(i18n, email),
      birth: checkBirth(i18n, month, year),
    };
    setChecks(next);
    if (next.name) return nameRef.current?.focus();
    if (next.email) return emailRef.current?.focus();
    if (next.birth || !data) return;
    if (config?.captchaKey && !captcha) {
      setError(new AuthError("CaptchaFailed", "CaptchaFailed", { type: "CaptchaFailed" }));
      return;
    }
    let outcome: JoinOutcome | undefined;
    await run(async () => {
      outcome = await joinByLink(api, joinBody({ email, name, year: Number(year), month: month!, invite: code, captcha }));
    });
    captchaRef.current?.reset();
    if (!outcome) return;
    if (outcome.kind === "check-email") return setStep({ at: "check-email" });
    if (outcome.kind === "joined") return enter(outcome.session, arrivalHref(data.channel_id));
    // kept at once, so the new account is not lost if the app closes here
    await saveSession(secureStorage, outcome.session).catch(() => undefined);
    setStep({ at: "done", outcome });
  }

  if (step.at === "check-email") {
    return (
      <AuthPage switchTo={null}>
        <FlowTitle subtitle={t`We've sent a message to that address. Open it to continue.`}>{t`Check your email`}</FlowTitle>
        <FlowLinks label={t`Use another address`}>
          <FlowLink onPress={() => setStep({ at: "form" })} testID="join-another-address">
            {t`Use another address`}
          </FlowLink>
        </FlowLinks>
      </AuthPage>
    );
  }

  if (step.at === "done") {
    const done = step.outcome;
    const refused = done.kind === "refused";
    return (
      <AuthPage switchTo={null}>
        <View accessibilityRole={refused ? "alert" : "summary"}>
          <FlowTitle subtitle={refused ? errorText(i18n, new AuthError("Unknown", done.kind === "refused" ? (done.error ?? "") : "", { type: (done.kind === "refused" && done.error) || "Unknown" })) : t`You'll join this server as soon as someone who runs it approves you.`}>
            {refused ? t`Your account is ready, but you couldn't join` : t`Request sent`}
          </FlowTitle>
        </View>
        <FlowActions>
          <AuthButton onPress={() => void enter(done.session)} testID="join-open-app">
            {t`Open Zrzur`}
          </AuthButton>
        </FlowActions>
      </AuthPage>
    );
  }

  const clear = (field: string) => checks[field] && setChecks((c) => ({ ...c, [field]: undefined }));
  return (
    <AuthPage switchTo={null}>
      <FlowTitle subtitle={t`Three things and you're in.`}>{data ? t`Joining ${data.server_name}` : t`Loading…`}</FlowTitle>
      <View style={{ gap: 16 }}>
        <TextField
          ref={nameRef}
          label={t`Your name`}
          placeholder={t`What should people call you?`}
          value={name}
          onChangeText={(v) => {
            setName(v);
            clear("name");
          }}
          error={checks.name}
          maxLength={32}
          autoComplete="nickname"
          textContentType="nickname"
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
          testID="join-name"
        />
        <TextField
          ref={emailRef}
          label={t`Email`}
          placeholder={t`Please enter your email.`}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            clear("email");
          }}
          error={checks.email}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="email"
          textContentType="emailAddress"
          keyboardType="email-address"
          inputMode="email"
          testID="join-email"
        />
        <View style={{ gap: 8 }}>
          <BirthMonthField
            month={month}
            year={year}
            onMonth={(m) => {
              setMonth(m);
              clear("birth");
            }}
            onYear={(y) => {
              setYear(y);
              clear("birth");
            }}
            error={checks.birth}
          />
          <AText variant="small" color={palette.fg2}>
            {t`We keep only the month and year. They decide which content you can see.`}
          </AText>
        </View>
        {config?.captchaKey ? <Captcha ref={captchaRef} siteKey={config.captchaKey} onToken={setCaptcha} onError={() => setCaptcha(null)} /> : null}
        {error ? <ErrorBox message={errorText(i18n, error)} details={errorDetails(error)} /> : null}
        <FlowActions back={() => (router.canGoBack() ? router.back() : router.replace("/signup"))} backLabel={t`Back`}>
          <AuthButton status={status} disabled={!data} onPress={submit} testID="join-submit">
            {t`Create account and join`}
          </AuthButton>
        </FlowActions>
        <View style={{ gap: 8 }}>
          <AText variant="small" color={palette.fg2}>
            <Trans>
              By continuing you accept the <LegalLink url="https://zrzur.com/legal/terms">Terms</LegalLink> and the{" "}
              <LegalLink url="https://zrzur.com/legal/community-guidelines">Community Guidelines</LegalLink>, and have read the{" "}
              <LegalLink url="https://zrzur.com/legal/privacy">Privacy Policy</LegalLink>. Zrzur is for people aged 16 and over.
            </Trans>
          </AText>
          <AText variant="small" color={palette.fg2}>
            {t`You'll choose a password from the email we send you. Confirm it within 3 days to keep the account.`}
          </AText>
        </View>
      </View>
    </AuthPage>
  );
}
