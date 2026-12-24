import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields, useServer } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup, ScreenHeader } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { DateTimeField } from "@/ui/events/DateTimeField";
import { Button } from "@/ui/kit/Button";
import { RadioDot } from "@/ui/kit/Checkbox";
import { KeyboardSafeScreen, KeyboardScrollView } from "@/ui/kit/keyboard";
import { ListRow } from "@/ui/kit/ListRow";
import { Select } from "@/ui/kit/Select";
import { Loading, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { LevelBadge, LevelNote } from "@/ui/server/LevelLock";
import { formatAllowed, limitLocked, lockedByLevel, perkLimit, perkOn, usePerks } from "@/ui/server/perks";
import { ControlRow, Toggle } from "@/ui/settings/parts";

import { createTournament, editTournament, fetchTournament } from "./api";
import { useCanManage } from "./hooks";
import { useTournamentLabels } from "./labels";
import { BEST_OF, blankDraft, type Caps, createBody, type Draft, type DraftProblem, draftOf, draftProblem, editBody, FORMATS, LIMITS, newQuestionId, REGIONS, roundsByDays, vetoMapsOf } from "./logic";
import { Block, FieldCaption, openTournament } from "./parts";
import { PeopleField } from "./PeopleField";
import { getSettings, useTournament } from "./store";
import type { Tournament } from "./types";

const NONE = "";

/**
 * Create a tournament, or change one (proposal 0006, every field of the
 * contract): the basics, the format, the dates, the rules, who may enter,
 * the server's channel and roles, the commentary. A new one starts from the
 * server's tournament defaults; the server's level sets the caps
 * (proposal 0007), and options above it carry a "Level 3" lock.
 */
export function TournamentEditor({ serverId, tournamentId }: { serverId: string; tournamentId?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const existing = useTournament(tournamentId);
  const [loadError, setLoadError] = useState<string>();
  useEffect(() => {
    if (!tournamentId || existing) return;
    fetchTournament(client, serverId, tournamentId).catch((err) => setLoadError(describeError(err)));
  }, [client, serverId, tournamentId, existing]);

  if (tournamentId && !existing) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
        <ScreenHeader back modal>
          <AText variant="bodyLargeTight" weight="semibold" color={palette.header} style={{ flex: 1 }} accessibilityRole="header">
            {t`Edit tournament`}
          </AText>
        </ScreenHeader>
        <View style={{ padding: 16 }}>{loadError ? <NoteBox tone="danger">{loadError}</NoteBox> : <Loading />}</View>
      </SafeAreaView>
    );
  }
  return <Form serverId={serverId} initial={existing ? draftOf(existing) : undefined} tournamentId={tournamentId} startsAt={existing?.starts_at} status={existing?.status} />;
}

/** Fields the backend no longer changes once a tournament runs: shown, not editable */
function Fixed({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <View pointerEvents="none" accessibilityState={{ disabled: true }} style={{ opacity: 0.5, gap: 12 }}>
      {children}
    </View>
  );
}

