import { useLingui } from "@lingui/react/macro";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { showToast } from "@/chat/overlays";
import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { ScreenHeader } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { useNow } from "@/ui/events/useNow";
import { anyChannelRoute } from "@/ui/forum/channelRoute";
import { Icon } from "@/ui/Icon";
import { useCdn } from "@/ui/invite/media";
import { Button } from "@/ui/kit/Button";
import { Card } from "@/ui/kit/Layout";
import { openExternal } from "@/ui/kit/openLink";
import { Pill } from "@/ui/kit/Pill";
import { Loading, NoteBox } from "@/ui/kit/States";
import { Segmented } from "@/ui/kit/Tabs";
import { AText } from "@/ui/kit/Text";
import { isolate } from "@/ui/kit/bidi";

import { fetchMatches, fetchParticipants, fetchTournament, markReady, reportScore, resolveMatch, setCommentaryMatch, setStream } from "./api";
import { CommentaryCard } from "./Commentary";
import { useRoles } from "./hooks";
import { useTournamentLabels } from "./labels";
import { bracketOf, canReport, canSetResult, memberSide, mySide, noShowAt, roundName, scoreNumber, scoreProblem, sectionsOf, streamUrlOk } from "./logic";
import { MatchSchedule } from "./MatchSchedule";
import { MatchVeto } from "./MatchVeto";
import { ArchivedNote, Block, TickingCountdown } from "./parts";
import { usePersonName } from "./PeopleField";
import { getTournament, useMatch, useMatches, useParticipants, useRefreshTick, useTournament, useTournamentDeleted } from "./store";
import type { Match, MatchReport, Tournament } from "./types";

/**
 * One match (proposal 0006, "Results"): both sides and the score, the
 * match rooms, the stream, each side's report with its screenshot, the
 * dispute, and the forms to report (captains) and to settle (referees).
 */
