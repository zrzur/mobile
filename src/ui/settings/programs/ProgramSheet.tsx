import { useLingui } from "@lingui/react/macro";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { TextField } from "@/ui/auth/parts";
import { Button } from "@/ui/kit/Button";
import { Sheet } from "@/ui/kit/Sheet";
import { AText } from "@/ui/kit/Text";
import { copyToClipboard } from "@/ui/kit/share";
import { BadgeMark } from "@/ui/profile/parts";

import { InlineError } from "../parts";
import { CheckBox, ChipChoice, Loading } from "../server/controls";
import { ProgramChecklist } from "./ProgramChecklist";
import {
  type BadgeApplication,
  CREATOR_CATEGORIES,
  CREATOR_PLATFORMS,
  type CreatorCategory,
  type CreatorPlatform,
  PROGRAM_BADGE,
  type ProgramEligibility,
  type ProgramId,
  type ProgramTarget,
  channelFrom,
  channelReady,
  editableStatus,
  failureCode,
  programsApi,
  splitLines,
} from "./programsApi";
import { useProgramText } from "./useProgramText";

const AREA = { minHeight: 96, textAlignVertical: "top" as const };

/**
 * Apply for a badge program (web ProgramDialog), as a bottom sheet: pick
 * your server or bot, read the checklist the server measured (in your
 * language), write what it is, prove control of the domain (Verified
 * Server) and send it. A draft can be picked up again from "Your
 * applications".
 *
 * Content Creator is about you: name one channel or profile on another
 * platform, its kind of content and recent works, put the code you get in
 * its description or a pinned post, and send. A person on the team opens
 * the channel, looks for the code and checks the numbers and the quality;
 * Zrzur never connects to the platform.
 */