function Form({ serverId, initial, tournamentId, startsAt, status }: { serverId: string; initial?: Draft; tournamentId?: string; startsAt?: string; status?: Tournament["status"] }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const client = useClient();
  const labels = useTournamentLabels();
  const server = useServer(serverId);
  const manage = useCanManage(serverId);
  const perks = usePerks(serverId);
  const editing = !!tournamentId;
  // after the start the format, places, dates, questions and veto stay as they were (the backend's rule)
  const fixed = editing && !!status && status !== "Draft" && status !== "Registration" && status !== "CheckIn";
  // a new tournament starts from the server's defaults (Server settings › Tournaments)
  const [first] = useState<Draft>(() => {
    if (initial) return initial;
    const defaults = getSettings(serverId);
    return {
      ...blankDraft(),
      announceChannel: defaults?.announce_channel ?? "",
      participantRole: defaults?.participant_role ?? "",
      championRole: defaults?.champion_role ?? "",
      public: defaults?.public_by_default ?? false,
    };
  });
  const [d, setD] = useState<Draft>(first);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((now) => ({ ...now, [key]: value }));
  const [problem, setProblem] = useState<DraftProblem>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const caps: Caps = useMemo(
    () => ({
      participants: perkLimit(perks, "tournament_participants", LIMITS.participants[1]),
      teamSize: perkLimit(perks, "tournament_team_size", LIMITS.teamSize[1]),
      commentators: perkLimit(perks, "tournament_commentators", LIMITS.commentators),
      formats: FORMATS.filter((f) => formatAllowed(perks, f) || (editing && f === first.format)),
    }),
    [perks, editing, first.format],
  );
  const commentaryOn = perkOn(perks, "tournament_commentary");
  const repeatOn = perkOn(perks, "tournament_repeat");

  const info = useFields(server, (s) => ({
    text: s.channels.filter((c) => !c.isVoice && c.havePermission("ViewChannel")).map((c) => ({ id: c.id, name: c.name })),
    roles: s.orderedRoles.map((r) => ({ id: r.id, name: r.name })),
  }));

  const save = async () => {
    if (saving) return;
    setError(undefined);
    const startChanged = !startsAt || d.startsAt.toISOString() !== new Date(startsAt).toISOString();
    const found = draftProblem(d, new Date(), startChanged, caps);
    setProblem(found);
    if (found) return;
    setSaving(true);
    try {
      if (tournamentId) {
        const body = editBody(first, d);
        if (Object.keys(body).length) await editTournament(client, serverId, tournamentId, body);
        router.back();
      } else {
        const made = await createTournament(client, serverId, createBody(d));
        router.back();
        openTournament(serverId, made._id);
      }
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  if (!manage) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
        <ScreenHeader back modal>
          <AText variant="bodyLargeTight" weight="semibold" color={palette.header} style={{ flex: 1 }}>
            {t`Tournaments`}
          </AText>
        </ScreenHeader>
        <View style={{ padding: 16 }}>
          <NoteBox tone="danger">{t`You can't run tournaments in this server.`}</NoteBox>
        </View>
      </SafeAreaView>
    );
  }

  const problemText = problem ? labels.problem(problem, caps) : undefined;
  const bad = (p: DraftProblem | DraftProblem[]) => (problem && (Array.isArray(p) ? p.includes(problem) : p === problem) ? problemText : undefined);
  const numeric = (v: string) => v.replace(/[^0-9]/g, "");
  const channelOptions = [{ value: NONE, label: t`No announcements` }, ...(info?.text ?? []).map((c) => ({ value: c.id, label: `#${c.name}` }))];
  const roleOptions = (none: string) => [{ value: NONE, label: none }, ...(info?.roles ?? []).map((r) => ({ value: r.id, label: r.name }))];
  const bestOfOptions = BEST_OF.map((n) => ({ value: n as number, label: labels.bestOf(n) }));
  const lock = lockedByLevel(perks);

  return (
    <SafeAreaView testID="tournament-editor" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right"]}>
      <ScreenHeader back modal>
        <AText variant="bodyLargeTight" weight="semibold" color={palette.header} style={{ flex: 1 }} accessibilityRole="header">
          {editing ? t`Edit tournament` : t`New tournament`}
        </AText>
      </ScreenHeader>
      <KeyboardSafeScreen inset={insets.bottom}>
        <KeyboardScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 32 }}>
          {fixed ? <NoteBox tone="info" testID="tournament-fixed">{t`It has started: the format, players, dates, questions and map veto stay as they are.`}</NoteBox> : null}
          <Block title={t`Basics`}>
            <TextField testID="tournament-name" label={t`Name`} value={d.name} onChangeText={(v) => set("name", v)} maxLength={LIMITS.name} error={bad("name")} />
            <TextField testID="tournament-game" label={t`Game`} placeholder={t`EA Sports FC, Valorant, chess…`} value={d.game} onChangeText={(v) => set("game", v)} maxLength={LIMITS.game} error={bad("game")} />
            <FieldCaption>{t`Region`}</FieldCaption>
            <Select label={t`Region`} value={d.region} options={REGIONS.map((r) => ({ value: r, label: labels.region(r) }))} onChange={(v) => set("region", v)} testID="tournament-region" />
            <TextField testID="tournament-prize" label={t`Prize (optional)`} helper={t`Text only: a title, a role, bragging rights. No money.`} value={d.prize} onChangeText={(v) => set("prize", v)} maxLength={LIMITS.prize} error={bad("prize")} />
          </Block>

          <Fixed on={fixed}>