export function MatchScreen({ serverId, tournamentId, matchId }: { serverId: string; tournamentId: string; matchId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const tournament = useTournament(tournamentId);
  const match = useMatch(tournamentId, matchId);
  const [loadError, setLoadError] = useState<string>();
  const tick = useRefreshTick();
  const deleted = useTournamentDeleted(tournamentId);
  // a copy without what the server says you are here (a gateway update, a list) is fetched whole
  const whole = !!tournament?.viewer;
  useEffect(() => {
    if (!deleted) return;
    showToast(t`This tournament was deleted.`);
    if (router.canGoBack()) router.back();
  }, [deleted, t]);
  useEffect(() => {
    let live = true;
    Promise.all([whole ? undefined : fetchTournament(client, serverId, tournamentId), fetchMatches(client, serverId, tournamentId), fetchParticipants(client, serverId, tournamentId)]).catch(
      // an archived tournament keeps no matches: its note shows instead of an error
      (err) => live && !getTournament(tournamentId)?.archived && setLoadError(describeError(err)),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, serverId, tournamentId, matchId, tick]);

  return (
    <SafeAreaView testID="match-page" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <Icon name="game-controller" size="lg" color={palette.fg2} />
        <AText variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {t({ message: "Match", context: "tournament" })}
        </AText>
      </ScreenHeader>
      {tournament?.archived ? (
        <View style={{ padding: 16 }}>
          <ArchivedNote tournament={tournament} testID="match-archived" />
        </View>
      ) : tournament && match ? (
        <Detail tournament={tournament} match={match} />
      ) : (
        <View style={{ padding: 16 }}>{loadError ? <NoteBox tone="danger">{loadError}</NoteBox> : <Loading />}</View>
      )}
    </SafeAreaView>
  );
}

function Detail({ tournament: tt, match: m }: { tournament: Tournament; match: Match }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const labels = useTournamentLabels();
  const participants = useParticipants(tt._id);
  const matches = useMatches(tt._id);
  const roles = useRoles(tt);
  const nameOf = usePersonName();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const byId = new Map(participants.map((p) => [p._id, p.name]));
  const name = (id?: string | null) => (id ? (byId.get(id) ?? "…") : t({ message: "To be decided", context: "tournament bracket" }));
  const side = mySide(m, participants, me);
  const member = memberSide(m, participants, me);
  const done = m.status === "Done" && m.result;
  const commentator = !!me && !!tt.commentary?.commentators.includes(me);
  const noShow = noShowAt(tt, m);
  // whether the no-show time is past: to the quarter minute (the countdown itself ticks on its own)
  const now = useNow(15_000);

  // which round this is, as the bracket names it
  const part = bracketOf(m.bracket);
  const sections = sectionsOf(matches);
  const rounds = part.kind === "Losers" ? sections.losers : part.kind === "Winners" ? sections.winners : [];
  const index = rounds.findIndex((r) => r.round === m.round);
  const roundLabel = part.kind === "GrandFinal" ? t`Grand final` : index >= 0 ? labels.round(roundName(index, rounds.length, part.kind === "Losers")) : t`Round ${m.round}`;

  const act = async (key: string, action: () => Promise<unknown>, after?: string) => {
    setBusy(key);
    setError(undefined);
    setNotice(undefined);
    try {
      await action();
      if (after) setNotice(after);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };

  const status =
    m.status === "Disputed"
      ? { label: t`Disputed`, tone: "warning" as const }
      : m.status === "Running"
        ? { label: t({ message: "Playing", context: "tournament match" }), tone: "success" as const }
        : m.status === "Ready"
          ? { label: t({ message: "Ready", context: "tournament match" }), tone: "accent" as const }
          : m.status === "Done"
            ? { label: t({ message: "Done", context: "tournament match" }), tone: "neutral" as const }
            : { label: t({ message: "Waiting", context: "tournament match" }), tone: "neutral" as const };

  const row = (id: string | null | undefined, score: number | undefined, mine: boolean) => {
    const won = !!done && m.result?.winner === id;
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
        <Icon name={won ? "crown" : "user"} size="menu" color={won ? palette.warningText : palette.fg2} />
        <AText autoDir variant="bodyLarge" weight={won || mine ? "bold" : "semibold"} color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
          {name(id)}
        </AText>
        <AText variant="headline" weight="bold" color={won ? palette.accentText : palette.fg2}>
          {score === undefined ? "–" : String(score)}
        </AText>
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96, gap: 24 }}>
      <CommentaryCard tournament={tt} match={m._id} testID="match-commentary" />
      <Card testID="match-score" gap={4}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <AText variant="caption" weight="semibold" color={palette.muted} style={{ flex: 1 }}>
            {`${roundLabel} · ${labels.bestOf(m.best_of)}`}
          </AText>
          <Pill label={status.label} tone={status.tone} testID="match-status" />
        </View>
        {row(m.a, done ? m.result!.score_a : undefined, member === "a")}
        {row(m.b, done ? m.result!.score_b : undefined, member === "b")}
        {done ? (
          <AText variant="small" color={palette.fg2} testID="match-decided">
            {labels.decision(m.result!.decided)}
          </AText>
        ) : null}
      </Card>

      {m.status === "Disputed" ? <NoteBox tone="warning" title={t`The reports do not match`}>{roles.referee ? t`Compare both reports and their screenshots below, then set the result.` : t`A referee looks at both reports and decides.`}</NoteBox> : null}
      {notice ? <NoteBox tone="info">{notice}</NoteBox> : null}
      {error ? <NoteBox tone="danger" testID="match-error">{error}</NoteBox> : null}

      {m.status === "Ready" && m.a && m.b ? (
        <Card gap={8} testID="match-here">
          {(["a", "b"] as const).map((s) => {
            const here = s === "a" ? !!m.ready_a : !!m.ready_b;
            return (
              <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: 8 }} testID={`match-here-${s}`}>
                <Icon name={here ? "check-circle" : "hourglass"} size="md" color={here ? palette.onlineText : palette.fg2} />
                <AText variant="label" color={palette.fg} style={{ flex: 1 }}>
                  {here ? t`${isolate(name(m[s]))} is here` : t`Waiting for ${isolate(name(m[s]))}`}
                </AText>
              </View>
            );
          })}
          {noShow !== undefined && !(m.ready_a && m.ready_b) ? (
            noShow > now ? (
              <TickingCountdown label={t`A side not here loses in`} until={noShow} testID="match-no-show" />
            ) : (
              <AText variant="small" color={palette.fg2} testID="match-no-show-due">
                {t`The time to show up is over: Zrzur decides the no-show shortly.`}
              </AText>
            )
          ) : null}
        </Card>
      ) : null}
      {member && (m.status === "Ready" || m.status === "Running") && !(member === "a" ? m.ready_a : m.ready_b) ? (
        <Button
          variant="tonal"
          icon="hand-waving"
          label={t`We're here`}
          status={busy === "ready" ? "submitting" : "ready"}
          testID="match-ready"
          onPress={() =>
            void act(
              "ready",
              () => markReady(client, tt.server, tt._id, m._id),
              noShow !== undefined && noShow > Date.now() ? t`Marked as here. A side that is not here by ${labels.when(new Date(noShow).toISOString())} loses the match.` : t`Marked as here.`,
            )
          }
        />
      ) : null}

      <MatchSchedule tournament={tt} match={m} side={side} referee={roles.referee} names={[name(m.a), name(m.b)]} />
      <MatchVeto tournament={tt} match={m} side={side} names={[name(m.a), name(m.b)]} />

      {m.text_channel || m.voice_channel ? (
        <Block title={t`Match rooms`}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {m.text_channel ? <Button grow variant="tonal" icon="hash" label={t`Chat`} testID="match-text" onPress={() => router.push(anyChannelRoute({ id: m.text_channel! }))} /> : null}
            {m.voice_channel ? <Button grow variant="tonal" icon="speaker-high" label={t`Voice`} testID="match-voice" onPress={() => router.push(anyChannelRoute({ id: m.voice_channel!, isVoice: true }))} /> : null}
          </View>
        </Block>
      ) : null}

      {/* the stream link is the players' and referees' (commentators talk in the commentary room) */}
      <StreamBlock tournament={tt} match={m} canSet={!!member || roles.referee} />

      {roles.organiser || commentator ? (
        tt.commentary?.enabled && tt.status === "Running" && tt.commentary.match !== m._id && m.status !== "Done" ? (
          <Button variant="outline" icon="microphone" label={t`Commentate this match`} status={busy === "comment" ? "submitting" : "ready"} testID="match-commentate" onPress={() => void act("comment", () => setCommentaryMatch(client, tt.server, tt._id, m._id))} />
        ) : null
      ) : null}

      {m.reports.a || m.reports.b ? (
        <Block title={t`Reports`}>
          {(["a", "b"] as const).map((s) => {
            const r = m.reports[s];
            return r ? <ReportCard key={s} report={r} sideName={name(m[s])} by={nameOf(r.by, tt.server)} names={[name(m.a), name(m.b)]} /> : null;
          })}
        </Block>
      ) : null}

      {side && canReport(m) && !done ? <ReportForm tournament={tt} match={m} side={side} names={[name(m.a), name(m.b)]} /> : null}
      {/* a decided match too, while what it fed is undecided (as on the web) */}
      {roles.referee && tt.status === "Running" && m.a && m.b && canSetResult(m, matches) ? <ResolveForm tournament={tt} match={m} names={[name(m.a), name(m.b)]} /> : null}
    </ScrollView>
  );
}

