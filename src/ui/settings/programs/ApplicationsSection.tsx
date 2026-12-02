import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Button } from "@/ui/kit/Button";
import { Sheet } from "@/ui/kit/Sheet";
import { AText } from "@/ui/kit/Text";
import { BadgeMark } from "@/ui/profile/parts";

import { InlineError, SettingsSection } from "../parts";
import { Pill } from "../user/profile-parts";
import { type BadgeApplication, OPEN_STATUSES, PROGRAM_BADGE, canAppeal, failureCode, programsApi } from "./programsApi";
import { useProgramText } from "./useProgramText";

/**
 * Your badge program applications (web MyApplications): where each stands,
 * the reasons of a decision in your language, and what you can do next
 * (continue a draft, withdraw, appeal a refusal once within 30 days).
 */
export function ApplicationsSection({
  applications,
  onContinue,
  onChanged,
}: {
  applications: BadgeApplication[];
  onContinue: (application: BadgeApplication) => void;
  onChanged: () => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const words = useProgramText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [appealing, setAppealing] = useState<BadgeApplication>();

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      onChanged();
    } catch (err) {
      setError(words.failure(failureCode(err)) ?? describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const tone = (a: BadgeApplication) => (a.status === "Approved" ? "accent" : a.status === "Refused" || a.status === "MoreInfo" ? "danger" : "neutral");

  return (
    <SettingsSection title={t`Your applications`} description={t`Reviews happen when a volunteer is free; there is no promised date. Only you and the reviewers see what you sent.`}>
      <InlineError message={error} />
      <RowGroup>
        {applications.map((a, i) => {
          const meta: string[] = [];
          if (a.decided_at) meta.push(t`Decided ${words.date(a.decided_at)}`);
          else if (a.submitted_at) meta.push(t`Sent ${words.date(a.submitted_at)}`);
          if (canAppeal(a)) meta.push(t`You can appeal until ${words.date(a.appeal_until)}`);
          if (a.status === "Refused" && a.reapply_after) meta.push(t`Apply again from ${words.date(a.reapply_after)}`);
          if (a.appeal) meta.push(a.appeal.status === "Open" ? t`Appeal sent` : a.appeal.status === "Upheld" ? t`Appeal accepted` : t`Appeal not accepted`);
          if (a.status === "Approved" && a.next_review_at) meta.push(t`Next check around ${words.date(a.next_review_at)}`);
          const continuable = a.status === "Draft" || a.status === "MoreInfo";
          const withdrawable = OPEN_STATUSES.includes(a.status);
          return (
            <View
              key={a._id}
              testID={`application-${a._id}`}
              style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: palette.borderSubtle }}
            >
              <BadgeMark id={PROGRAM_BADGE[a.program]} size={32} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                  <AText variant="label" weight="semibold" color={palette.fg} style={{ flexShrink: 1 }}>
                    {a.target_name && a.program !== "content_creator" ? `${words.program(a.program)} · ${a.target_name}` : words.program(a.program)}
                  </AText>
                  <Pill label={words.status(a.status)} tone={tone(a)} />
                </View>
                {a.creator ? (
                  <AText variant="small" color={palette.muted}>
                    {`${words.platform(a.creator.platform, a.creator.platform_name)} · ${a.creator.url}`}
                  </AText>
                ) : null}
                {a.reasons.map((code) => (
                  <AText key={code} variant="small" color={palette.fg2}>
                    {`• ${words.reason(code)}`}
                  </AText>
                ))}
                {a.note ? (
                  <AText variant="small" color={palette.fg2} autoDir>
                    {a.note}
                  </AText>
                ) : null}
                {a.status === "Ended" && a.end_reason ? (
                  <AText variant="small" color={palette.fg2}>
                    {words.ended(a.end_reason)}
                  </AText>
                ) : null}
                {meta.length ? (
                  <AText variant="small" color={palette.muted}>
                    {meta.join(" · ")}
                  </AText>
                ) : null}
                {continuable || canAppeal(a) || withdrawable ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 4 }}>
                    {continuable ? <Button label={t`Continue`} variant="tonal" size="sm" disabled={busy} onPress={() => onContinue(a)} testID={`application-continue-${a._id}`} /> : null}
                    {canAppeal(a) ? <Button label={t`Appeal`} variant="tonal" size="sm" disabled={busy} onPress={() => setAppealing(a)} testID={`application-appeal-${a._id}`} /> : null}
                    {withdrawable ? (
                      <Button
                        label={t`Withdraw`}
                        accessibilityLabel={t`Withdraw the application`}
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onPress={() => void run(() => programsApi.withdraw(client, a._id))}
                        testID={`application-withdraw-${a._id}`}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
      </RowGroup>
      {appealing ? (
        <AppealSheet
          application={appealing}
          onClose={() => setAppealing(undefined)}
          onSent={() => {
            setAppealing(undefined);
            onChanged();
          }}
        />
      ) : null}
    </SettingsSection>
  );
}

/** One appeal against a refusal, with your reasons */
function AppealSheet({ application, onClose, onSent }: { application: BadgeApplication; onClose: () => void; onSent: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const words = useProgramText();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const send = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await programsApi.appeal(client, application._id, text);
      onSent();
    } catch (err) {
      setError(words.failure(failureCode(err)) ?? describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible onClose={onClose} dismissible={!busy && !text.trim()} testID="application-appeal">
      <AText variant="subheadingTight" weight="semibold" color={palette.header} accessibilityRole="header">
        {t`Appeal the decision`}
      </AText>
      <AText variant="smallLoose" color={palette.fg2}>
        {t`You can appeal once. Say what the team missed or what changed; a person reads it.`}
      </AText>
      <TextField label={t`Your appeal`} value={text} onChangeText={setText} maxLength={2000} multiline style={{ minHeight: 96, textAlignVertical: "top" }} testID="application-appeal-text" />
      <InlineError message={error} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}>
        <Button label={t`Cancel`} variant="tonal" size="sm" onPress={onClose} />
        <Button label={t`Send appeal`} size="sm" disabled={busy || text.trim().length < 20} status={busy ? "submitting" : "ready"} onPress={() => void send()} testID="application-appeal-send" />
      </View>
    </Sheet>
  );
}
