import { useLingui } from "@lingui/react/macro";
import { useRef, useState } from "react";
import { type TextInputInstance, View } from "react-native";

import type { MfaMethod } from "@/auth/flow";

import { AuthButton, ErrorBox, FlowActions, FlowLink, FlowLinks, FlowTitle, TextField } from "./parts";

/**
 * The second step of signing in, in the sign-in card itself (web
 * FlowMfaStep): the card turns to the code instead of a sheet opening over
 * it (owner, 2026-11-27: never a box on a box). The authenticator app comes
 * first; a recovery code is one link away. A wrong code stays here with its
 * message and an empty field, focused for the next code.
 */
export function FlowMfaStep({
  methods,
  busy,
  error,
  onSubmit,
  onBack,
}: {
  methods: MfaMethod[];
  busy: boolean;
  error?: string;
  /** resolves true when the code was taken */
  onSubmit: (method: MfaMethod, value: string) => Promise<boolean>;
  onBack: () => void;
}) {
  const { t } = useLingui();
  const hasTotp = methods.includes("Totp");
  const hasRecovery = methods.includes("Recovery");
  // only a password left (an older server): ask for it the same way
  const [method, setMethod] = useState<MfaMethod>(hasTotp ? "Totp" : hasRecovery ? "Recovery" : "Password");
  const [value, setValue] = useState("");
  const field = useRef<TextInputInstance>(null);

  async function submit() {
    if (!value.trim() || busy) return;
    const ok = await onSubmit(method, value);
    if (!ok) {
      setValue("");
      field.current?.focus();
    }
  }

  return (
    <>
      <FlowTitle
        subtitle={
          method === "Totp"
            ? t`Enter the 6-digit code from your authenticator app.`
            : method === "Recovery"
              ? t`Enter one of the recovery codes you saved.`
              : undefined
        }
      >
        {t`Confirm it's you`}
      </FlowTitle>
      <View style={{ gap: 16 }}>
        <TextField
          key={method}
          ref={field}
          label={method === "Totp" ? t`Code from your authenticator app` : method === "Recovery" ? t`Recovery code` : t`Password`}
          placeholder={method === "Totp" ? "000000" : undefined}
          value={value}
          onChangeText={setValue}
          password={method === "Password"}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardType={method === "Totp" ? "number-pad" : "default"}
          inputMode={method === "Totp" ? "numeric" : undefined}
          textContentType={method === "Totp" ? "oneTimeCode" : method === "Password" ? "password" : undefined}
          autoComplete={method === "Totp" ? "one-time-code" : "off"}
          returnKeyType="go"
          onSubmitEditing={submit}
          testID="mfa-code"
        />
        {error ? <ErrorBox message={error} /> : null}
        <FlowActions back={onBack}>
          <AuthButton status={busy ? "submitting" : "ready"} disabled={!value.trim()} onPress={submit} testID="mfa-submit">
            {t`Confirm`}
          </AuthButton>
        </FlowActions>
      </View>
      {hasTotp && hasRecovery ? (
        <FlowLinks label={t`Other ways to confirm`}>
          <FlowLink
            testID="mfa-switch"
            onPress={() => {
              setMethod((m) => (m === "Totp" ? "Recovery" : "Totp"));
              setValue("");
            }}
          >
            {method === "Totp" ? t`Use a recovery code instead` : t`Use your authenticator app`}
          </FlowLink>
        </FlowLinks>
      ) : null}
    </>
  );
}
