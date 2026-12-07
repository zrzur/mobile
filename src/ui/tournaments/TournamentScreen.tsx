import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { MessageContent } from "@/chat/MessageContent";
import { showToast } from "@/chat/overlays";
import { useClient } from "@/client/ClientProvider";
import { useSelfId, useServer } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { HeaderButton, ScreenHeader } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { icsFileName } from "@/ui/events/eventIcs";
import { useNow } from "@/ui/events/useNow";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Checkbox } from "@/ui/kit/Checkbox";
import { Card } from "@/ui/kit/Layout";
import { Pill } from "@/ui/kit/Pill";
import { shareTextFile } from "@/ui/kit/share";
import { usePullRefresh } from "@/ui/kit/PullRefresh";
import { Loading, NoteBox } from "@/ui/kit/States";
import { Tabs } from "@/ui/kit/Tabs";
import { AText } from "@/ui/kit/Text";
import { isolate } from "@/ui/kit/bidi";
import { ConfirmDialog } from "@/ui/settings/parts";
import { MemberPickerSheet } from "@/ui/settings/channel/MemberPickerSheet";

import { acceptInvite, checkIn, cloneTournament, fetchCalendar, fetchMatches, fetchParticipants, fetchTournament, inviteToTeam, leaveTeam, register, removeSubstitute, withdraw, withdrawInvite } from "./api";
import { BracketView, FinalStandings, MatchCard } from "./BracketView";
import { CommentaryCard } from "./Commentary";
import { useRoles, useTournamentsOn } from "./hooks";
import { useTournamentLabels } from "./labels";
import { checkinOpen, invitesAllowed, LIMITS, myEntry, myInvitations, mySubstituteInvitations, nextMatchOf, pendingReason, placesTaken, registrationOpen, waitlistCount, waitlistPosition } from "./logic";
import { MvpCard } from "./MvpCard";
import { OrganiseTab } from "./OrganiseTab";
import { ArchivedNote, Block, Fact, openMatch, openTournament, StatusPill, TickingCountdown } from "./parts";
import { usePersonName, useLoadUsers } from "./PeopleField";
import { PlayersTab } from "./PlayersTab";
import { getTournament, useMatches, useParticipants, useParticipantsLoaded, useRefreshTick, useStandings, useTournament, useTournamentDeleted } from "./store";
import { Substitutes } from "./Substitutes";
import type { Match, Participant, Tournament } from "./types";

type Tab = "overview" | "bracket" | "players" | "organise";

/**
 * One tournament (proposal 0006): what it is and your place in it, the
 * live bracket, the players, and for organisers and referees the tools to
 * run it. Everything follows the gateway as it changes.
 */