function StreamBlock({ tournament: tt, match: m, canSet }: { tournament: Tournament; match: Match; canSet: boolean }) {
  const { t } = useLingui();
  const client = useClient();
  const [editing, setEditing] = useState(false);
  const [url, setUrl] = useState(m.stream_url ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!m.stream_url && !canSet) return null;
  const save = async () => {
    if (!streamUrlOk(url)) return setError(t`Paste a link that starts with https://`);
    setBusy(true);
    setError(undefined);
    try {
      await setStream(client, tt.server, tt._id, m._id, url);
      setEditing(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Block title={t`Stream`}>
      {m.stream_url && !editing ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button grow icon="play" label={t`Watch the stream`} testID="match-stream-open" onPress={() => void openExternal(m.stream_url!)} />
          {canSet ? <Button variant="tonal" label={t`Change`} onPress={() => setEditing(true)} /> : null}
        </View>
      ) : editing ? (
        <View style={{ gap: 8 }}>
          <TextField testID="match-stream-url" label={t`Stream link`} latin autoCapitalize="none" keyboardType="url" value={url} onChangeText={setUrl} error={error} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button variant="ghost" label={t`Cancel`} onPress={() => setEditing(false)} />
            <Button grow label={t`Save`} status={busy ? "submitting" : "ready"} testID="match-stream-save" onPress={() => void save()} />
          </View>
        </View>
      ) : (
        <Button variant="tonal" icon="link" label={t`Add a stream link`} testID="match-stream-add" onPress={() => setEditing(true)} />
      )}
    </Block>
  );
}

function ReportCard({ report: r, sideName, by, names }: { report: MatchReport; sideName: string; by: string; names: [string, string] }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const cdn = useCdn();
  return (
    <Card gap={8} testID="match-report">
      <AText variant="label" color={palette.fg2}>
        {t`${isolate(sideName)}, reported by ${isolate(by)}`}
      </AText>
      <AText autoDir variant="bodyTight" weight="semibold" color={palette.fg}>
        {`${isolate(names[0])} ${r.score_a} – ${r.score_b} ${isolate(names[1])}`}
      </AText>
      {r.evidence.length && cdn ? (
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {r.evidence.map((id) => (
            <Pressable key={id} accessibilityRole="imagebutton" accessibilityLabel={t`Open the screenshot`} onPress={() => void openExternal(`${cdn}/attachments/${id}`)}>
              <Image source={{ uri: `${cdn}/attachments/${id}` }} style={{ width: 96, height: 64, borderRadius: radius.sm }} contentFit="cover" />
            </Pressable>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** Two score fields side by side, named after the sides */
function ScoreFields({ names, a, b, onA, onB, error }: { names: [string, string]; a: string; b: string; onA: (v: string) => void; onB: (v: string) => void; error?: string }) {
  const digits = (v: string) => v.replace(/[^0-9]/g, "").slice(0, 2);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <TextField testID="score-a" containerStyle={{ flex: 1 }} label={names[0]} keyboardType="number-pad" maxLength={2} value={a} onChangeText={(v) => onA(digits(v))} invalid={!!error} />
        <TextField testID="score-b" containerStyle={{ flex: 1 }} label={names[1]} keyboardType="number-pad" maxLength={2} value={b} onChangeText={(v) => onB(digits(v))} invalid={!!error} />
      </View>
      {error ? <NoteBox tone="danger" inline>{error}</NoteBox> : null}
    </View>
  );
}

function useScoreWords() {
  const { t } = useLingui();
  return (problem: ReturnType<typeof scoreProblem>, bestOf: number) =>
    problem === "number" ? t`Enter both scores.` : problem === "draw" ? t`A match has a winner: the scores can't be equal.` : problem === "too-many" ? t`Too many games for best of ${bestOf}.` : problem === "short" ? t`The winner needs more games in best of ${bestOf}.` : undefined;
}

function ReportForm({ tournament: tt, match: m, side, names }: { tournament: Tournament; match: Match; side: "a" | "b"; names: [string, string] }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const words = useScoreWords();
  const mine = m.reports[side];
  const [a, setA] = useState(mine ? String(mine.score_a) : "");
  const [b, setB] = useState(mine ? String(mine.score_b) : "");
  const [shot, setShot] = useState<{ uri: string; name: string; type: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const problem = scoreProblem(scoreNumber(a), scoreNumber(b), m.best_of);

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    setShot({ uri: asset.uri, name: asset.fileName ?? "result.jpg", type: asset.mimeType ?? "image/jpeg" });
  };

  const send = async () => {
    if (problem) return setError(words(problem, m.best_of));
    setBusy(true);
    setError(undefined);
    try {
      const evidence = shot ? [await client.uploadFile("attachments", shot as unknown as File)] : [];
      await reportScore(client, tt.server, tt._id, m._id, { score_a: scoreNumber(a), score_b: scoreNumber(b), evidence });
      setSent(true);
      setShot(undefined);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Block title={mine ? t`Change your report` : t`Report the score`} testID="report-form">
      <AText variant="small" color={palette.fg2}>
        {t`Both captains report. The same score from both sides moves the winner on; different scores go to a referee.`}
      </AText>
      <ScoreFields names={names} a={a} b={b} onA={setA} onB={setB} error={error} />
      {shot ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Image source={{ uri: shot.uri }} style={{ width: 72, height: 48, borderRadius: radius.sm }} contentFit="cover" />
          <Button size="sm" variant="ghost" icon="x" label={t`Remove screenshot`} onPress={() => setShot(undefined)} />
        </View>
      ) : (
        <Button size="sm" variant="tonal" icon="image" label={t`Add a screenshot (optional)`} testID="report-shot" onPress={() => void pick()} />
      )}
      <Button label={t`Send the score`} status={busy ? "submitting" : sent ? "success" : "ready"} testID="report-send" onPress={() => void send()} />
    </Block>
  );
}

function ResolveForm({ tournament: tt, match: m, names }: { tournament: Tournament; match: Match; names: [string, string] }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const words = useScoreWords();
  const [open, setOpen] = useState(m.status === "Disputed");
  const [a, setA] = useState(m.result ? String(m.result.score_a) : "");
  const [b, setB] = useState(m.result ? String(m.result.score_b) : "");
  const [winner, setWinner] = useState<"a" | "b">(m.result?.winner === m.b ? "b" : "a");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const correcting = m.status === "Done";
  if (!open) return <Button variant="outline" icon="gavel" label={correcting ? t`Change the result as referee` : t`Set the result as referee`} testID="resolve-open" onPress={() => setOpen(true)} />;
  const send = async () => {
    const sa = scoreNumber(a);
    const sb = scoreNumber(b);
    if (Number.isNaN(sa) || Number.isNaN(sb)) return setError(words("number", m.best_of));
    if ((winner === "a" && sa < sb) || (winner === "b" && sb < sa)) return setError(t`The winner can't have the lower score.`);
    if (!reason.trim()) return setError(t`Write why: it is kept in the tournament's log.`);
    setBusy(true);
    setError(undefined);
    try {
      await resolveMatch(client, tt.server, tt._id, m._id, { score_a: sa, score_b: sb, winner: winner === "a" ? m.a! : m.b!, reason });
      setOpen(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Block title={correcting ? t`Change the result` : t`Set the result`} testID="resolve-form">
      <AText variant="small" color={palette.fg2}>
        {correcting
          ? t`The new result replaces the old one and is logged. The next matches are filled again, as long as none of them has started.`
          : t`Your decision replaces both reports and is logged. Use it for disputes, no-shows and mistakes.`}
      </AText>
      <ScoreFields names={names} a={a} b={b} onA={setA} onB={setB} />
      <Segmented label={t`Winner`} value={winner} onChange={setWinner} options={[{ value: "a", label: names[0] }, { value: "b", label: names[1] }]} testID="resolve-winner" />
      <TextField testID="resolve-reason" label={t`Reason`} value={reason} onChangeText={setReason} maxLength={500} multiline />
      {error ? <NoteBox tone="danger" inline>{error}</NoteBox> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button variant="ghost" label={t`Cancel`} onPress={() => setOpen(false)} />
        <Button grow label={correcting ? t`Change the result` : t`Set the result`} status={busy ? "submitting" : "ready"} testID="resolve-send" onPress={() => void send()} />
      </View>
    </Block>
  );
}