<Block title={t`Format`}>
            <RowGroup>
              {FORMATS.map((f, i) => {
                const allowed = caps.formats?.includes(f) ?? true;
                return (
                  <ListRow
                    key={f}
                    first={i === 0}
                    testID={`tournament-format-${f}`}
                    leading={<RadioDot on={d.format === f} />}
                    title={labels.format(f)}
                    description={labels.formatText(f)}
                    titleEnd={!allowed && lock ? <LevelBadge testID={`tournament-format-${f}-lock`} /> : undefined}
                    disabled={!allowed}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: d.format === f, disabled: !allowed }}
                    onPress={() => set("format", f)}
                  />
                );
              })}
            </RowGroup>
            {bad("format") ? <NoteBox tone="danger">{problemText ?? ""}</NoteBox> : null}
            {d.format === "GroupsKnockout" ? (
              <View style={{ flexDirection: "row", gap: 12 }}>
                <TextField testID="tournament-groups" containerStyle={{ flex: 1 }} label={t`Groups`} keyboardType="number-pad" maxLength={2} value={d.groupCount} onChangeText={(v) => set("groupCount", numeric(v))} error={bad(["groups", "groups-too-many"])} />
                <TextField testID="tournament-advance" containerStyle={{ flex: 1 }} label={t`Go on from each`} keyboardType="number-pad" maxLength={1} value={d.groupAdvance} onChangeText={(v) => set("groupAdvance", numeric(v))} error={bad("advance")} />
              </View>
            ) : null}
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <FieldCaption>{t`Matches`}</FieldCaption>
                <Select label={t`Matches`} value={d.bestOf as number} options={bestOfOptions} onChange={(v) => set("bestOf", v as Draft["bestOf"])} testID="tournament-best-of" />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <FieldCaption>{t`The final`}</FieldCaption>
                <Select label={t`The final`} value={d.finalBestOf as number} options={[{ value: 0, label: t`Like the others` }, ...bestOfOptions]} onChange={(v) => set("finalBestOf", v as Draft["finalBestOf"])} testID="tournament-final-best-of" />
              </View>
            </View>
          </Block>
</Fixed>

          <Block title={t`Players`}>
            <Fixed on={fixed}>
<View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
              <View style={{ flex: 1, gap: 4 }}>
                <TextField testID="tournament-team-size" label={t`Players per team`} helper={t`1 = solo. Up to ${caps.teamSize}.`} keyboardType="number-pad" maxLength={2} value={d.teamSize} onChangeText={(v) => set("teamSize", numeric(v))} error={bad("team-size")} />
                {limitLocked(perks, "tournament_team_size", LIMITS.teamSize[1]) ? <LevelBadge testID="tournament-team-size-lock" /> : null}
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <TextField testID="tournament-places" label={d.teamSize === "1" ? t`Places` : t`Teams`} helper={t`From 2 to ${caps.participants}.`} keyboardType="number-pad" maxLength={4} value={d.maxParticipants} onChangeText={(v) => set("maxParticipants", numeric(v))} error={bad("participants")} />
                {limitLocked(perks, "tournament_participants", LIMITS.participants[1]) ? <LevelBadge testID="tournament-places-lock" /> : null}
              </View>
            </View>
</Fixed>
            <RowGroup>
              <ControlRow first title={t`Members of this server only`} control={<Toggle label={t`Members of this server only`} value={d.membersOnly} onChange={(v) => set("membersOnly", v)} testID="tournament-members-only" />} />
              <ControlRow title={t`Approve each entry`} description={t`Entries wait until an organiser approves them.`} control={<Toggle label={t`Approve each entry`} value={d.approval} onChange={(v) => set("approval", v)} testID="tournament-approval" />} />
            </RowGroup>
            <TextField testID="tournament-account-age" label={t`Accounts at least this many days old`} helper={t`0 = any account.`} keyboardType="number-pad" maxLength={4} value={d.accountAge} onChangeText={(v) => set("accountAge", numeric(v))} error={bad("account-age")} />
          </Block>

          <Block title={t`Dates`}>
            <Fixed on={fixed}>
<DateTimeField label={t`Registration opens`} value={d.opensAt} onChange={(v) => set("opensAt", v)} testID="tournament-opens" />
            <DateTimeField label={t`Registration closes`} value={d.closesAt} min={d.opensAt} onChange={(v) => set("closesAt", v)} testID="tournament-closes" />
            <DateTimeField label={t`Starts`} value={d.startsAt} min={d.closesAt} onChange={(v) => set("startsAt", v)} testID="tournament-starts" />
            {bad(["dates-order", "starts-past"]) ? <NoteBox tone="danger">{problemText ?? ""}</NoteBox> : null}
            <RowGroup>
              <ControlRow first title={t`Check-in`} description={t`Players confirm they are here before the start; those who don't lose their place.`} control={<Toggle label={t`Check-in`} value={d.checkin} onChange={(v) => set("checkin", v)} testID="tournament-checkin" />} />
            </RowGroup>
            {d.checkin ? <TextField testID="tournament-checkin-minutes" label={t`Check-in opens, minutes before the start`} keyboardType="number-pad" maxLength={3} value={d.checkinMinutes} onChangeText={(v) => set("checkinMinutes", numeric(v))} error={bad("checkin")} /> : null}