export function ProgramSheet({
  program,
  application: initial,
  target: fixedTarget,
  onClose,
}: {
  program: ProgramId;
  /** continue this application (a draft, or one the team asked more of) */
  application?: BadgeApplication;
  /** the server or bot it is about, when opened from its own settings: no picker then */
  target?: string;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const words = useProgramText();

  const creator = program === "content_creator";
  const kind = program === "verified_bot" ? "bot" : "server";
  const channel = initial?.creator;

  const [application, setApplication] = useState(initial);
  // Content Creator is about you: no server or bot to choose
  const [target, setTarget] = useState(initial?.target_id ?? fixedTarget ?? (creator ? "@me" : ""));
  const [exception, setException] = useState(initial?.exception ?? false);
  const [statement, setStatement] = useState(initial?.statement ?? "");
  const [links, setLinks] = useState((initial?.links ?? []).join("\n"));
  const [authorized, setAuthorized] = useState(initial?.authorized ?? false);
  const [method, setMethod] = useState<"dns" | "website">("dns");
  const [platform, setPlatform] = useState<CreatorPlatform | "">(channel?.platform ?? "");
  const [platformName, setPlatformName] = useState(channel?.platform_name ?? "");
  const [channelUrl, setChannelUrl] = useState(channel?.url ?? "");
  const [category, setCategory] = useState<CreatorCategory | "">(channel?.category ?? "");
  const [works, setWorks] = useState((channel?.works ?? []).join("\n"));
  const [schedule, setSchedule] = useState(channel?.schedule ?? "");
  const [domain, setDomain] = useState(initial?.ownership?.domain ?? "");
  const [code, setCode] = useState<string>();
  const [profileCode, setProfileCode] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  // your servers or bots (undefined: loading); only when there is something to pick
  const pick = !creator && !fixedTarget;
  const [targets, setTargets] = useState<ProgramTarget[]>();
  useEffect(() => {
    if (!pick) return;
    let live = true;
    programsApi
      .targets(client)
      .then((list) => {
        if (!live) return;
        const mine = list.filter((entry) => entry.kind === kind);
        setTargets(mine);
        // one server or bot: chosen for you
        if (mine.length === 1) setTarget((now) => now || mine[0].id);
      })
      .catch(() => live && setTargets([]));
    return () => {
      live = false;
    };
  }, [client, pick, kind]);

  // what the server measured for the chosen one
  const [checklist, setChecklist] = useState<ProgramEligibility>();
  const [measure, setMeasure] = useState(0);
  useEffect(() => {
    if (!target) return;
    let live = true;
    programsApi
      .eligibility(client, program, target, exception)
      .then((result) => live && setChecklist(result))
      .catch((err: unknown) => live && setError(words.failure(failureCode(err)) ?? describeError(err)));
    return () => {
      live = false;
    };
    // words changes every render; the language does not change while this is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, program, target, exception, measure]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      setError(words.failure(failureCode(err)) ?? describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const channelFields = creator ? channelFrom({ platform, platformName, url: channelUrl, category, works, schedule }) : undefined;
  const fields = () => ({
    statement,
    links: splitLines(links),
    authorized,
    ...(channelFields ? { creator: channelFields } : {}),
  });

  /** The draft, made or brought up to date with the form */
  const draft = async () => {
    const next = application
      ? await programsApi.edit(client, application._id, fields())
      : await programsApi.create(client, { program, target_id: target, exception, ...fields() });
    setApplication(next);
    return next;
  };

  const editable = editableStatus(application?.status);
  const ownershipNeeded = program === "verified_server";
  const ownership = application?.ownership;
  const proven = !!ownership?.verified_at;
  const formShown = !!application || (!!checklist?.can_apply && !!target);
  const ready =
    !busy && !!target && authorized && statement.trim().length >= 20 && (!ownershipNeeded || proven) && (!creator || channelReady(channelFields, !!ownership));

  return (
    <Sheet visible onClose={onClose} dismissible={!busy} maxShare={0.92} testID={`program-sheet-${program}`}>
      <AText variant="subheadingTight" weight="semibold" color={palette.header} accessibilityRole="header">
        {t`Apply for ${words.program(program)}`}
      </AText>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <BadgeMark id={PROGRAM_BADGE[program]} size={32} />
        <AText variant="smallLoose" color={palette.fg2} style={{ flex: 1 }}>
          {t`Meeting the numbers only lets you apply. A person on the Zrzur team reviews every application. Zrzur is run by volunteers, so we can't promise when.`}
        </AText>
      </View>

      {sent ? (
        <>
          <AText variant="label" color={palette.fg} accessibilityRole="alert" testID="program-sent">
            {t`Sent. A volunteer on the team reviews it when they can; you will get a message with the decision and its reasons.`}
          </AText>
          <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
            <Button label={t`Done`} size="sm" onPress={onClose} testID="program-done" />
          </View>
        </>
      ) : (
        <>
          {pick ? (
            targets === undefined ? (
              <Loading />
            ) : !targets.length ? (
              <AText variant="smallLoose" color={palette.fg2} accessibilityRole="alert">
                {kind === "bot" ? t`Only the owner of a bot can apply. You don't own a bot yet.` : t`Only the owner of a server can apply. You don't own a server yet.`}
              </AText>
            ) : (
              <Locked locked={!!application}>
                <ChipChoice label={kind === "bot" ? t`Your bot` : t`Your server`} value={target} options={targets.map((entry) => ({ value: entry.id, label: entry.name }))} onChange={setTarget} />
              </Locked>
            )
          ) : null}

          {program === "verified_server" && !application ? (
            <CheckRow
              on={exception}
              onChange={setException}
              label={t`We are an official organisation below the member numbers. A senior team member and a second person decide, with documented proof; being well known is not proof.`}
              testID="program-exception"
            />
          ) : null}

          {target && checklist ? (
            <View style={{ gap: 8 }}>
              <Heading>{t`What the server measured`}</Heading>
              <ProgramChecklist program={program} eligibility={checklist} />
            </View>
          ) : null}

          {formShown ? (
            <>
              {creator ? (
                <View style={{ gap: 12 }} testID="program-channel">
                  <Heading>{t`Your channel`}</Heading>
                  <AText variant="smallLoose" color={palette.fg2}>
                    {t`One channel or profile on one platform: followers on different platforms are not added together. Any kind of legitimate content counts; a genre is never a reason to refuse.`}
                  </AText>
                  <Locked locked={!editable}>
                    <View style={{ gap: 12 }}>
                      <ChipChoice label={t`Platform`} value={platform} options={CREATOR_PLATFORMS.map((id) => ({ value: id as CreatorPlatform | "", label: words.platform(id) }))} onChange={setPlatform} />
                      {platform === "other" ? <TextField label={t`Name of the platform`} value={platformName} onChangeText={setPlatformName} maxLength={40} editable={editable} /> : null}
                      <ChipChoice label={t`Kind of content`} value={category} options={CREATOR_CATEGORIES.map((id) => ({ value: id as CreatorCategory | "", label: words.category(id) }))} onChange={setCategory} />
                    </View>
                  </Locked>
                  <TextField label={t`Address of the channel or profile`} value={channelUrl} onChangeText={setChannelUrl} maxLength={300} placeholder="https://" latin keyboardType="url" autoCapitalize="none" autoCorrect={false} editable={editable} />
                  <TextField
                    label={t`Links to at least 5 original works from the last 90 days, one per line`}
                    value={works}
                    onChangeText={setWorks}
                    maxLength={3100}
                    multiline
                    latin
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={AREA}
                    editable={editable}
                  />
                  <TextField label={t`Or, if you stream: your regular livestream schedule`} value={schedule} onChangeText={setSchedule} maxLength={500} multiline style={AREA} editable={editable} />
                </View>
              ) : null}

              <TextField
                label={creator ? t`What do you make, and for whom?` : t`What is it, and why does it fit this program?`}
                value={statement}
                onChangeText={setStatement}
                maxLength={2000}
                multiline
                style={AREA}
                editable={editable}
                testID="program-statement"
              />
              {!creator ? (
                <TextField
                  label={t`Public links, one per line (website, rules page)`}
                  value={links}
                  onChangeText={setLinks}
                  maxLength={1600}
                  multiline
                  latin
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={AREA}
                  editable={editable}
                />
              ) : null}
              <Locked locked={!editable}>
                <CheckRow
                  on={authorized}
                  onChange={setAuthorized}
                  label={creator ? t`This channel is mine and everything I write is true.` : t`I may represent this and everything I write is true.`}
                  testID="program-authorized"
                />
              </Locked>
              <AText variant="small" color={palette.muted}>
                {t`Never send identity documents. Only you and the reviewers see what you write here; it is never published, and it is deleted 90 days after the final decision.`}
              </AText>

              {creator && editable ? (
                <View style={{ gap: 8 }} testID="program-creator-code">
                  <Heading>{t`Show that the channel is yours`}</Heading>
                  <AText variant="smallLoose" color={palette.fg2}>
                    {t`Put the code in your channel's description or a pinned post and leave it there until the team has decided. A person on the team looks for it; Zrzur never connects to the platform or reads your followers itself.`}
                  </AText>
                  {profileCode && ownership ? (
                    <CodeBox label={t`Your code:`} value={profileCode} until={t`It is shown only now and works until ${words.date(ownership.expires_at)}.`} />
                  ) : null}
                  {!profileCode && ownership ? (
                    <AText variant="small" color={palette.muted}>
                      {t`You have a code. If you lost it, ask for a new one and replace it on the channel.`}
                    </AText>
                  ) : null}
                  <Actions>
                    <Button
                      label={ownership ? t`Get a new code` : t`Get a code`}
                      variant="tonal"
                      size="sm"
                      disabled={busy || !channelFields || !channelUrl.trim()}
                      onPress={() =>
                        void run(async () => {
                          const current = await draft();
                          const issued = await programsApi.challenge(client, current._id, "profile", "");
                          setApplication(issued.application);
                          setProfileCode(issued.value);
                        })
                      }
                      testID="program-profile-code"
                    />
                  </Actions>
                </View>
              ) : null}

              {ownershipNeeded && editable ? (
                <View style={{ gap: 8 }} testID="program-ownership">
                  <Heading>{t`Prove you control the official domain`}</Heading>
                  {proven && ownership ? (
                    <AText variant="smallLoose" color={palette.onlineText} accessibilityRole="alert">
                      {t`Control of ${ownership.domain} is proven.`}
                    </AText>
                  ) : (
                    <>
                      <ChipChoice
                        label={t`How`}
                        value={method}
                        options={[
                          { value: "dns" as const, label: t`A DNS TXT record` },
                          { value: "website" as const, label: t`A file on the website` },
                        ]}
                        onChange={setMethod}
                      />
                      <TextField label={t`Domain`} value={domain} onChangeText={setDomain} maxLength={253} placeholder="example.com" latin keyboardType="url" autoCapitalize="none" autoCorrect={false} testID="program-domain" />
                      {code && ownership ? (
                        <CodeBox
                          label={ownership.method === "dns" ? t`Add a TXT record named ${ownership.record_name} with this value:` : t`Put this value in a file at ${ownership.file_url}:`}
                          value={code}
                          until={t`It is shown only now and works until ${words.date(ownership.expires_at)}.`}
                        />
                      ) : null}
                      <Actions>
                        <Button
                          label={t`Get a code`}
                          variant="tonal"
                          size="sm"
                          disabled={busy || !domain.trim() || !target}
                          onPress={() =>
                            void run(async () => {
                              const current = await draft();
                              const issued = await programsApi.challenge(client, current._id, method, domain);
                              setApplication(issued.application);
                              setCode(issued.value);
                            })
                          }
                          testID="program-domain-code"
                        />
                        {ownership && application ? (
                          <Button
                            label={t`Check now`}
                            variant="tonal"
                            size="sm"
                            disabled={busy}
                            onPress={() => void run(async () => setApplication(await programsApi.verifyOwnership(client, application._id)))}
                            testID="program-domain-check"
                          />
                        ) : null}
                      </Actions>
                    </>
                  )}
                </View>
              ) : null}
            </>
          ) : null}

          <InlineError message={error} />

          {editable && (application || checklist?.can_apply) ? (
            <Actions>
              <Button label={t`Save draft`} variant="tonal" size="sm" disabled={busy || !target} onPress={() => void run(async () => void (await draft()))} testID="program-save" />
              <Button
                label={t`Send application`}
                size="sm"
                disabled={!ready}
                status={busy ? "submitting" : "ready"}
                onPress={() =>
                  void run(async () => {
                    const current = await draft();
                    setApplication(await programsApi.submit(client, current._id));
                    setSent(true);
                    setMeasure((n) => n + 1);
                  })
                }
                testID="program-send"
              />
            </Actions>
          ) : null}
        </>
      )}
    </Sheet>
  );
}

/** A small heading inside the sheet */
function Heading({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <AText variant="label" weight="semibold" color={palette.header} accessibilityRole="header">
      {children}
    </AText>
  );
}

/** Buttons at the end of a block, wrapping on a narrow phone */
function Actions({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}>{children}</View>;
}

/** Controls that cannot change now (a sent application): dimmed, not pressable */
function Locked({ locked, children }: { locked: boolean; children: ReactNode }) {
  return (
    <View pointerEvents={locked ? "none" : "auto"} style={locked ? { opacity: 0.5 } : undefined}>
      {children}
    </View>
  );
}

/** A checkbox with its sentence, the whole row a 44 px tap target (web Checkbox) */
function CheckRow({ on, onChange, label, testID }: { on: boolean; onChange: (on: boolean) => void; label: string; testID?: string }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={label}
      onPress={() => onChange(!on)}
      style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 8, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: radius.md, backgroundColor: pressed ? palette.navHover : "transparent" })}
    >
      <View style={{ paddingTop: 1 }}>
        <CheckBox on={on} />
      </View>
      <AText variant="smallLoose" color={palette.fg} style={{ flex: 1 }}>
        {label}
      </AText>
    </Pressable>
  );
}

/** A code shown once (web CodeBox): what to do with it, the value to copy, until when it works */
function CodeBox({ label, value, until }: { label: string; value: string; until: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: radius.lg, backgroundColor: palette.field }} testID="program-code-box">
      <AText variant="smallLoose" color={palette.fg2}>
        {label}
      </AText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <AText variant="label" color={palette.fg} selectable style={{ flex: 1, fontFamily: "monospace", writingDirection: "ltr" }} testID="program-code">
          {value}
        </AText>
        <Button label={t`Copy`} icon="copy" variant="tonal" size="sm" onPress={() => void copyToClipboard(value)} testID="program-code-copy" />
      </View>
      <AText variant="small" color={palette.muted}>
        {until}
      </AText>
    </View>
  );
}