export function TournamentScreen({ serverId, tournamentId }: { serverId: string; tournamentId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const tournament = useTournament(tournamentId);
  const on = useTournamentsOn(serverId);
  const [loadError, setLoadError] = useState<string>();
  const [tab, setTab] = useState<Tab>("overview");
  const roles = useRoles(tournament);
  const tick = useRefreshTick();
  const deleted = useTournamentDeleted(tournamentId);

  // deleted (its server was deleted): say so and leave the page
  const left = useRef(false);
  useEffect(() => {
    if (!deleted || left.current) return;
    left.current = true;
    showToast(t`This tournament was deleted.`);
    if (router.canGoBack()) router.back();
  }, [deleted, t]);

  const load = async () => {
    await fetchTournament(client, serverId, tournamentId);
    // an archived tournament has no matches any more: only its final table may come, and nothing else is an error
    const matches = fetchMatches(client, serverId, tournamentId);
    await Promise.all([fetchParticipants(client, serverId, tournamentId), getTournament(tournamentId)?.archived ? matches.catch(() => []) : matches]);
  };
  useEffect(() => {
    let live = true;
    load().then(
      () => live && setLoadError(undefined),
      (err) => live && setLoadError(describeError(err)),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, serverId, tournamentId, tick]);
  const pull = usePullRefresh(load);

  const tabs: { id: Tab; title: string }[] = [
    { id: "overview", title: t({ message: "Overview", context: "tournament" }) },
    { id: "bracket", title: t`Bracket` },
    { id: "players", title: t`Players` },
    ...(roles.referee ? [{ id: "organise" as Tab, title: t`Organise` }] : []),
  ];

  return (
    <SafeAreaView testID="tournament-page" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <Icon name="game-controller" size="lg" color={palette.fg2} />
        <AText autoDir variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {tournament?.name ?? t`Tournament`}
        </AText>
        {tournament && roles.organiser && tournament.status !== "Finished" && tournament.status !== "Cancelled" ? (
          <HeaderButton icon="pencil-simple" label={t`Edit tournament`} testID="tournament-edit" onPress={() => router.push({ pathname: "/tournament-edit/[serverId]", params: { serverId, id: tournamentId } })} />
        ) : null}
      </ScreenHeader>
      {!on && !tournament ? (
        <View style={{ padding: 16 }}>
          <NoteBox tone="info">{t`Tournaments are off in this server.`}</NoteBox>
        </View>
      ) : !tournament ? (
        <View style={{ padding: 16 }}>{loadError ? <NoteBox tone="danger" title={t`This tournament is not there any more, or you can't see it.`}>{loadError}</NoteBox> : <Loading />}</View>
      ) : (
        <>
          <View style={{ paddingHorizontal: 16 }}>
            <Tabs label={t`Tournament`} value={tab} tabs={tabs} onChange={setTab} />
          </View>
          {tab === "players" ? (
            // the players are the page's own list (drawn as they scroll into view)
            <PlayersTab
              tournament={tournament}
              organiser={roles.organiser}
              referee={roles.referee}
              header={loadError ? <NoteBox tone="danger">{loadError}</NoteBox> : null}
              refreshControl={pull.control}
              onScroll={pull.onScroll}
              contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
            />
          ) : (
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96, gap: 24 }} refreshControl={pull.control} onScroll={pull.onScroll} scrollEventThrottle={16}>
              {loadError ? <NoteBox tone="danger">{loadError}</NoteBox> : null}
              {tab === "overview" ? <Overview tournament={tournament} onBracket={() => setTab("bracket")} /> : null}
              {tab === "bracket" ? <BracketTab tournament={tournament} /> : null}
              {tab === "organise" && roles.referee ? <OrganiseTab tournament={tournament} organiser={roles.organiser} /> : null}
            </ScrollView>
          )}
        </>
      )}
    </SafeAreaView>
  );
}

function BracketTab({ tournament }: { tournament: Tournament }) {
  const me = useSelfId();
  const matches = useMatches(tournament._id);
  const participants = useParticipants(tournament._id);
  const tables = useStandings(tournament._id);
  const entry = myEntry(participants, me);
  const server = tournament.server;
  const id = tournament._id;
  // one function for the whole bracket, so the cards (memoised) are not drawn again for nothing
  const open = useCallback((m: Match) => openMatch(server, id, m._id), [server, id]);
  if (tournament.archived) {
    return (
      <View style={{ gap: 16 }} testID="bracket-archived">
        <ArchivedNote tournament={tournament} testID="bracket-archived-note" />
        <FinalStandings tables={tables} participants={participants} highlight={entry?._id} />
      </View>
    );
  }
  return (
    <View style={{ gap: 16 }}>
      <CommentaryCard tournament={tournament} testID="bracket-commentary" />
      <BracketView tournament={tournament} matches={matches} participants={participants} tables={tables} highlight={entry?._id} onOpen={open} />
    </View>
  );
}