</Fixed>
            <TextField testID="tournament-no-show" label={t`No-show after (minutes)`} helper={t`A side not ready this long after its match opens loses it.`} keyboardType="number-pad" maxLength={2} value={d.noShow} onChangeText={(v) => set("noShow", numeric(v))} error={bad("no-show")} />
            <Fixed on={fixed}>
{roundsByDays(d.format) ? (
              <TextField testID="tournament-round-days" label={t`Days per round (optional)`} helper={t`The captains agree a time for each match inside its round. Empty: matches are played when they open.`} keyboardType="number-pad" maxLength={2} value={d.roundDays} onChangeText={(v) => set("roundDays", numeric(v))} error={bad("round-days")} />
            ) : null}
</Fixed>
            <RowGroup>
              <ControlRow
                first
                title={t`Repeat weekly`}
                description={t`When it finishes, the next edition is made for a week later.`}
                control={<Toggle label={t`Repeat weekly`} value={d.repeatWeekly} disabled={!repeatOn && !d.repeatWeekly} onChange={(v) => set("repeatWeekly", v)} testID="tournament-repeat" />}
              />
            </RowGroup>
            {!repeatOn && lock ? <LevelBadge testID="tournament-repeat-lock" /> : null}
          </Block>

          <Block title={t`Rules`}>
            <TextField testID="tournament-rules" label={t`Rules (optional)`} helper={t`Markdown works here. ${d.rules.length}/${LIMITS.rules}`} value={d.rules} onChangeText={(v) => set("rules", v)} maxLength={LIMITS.rules} multiline error={bad(["rules", "rules-acceptance"])} />
            <RowGroup>
              <ControlRow first title={t`Players accept the rules`} description={t`Registering needs "I accept the rules".`} control={<Toggle label={t`Players accept the rules`} value={d.rulesAcceptance} onChange={(v) => set("rulesAcceptance", v)} testID="tournament-rules-acceptance" />} />
            </RowGroup>
          </Block>

          <Fixed on={fixed}>
<Block title={t`Registration questions`}>
            <FieldCaption hint={t`Asked when registering. Captains, organisers and referees see the answers.`}>{t`Up to ${LIMITS.questions} questions`}</FieldCaption>
            {d.questions.map((q, i) => (
              <View key={q.id} testID={`tournament-question-${i}`} style={{ gap: 8 }}>
                <TextField
                  testID={`tournament-question-${i}-label`}
                  label={t`Question ${i + 1}`}
                  placeholder={t`In-game name, rank, platform…`}
                  value={q.label}
                  maxLength={LIMITS.questionLabel}
                  onChangeText={(v) => set("questions", d.questions.map((x) => (x.id === q.id ? { ...x, label: v } : x)))}
                  error={problem === "questions" && !q.label.trim() ? problemText : undefined}
                />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <RowGroup>
                      <ControlRow first title={t`Answer needed`} control={<Toggle label={t`Answer needed`} value={q.required} onChange={(v) => set("questions", d.questions.map((x) => (x.id === q.id ? { ...x, required: v } : x)))} testID={`tournament-question-${i}-required`} />} />
                    </RowGroup>
                  </View>
                  <Button size="sm" variant="text" icon="trash" label={t`Remove`} accessibilityLabel={t`Remove question ${i + 1}`} testID={`tournament-question-${i}-remove`} onPress={() => set("questions", d.questions.filter((x) => x.id !== q.id))} />
                </View>
              </View>
            ))}
            {d.questions.length < LIMITS.questions ? (
              <View style={{ flexDirection: "row" }}>
                <Button size="sm" variant="tonal" icon="plus" label={t`Add a question`} testID="tournament-question-add" onPress={() => set("questions", [...d.questions, { id: newQuestionId(d.questions), label: "", required: true }])} />
              </View>
            ) : null}
          </Block>
</Fixed>

          <Fixed on={fixed}>
<Block title={t`Map veto`}>
            <RowGroup>
              <ControlRow first title={t`Map veto`} description={t`Before each match the captains ban maps in turn, then pick one per game; the last map left is the decider.`} control={<Toggle label={t`Map veto`} value={d.veto} onChange={(v) => set("veto", v)} testID="tournament-veto" />} />
            </RowGroup>
            {d.veto ? (
              <>
                <TextField testID="tournament-veto-maps" label={t`Maps, one per line`} helper={t`${vetoMapsOf(d.vetoMaps).length} of 2–15`} value={d.vetoMaps} onChangeText={(v) => set("vetoMaps", v)} multiline error={bad("veto")} />
                <TextField testID="tournament-veto-bans" label={t`Bans before the picks`} helper={t`0 to 6, side A first.`} keyboardType="number-pad" maxLength={1} value={d.vetoBans} onChangeText={(v) => set("vetoBans", numeric(v))} />
              </>
            ) : null}
          </Block>
</Fixed>

          <Block title={t`In the server`}>
            <FieldCaption hint={t`Registration, the start, results and the champion are posted here.`}>{t`Announcements`}</FieldCaption>
            <Select label={t`Announcements`} value={d.announceChannel} options={channelOptions} onChange={(v) => set("announceChannel", v)} testID="tournament-announce" />
            <FieldCaption hint={t`Everyone registered gets it.`}>{t`Participant role`}</FieldCaption>
            <Select label={t`Participant role`} value={d.participantRole} options={roleOptions(t`No role`)} onChange={(v) => set("participantRole", v)} testID="tournament-participant-role" />
            <FieldCaption hint={t`The winner gets it.`}>{t`Champion role`}</FieldCaption>
            <Select label={t`Champion role`} value={d.championRole} options={roleOptions(t`No role`)} onChange={(v) => set("championRole", v)} testID="tournament-champion-role" />
            <RowGroup>
              <ControlRow first title={t`List on Discover`} description={t`Anyone can find it in Discover › Tournaments.`} control={<Toggle label={t`List on Discover`} value={d.public} onChange={(v) => set("public", v)} testID="tournament-public" />} />
            </RowGroup>
          </Block>

          {commentaryOn || first.commentary ? (
            <Block title={t`Live commentary`}>
              <RowGroup>
                <ControlRow
                  first
                  icon="microphone"
                  title={t`Commentary room`}
                  description={t`Commentators talk in a voice room; everyone else listens and writes in its chat.`}
                  control={<Toggle label={t`Commentary room`} value={d.commentary} disabled={!commentaryOn && !d.commentary} onChange={(v) => set("commentary", v)} testID="tournament-commentary" />}
                />
              </RowGroup>
              {!commentaryOn ? <LevelNote testID="tournament-commentary-level" text={t`This server's level no longer has the commentary room: you can only switch it off. Level 3 has it.`} /> : null}
              {d.commentary && commentaryOn ? (
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <FieldCaption hint={t`Up to ${caps.commentators ?? 2}.`}>{t`Commentators`}</FieldCaption>
                    {limitLocked(perks, "tournament_commentators", LIMITS.commentators) ? <LevelBadge testID="tournament-commentators-lock" /> : null}
                  </View>
                  <PeopleField serverId={serverId} value={d.commentators} onChange={(v) => set("commentators", v)} max={caps.commentators ?? 2} addLabel={t`Add a commentator`} pickTitle={t`Commentators`} testID="tournament-commentators" />
                  {bad("commentators") ? <NoteBox tone="danger">{problemText ?? ""}</NoteBox> : null}
                </View>
              ) : null}
            </Block>
          ) : null}

          {problem && !["format", "dates-order", "starts-past", "commentators", "questions"].includes(problem) ? <NoteBox tone="danger" testID="tournament-problem">{problemText ?? ""}</NoteBox> : null}
          {error ? <NoteBox tone="danger" testID="tournament-error">{error}</NoteBox> : null}
        </KeyboardScrollView>
        <Footer>
          <Button variant="text" label={t`Cancel`} onPress={() => router.back()} testID="tournament-cancel" />
          <Button grow label={editing ? t`Save` : t`Create`} status={saving ? "submitting" : "ready"} onPress={() => void save()} testID="tournament-save" />
        </Footer>
      </KeyboardSafeScreen>
    </SafeAreaView>
  );
}

function Footer({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  return <View style={{ flexDirection: "row", gap: 8, padding: 16, paddingBottom: 16 + insets.bottom, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>{children}</View>;
}