function Overview({ tournament: tt, onBracket }: { tournament: Tournament; onBracket: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const labels = useTournamentLabels();
  const participants = useParticipants(tt._id);
  const matches = useMatches(tt._id);
  // the list follows the gateway; the server's counts stand in until it is loaded
  const started = tt.status === "Running" || tt.status === "Finished";
  const taken = participants.length ? placesTaken(participants, started) : (tt.participant_count ?? 0);
  const waiting = participants.length ? waitlistCount(participants) : (tt.waitlist_count ?? 0);
  const champion = tt.champion ? participants.find((p) => p._id === tt.champion) : undefined;
  const eligibility = [
    tt.eligibility.members_only ? t`Members of this server` : t`Anyone who can see it`,
    tt.eligibility.min_account_age_days ? plural(tt.eligibility.min_account_age_days, { one: "Accounts older than # day", other: "Accounts older than # days" }) : "",
    tt.eligibility.approval_required ? t`Entries are approved by hand` : "",
  ].filter(Boolean);
  return (
    <View style={{ gap: 24 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <StatusPill status={tt.status} testID="tournament-status" />
        <AText variant="label" color={palette.fg2}>
          {tt.game.name}
        </AText>
      </View>
      {champion ? (
        <Card testID="tournament-champion" style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Icon name="crown" size="xl" color={palette.warningText} />
          <View style={{ flex: 1 }}>
            <AText variant="caption" weight="semibold" color={palette.warningText}>
              {t`Champion`}
            </AText>
            <AText autoDir variant="subheadingTight" weight="bold" color={palette.header}>
              {champion.name}
            </AText>
          </View>
        </Card>
      ) : null}
      {tt.status === "Cancelled" ? <NoteBox tone="warning">{t`This tournament was cancelled.`}</NoteBox> : null}
      {tt.archived ? <ArchivedNote tournament={tt} /> : null}
      {tt.status === "Finished" || tt.status === "Cancelled" ? <NextEdition tournament={tt} /> : null}
      <MvpCard tournament={tt} participants={participants} />
      <CommentaryCard tournament={tt} />
      <EntryCard tournament={tt} participants={participants} matches={matches} onBracket={onBracket} />
      <Block title={t`About`}>
        <Card gap={4}>
          <Fact icon="list-numbers" label={t`Format`} value={labels.format(tt.format)} />
          <Fact
            icon="users-three"
            label={t`Players`}
            value={[labels.teamSize(tt.team_size), plural(tt.max_participants, { one: `${taken} of # place`, other: `${taken} of # places` }), waiting ? plural(waiting, { one: "# on the waiting list", other: "# on the waiting list" }) : ""].filter(Boolean).join(" · ")}
            testID="tournament-places-taken"
          />
          <Fact icon="calendar" label={t`Starts`} value={labels.when(tt.starts_at)} />
          <Fact icon="sign-in" label={t`Registration`} value={`${labels.when(tt.registration_opens_at)} – ${labels.when(tt.registration_closes_at)}`} />
          {tt.checkin_minutes ? <Fact icon="check-circle" label={t`Check-in`} value={plural(tt.checkin_minutes, { one: "# minute before the start", other: "# minutes before the start" })} /> : null}
          <Fact icon="timer" label={t`Matches`} value={tt.best_of.final && tt.best_of.final !== tt.best_of.default ? t`${labels.bestOf(tt.best_of.default)}, final: ${labels.bestOf(tt.best_of.final)}` : labels.bestOf(tt.best_of.default)} />
          {tt.groups && tt.format === "GroupsKnockout" ? (
            <Fact icon="squares-four" label={t`Groups`} value={`${plural(tt.groups.count, { one: "# group", other: "# groups" })}, ${plural(tt.groups.advance, { one: "the top # goes on", other: "the top # go on" })}`} />
          ) : null}
          <Fact icon="globe" label={t`Region`} value={labels.region(tt.region)} />
          {tt.prize ? <Fact icon="medal" label={t`Prize`} value={tt.prize} /> : null}
          <Fact icon="shield-check" label={t`Who can enter`} value={eligibility.join(" · ")} />
          {tt.veto ? <Fact icon="prohibit" label={t`Map veto`} value={tt.veto.maps.join(", ")} /> : null}
          {tt.round_days ? <Fact icon="clock" label={t`Each round`} value={plural(tt.round_days, { one: "# day; the captains agree a time", other: "# days; the captains agree a time" })} /> : null}
          {tt.repeat_weekly ? <Fact icon="arrows-clockwise" label={t`Repeats`} value={t`Every week`} /> : null}
        </Card>
        {tt.status !== "Finished" && tt.status !== "Cancelled" && tt.status !== "Draft" ? <CalendarButton tournament={tt} /> : null}
      </Block>
      {tt.rules ? (
        <Block title={t`Rules`}>
          <Card>
            <MessageContent content={tt.rules} serverId={tt.server} />
          </Card>
        </Block>
      ) : null}
    </View>
  );
}

/**
 * After the end: the next edition when there is one (weekly repeats), and
 * for organisers "Run again", a new draft with the same settings a week
 * later, opened in the editor.
 */
function NextEdition({ tournament: tt }: { tournament: Tournament }) {
  const { t } = useLingui();
  const client = useClient();
  const roles = useRoles(tt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!tt.next_edition && !roles.organiser) return null;
  const again = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const made = await cloneTournament(client, tt.server, tt._id);
      openTournament(tt.server, made._id);
      router.push({ pathname: "/tournament-edit/[serverId]", params: { serverId: tt.server, id: made._id } });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      {tt.next_edition ? (
        <Button variant="tonal" icon="arrows-clockwise" label={t`See the next edition`} testID="tournament-next-edition" onPress={() => openTournament(tt.server, tt.next_edition!)} />
      ) : (
        <Button variant="tonal" icon="arrows-clockwise" label={t`Run again`} status={busy ? "submitting" : "ready"} testID="tournament-run-again" onPress={() => void again()} />
      )}
      {error ? <NoteBox tone="danger" inline>{error}</NoteBox> : null}
    </View>
  );
}

/**
 * "Add to calendar": the server's iCalendar file (the tournament and your
 * own agreed match times; it needs your session, so it is fetched here)
 * handed to the phone's calendar like an event's.
 */
function CalendarButton({ tournament: tt }: { tournament: Tournament }) {
  const { t } = useLingui();
  const client = useClient();
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      const text = await fetchCalendar(client, tt.server, tt._id);
      if (!(await shareTextFile(text, icsFileName(tt.name), "text/calendar", "public.calendar-event"))) showToast(t`Couldn't open the calendar file.`);
    } catch (err) {
      showToast(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  return <Button variant="tonal" icon="calendar" label={t`Add to my calendar`} status={busy ? "submitting" : "ready"} testID="tournament-calendar" onPress={() => void add()} />;
}

/**
 * Your place in the tournament: enter (alone or as a team's captain),
 * invitations, your team, the waiting list, check-in with its countdown,
 * and once it runs, your next match.
 */
function EntryCard({ tournament: tt, participants, matches, onBracket }: { tournament: Tournament; participants: Participant[]; matches: Match[]; onBracket: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const server = useServer(tt.server);
  const labels = useTournamentLabels();
  const nameOf = usePersonName();
  // open / closed is enough to the half minute: the countdowns tick on their own
  const now = useNow(30_000);
  const loaded = useParticipantsLoaded(tt._id);
  const entry = myEntry(participants, me);
  const invites = myInvitations(participants, me);
  const [teamName, setTeamName] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [accepted, setAccepted] = useState(false);
  // "I accept the rules" for joining a team you were invited to
  const [inviteRules, setInviteRules] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState<"withdraw" | "leave">();
  const [inviting, setInviting] = useState(false);
  useLoadUsers(entry ? [...entry.members, ...entry.invited] : []);

  const act = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };

  if (!loaded) return null;
  const open = registrationOpen(tt, now);
  const team = tt.team_size > 1;
  const captain = !!entry && entry.captain === me;
  const next = entry ? nextMatchOf(matches, entry._id) : undefined;
  const byId = new Map(participants.map((p) => [p._id, p.name]));
  const startsAt = Date.parse(tt.starts_at);
  const finished = tt.status === "Finished" || tt.status === "Cancelled";
  const questions = tt.questions ?? [];
  const ready = (!team || !!teamName.trim()) && questions.every((q) => !q.required || !!answers[q.id]?.trim()) && (!tt.rules_acceptance || accepted);
  const send = () => {
    const name = team ? teamName : undefined;
    if (!questions.length && !tt.rules_acceptance) return name ? register(client, tt.server, tt._id, name) : register(client, tt.server, tt._id);
    return register(client, tt.server, tt._id, name, { answers: questions.map((q) => ({ question: q.id, value: answers[q.id] ?? "" })), acceptRules: accepted });
  };

  let body: React.ReactNode = null;
  const benched = !entry && me ? participants.find((p) => p.substitutes?.includes(me)) : undefined;
  if (benched) {
    // a substitute: the team they may come in for
    return (
      <Block title={t`Your team`} testID="entry-card">
        <Card gap={12}>
          <AText autoDir variant="label" color={palette.fg} testID="entry-benched">
            {t`You are a substitute for ${isolate(benched.name)}.`}
          </AText>
          <Substitutes tournament={tt} entry={benched} />
        </Card>
      </Block>
    );
  }
  if (!entry) {
    // asked to be a substitute: open until the tournament is over
    const subInvites = finished || !me ? [] : mySubstituteInvitations(participants, me);
    if (finished || (tt.status === "Running" && !subInvites.length)) return null;
    // joining a team is entering: only while registration is open
    const shownInvites = open ? invites : [];
    const needsRules = !!tt.rules_acceptance && !inviteRules;
    const decline = (key: string, action: () => Promise<unknown>) => (
      <Button size="sm" variant="ghost" label={t`Decline`} status={busy === key ? "submitting" : "ready"} testID={key} onPress={() => void act(key, action)} />
    );
    body = (
      <View style={{ gap: 12 }}>
        {shownInvites.map((p) => (
          <View key={p._id} testID={`invite-${p._id}`} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <AText variant="label" color={palette.fg} style={{ flex: 1 }}>
              {t`${isolate(p.name)} invited you to their team.`}
            </AText>
            {decline(`invite-decline-${p._id}`, () => withdrawInvite(client, tt.server, tt._id, p._id, me!))}
            <Button size="sm" label={t`Join team`} disabled={needsRules} status={busy === `accept-${p._id}` ? "submitting" : "ready"} testID={`invite-accept-${p._id}`} onPress={() => void act(`accept-${p._id}`, () => acceptInvite(client, tt.server, tt._id, p._id))} />
          </View>
        ))}
        {subInvites.map((p) => (
          <View key={`sub-${p._id}`} testID={`sub-invite-${p._id}`} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <AText variant="label" color={palette.fg} style={{ flex: 1 }}>
              {t`${isolate(p.name)} asked you to be their substitute.`}
            </AText>
            {decline(`sub-invite-decline-${p._id}`, () => removeSubstitute(client, tt.server, tt._id, p._id, me!))}
            <Button size="sm" label={t`Accept`} disabled={needsRules} status={busy === `sub-accept-${p._id}` ? "submitting" : "ready"} testID={`sub-invite-accept-${p._id}`} onPress={() => void act(`sub-accept-${p._id}`, () => acceptInvite(client, tt.server, tt._id, p._id))} />
          </View>
        ))}
        {(shownInvites.length || subInvites.length) && tt.rules_acceptance ? (
          <Checkbox compact checked={inviteRules} onChange={setInviteRules} label={t`I accept the rules`} testID="invite-accept-rules">
            <AText variant="smallLoose" color={palette.fg}>
              {t`I have read the rules and accept them.`}
            </AText>
          </Checkbox>
        ) : null}
        {tt.status === "Running" ? null : open && !server && tt.eligibility.members_only ? (
          // a members-only tournament seen from Discover: entering needs the server first
          <View style={{ gap: 8 }}>
            <AText variant="label" color={palette.fg2}>
              {t`Join the server to enter this tournament.`}
            </AText>
            <Button label={t`See the server`} icon="users-three" testID="register-join-server" onPress={() => router.push({ pathname: "/discover/[id]", params: { id: tt.server } })} />
          </View>
        ) : open ? (
          <View style={{ gap: 8 }}>
            {team ? <TextField testID="register-team-name" label={t`Team name`} value={teamName} onChangeText={setTeamName} maxLength={LIMITS.teamName} helper={t`You become the captain and invite the others (${tt.team_size} per team).`} /> : null}
            {questions.map((q) => (
              <TextField
                key={q.id}
                testID={`register-answer-${q.id}`}
                label={q.required ? q.label : t`${q.label} (optional)`}
                value={answers[q.id] ?? ""}
                onChangeText={(v) => setAnswers((now) => ({ ...now, [q.id]: v }))}
                maxLength={LIMITS.answer}
              />
            ))}
            {questions.length ? <AText variant="small" color={palette.fg2}>{t`Only you, the organisers and the referees see your answers.`}</AText> : null}
            {tt.rules_acceptance ? (
              <Checkbox compact checked={accepted} onChange={setAccepted} label={t`I accept the rules`} testID="register-accept-rules">
                <AText variant="smallLoose" color={palette.fg}>
                  {t`I have read the rules and accept them.`}
                </AText>
              </Checkbox>
            ) : null}
            <Button label={team ? t`Register team` : t({ message: "Register", context: "tournament" })} disabled={!ready} status={busy === "register" ? "submitting" : "ready"} testID="register" onPress={() => void act("register", send)} />
          </View>
        ) : tt.status === "Registration" || tt.status === "Draft" ? (
          <AText variant="label" color={palette.fg2}>
            {tt.status === "Draft" ? t`Registration has not opened yet.` : t`Registration opens ${labels.when(tt.registration_opens_at)}.`}
          </AText>
        ) : (
          <AText variant="label" color={palette.fg2}>
            {t`Registration is closed.`}
          </AText>
        )}
        {placesTaken(participants, false) >= tt.max_participants && open ? <AText variant="small" color={palette.fg2}>{t`All places are taken: new entries join the waiting list.`}</AText> : null}
      </View>
    );
  } else {
    const status = labels.participant(entry.status);
    const position = entry.status === "Waitlisted" ? waitlistPosition(participants, entry._id) : undefined;
    const joined = entry.members.length;
    body = (
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <AText autoDir variant="bodyTight" weight="semibold" color={palette.fg} style={{ flexShrink: 1 }}>
            {entry.name}
          </AText>
          <Pill label={status.label} tone={status.tone} testID="entry-status" />
        </View>
        {position ? (
          <AText variant="label" color={palette.fg2} testID="entry-waitlist">
            {plural(position, { one: "Number # on the waiting list. You move in when a place frees up.", other: "Number # on the waiting list. You move in when a place frees up." })}
          </AText>
        ) : null}
        {entry.status === "Pending" ? (
          <AText variant="label" color={palette.fg2} testID="entry-pending">
            {pendingReason(entry, tt.team_size) === "incomplete"
              ? plural(tt.team_size - entry.members.length, {
                  one: "Your team is not complete yet: # more player has to join. Then it takes a place.",
                  other: "Your team is not complete yet: # more players have to join. Then it takes a place.",
                })
              : t`An organiser looks at your entry. You get a place once it is approved.`}
          </AText>
        ) : null}
        {entry.status === "Disqualified" && entry.dq_reason ? <NoteBox tone="danger" title={t`Disqualified`}>{entry.dq_reason}</NoteBox> : null}
        {team ? (
          <View style={{ gap: 4 }} testID="entry-team">
            {entry.members.map((id) => (
              <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 }}>
                <Icon name={id === entry.captain ? "crown" : "user"} size="sm" color={palette.fg2} />
                <AText autoDir variant="label" color={palette.fg} style={{ flex: 1 }}>
                  {nameOf(id, tt.server)}
                </AText>
              </View>
            ))}
            {entry.invited.map((id) => (
              <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 }}>
                <Icon name="envelope" size="sm" color={palette.muted} />
                <AText autoDir variant="label" color={palette.muted} style={{ flex: 1 }}>
                  {t`${nameOf(id, tt.server)} (invited)`}
                </AText>
                {captain && !finished ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="x"
                    label={t`Withdraw`}
                    accessibilityLabel={t`Withdraw the invitation to ${nameOf(id, tt.server)}`}
                    status={busy === `uninvite-${id}` ? "submitting" : "ready"}
                    testID={`team-uninvite-${id}`}
                    onPress={() => void act(`uninvite-${id}`, () => withdrawInvite(client, tt.server, tt._id, entry._id, id))}
                  />
                ) : null}
              </View>
            ))}
            <AText variant="small" color={palette.fg2}>
              {plural(tt.team_size, { one: `${joined} of # player`, other: `${joined} of # players` })}
            </AText>
          </View>
        ) : null}
        {team ? <Substitutes tournament={tt} entry={entry} /> : null}
        {entry.answers?.length ? (
          // your own answers, read-only (the server sends them to the captain, organisers and referees only)
          <View style={{ gap: 8 }} testID="entry-answers">
            <AText variant="caption" weight="semibold" color={palette.fg2}>
              {t`Your answers`}
            </AText>
            {entry.answers.map((a) => (
              <View key={a.question} style={{ gap: 2 }}>
                <AText variant="small" color={palette.fg2}>
                  {tt.questions?.find((q) => q.id === a.question)?.label ?? a.question}
                </AText>
                <AText autoDir variant="label" color={palette.fg} selectable>
                  {a.value}
                </AText>
              </View>
            ))}
          </View>
        ) : null}
        {tt.status === "CheckIn" && (entry.status === "Registered" || entry.status === "CheckedIn" || entry.status === "Waitlisted") ? (
          <View style={{ gap: 8 }} testID="entry-checkin">
            <TickingCountdown label={entry.status === "CheckedIn" ? t`Starts in` : t`Check-in closes in`} until={startsAt} testID="checkin-countdown" />
            {entry.status === "Waitlisted" ? (
              <AText variant="small" color={palette.fg2} testID="checkin-waitlisted">
                {entry.checked_in_at ? t`You are checked in on the waiting list: if a place frees up at the start, you can move up.` : t`Check in on the waiting list too: it keeps you ready to move up if a place frees up at the start.`}
              </AText>
            ) : null}
            {(entry.status === "Registered" || (entry.status === "Waitlisted" && !entry.checked_in_at)) && checkinOpen(tt, now) && (captain || !team) ? (
              <Button label={t`Check in`} icon="check-circle" status={busy === "checkin" ? "submitting" : "ready"} testID="checkin" onPress={() => void act("checkin", () => checkIn(client, tt.server, tt._id))} />
            ) : entry.status === "CheckedIn" ? (
              <AText variant="label" color={palette.onlineText}>
                {t`You are checked in. Good luck!`}
              </AText>
            ) : team && !captain && !entry.checked_in_at ? (
              <AText variant="label" color={palette.fg2}>
                {t`Your captain checks the team in.`}
              </AText>
            ) : null}
          </View>
        ) : null}
        {tt.status === "Registration" && entry.status !== "Disqualified" ? <TickingCountdown label={t`Starts in`} until={startsAt} /> : null}
        {next ? (
          <View style={{ gap: 8 }} testID="entry-next-match">
            <AText variant="caption" weight="semibold" color={palette.fg2}>
              {t`Your next match`}
            </AText>
            <MatchCard match={next} names={(id) => (id ? (byId.get(id) ?? "…") : t({ message: "To be decided", context: "tournament bracket" }))} highlight={entry._id} onOpen={(m) => openMatch(tt.server, tt._id, m._id)} />
          </View>
        ) : tt.status === "Running" ? (
          <Button variant="tonal" label={t`See the bracket`} onPress={onBracket} />
        ) : null}
        {!finished && tt.status !== "Running" ? (
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {team && captain && entry.members.length < tt.team_size && entry.invited.length < invitesAllowed(tt.team_size, entry.members.length) ? <Button size="sm" variant="tonal" icon="user-plus" label={t`Invite a player`} testID="team-invite" onPress={() => setInviting(true)} /> : null}
            {team && !captain ? <Button size="sm" variant="outline" danger label={t`Leave team`} testID="team-leave" onPress={() => setConfirm("leave")} /> : null}
            {captain || !team ? <Button size="sm" variant="outline" danger label={team ? t`Withdraw the team` : t`Withdraw`} testID="withdraw" onPress={() => setConfirm("withdraw")} /> : null}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <Block title={entry ? (team ? t`Your team` : t`Your entry`) : t`Take part`} testID="entry-card">
      <Card>{body}</Card>
      {error ? <NoteBox tone="danger" testID="entry-error">{error}</NoteBox> : null}
      <ConfirmDialog
        visible={confirm === "withdraw"}
        title={team ? t`Withdraw the team?` : t`Withdraw from the tournament?`}
        text={t`Your place goes to the next on the waiting list. You can register again while registration is open.`}
        confirm={t`Withdraw`}
        onConfirm={() => withdraw(client, tt.server, tt._id, entry?._id)}
        onClose={() => setConfirm(undefined)}
      />
      <ConfirmDialog
        visible={confirm === "leave"}
        title={t`Leave the team?`}
        text={t`The captain can invite you again.`}
        confirm={t`Leave team`}
        onConfirm={async () => {
          if (entry) await leaveTeam(client, tt.server, tt._id, entry._id);
        }}
        onClose={() => setConfirm(undefined)}
      />
      {server && entry ? (
        <MemberPickerSheet
          server={server}
          visible={inviting}
          title={t`Invite a player`}
          exclude={[...entry.members, ...entry.invited]}
          busy={busy?.startsWith("invite-") ? busy.slice(7) : undefined}
          error={error}
          onPick={(member) =>
            void act(`invite-${member.id.user}`, async () => {
              await inviteToTeam(client, tt.server, tt._id, entry._id, member.id.user);
              setInviting(false);
            })
          }
          onClose={() => setInviting(false)}
          testID="team-invite-picker"
        />
      ) : null}
    </Block>
  );
}

