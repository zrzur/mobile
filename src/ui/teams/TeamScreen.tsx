import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup, ScreenHeader } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Card } from "@/ui/kit/Layout";
import { ListRow } from "@/ui/kit/ListRow";
import { Pill } from "@/ui/kit/Pill";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { EmptyState, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { ReportSheet, type ReportSpec } from "@/ui/profile/ReportFlow";

import { acceptInvite, apply, declineInvite, fetchMembers, fetchTeam, myRequests, removeMember, withdraw } from "./api";
import { useTeamLabels } from "./labels";
import { LIMITS, canRecruit, fileId, memberCap, sortMembers } from "./logic";
import { Block, TeamLogo, Tile } from "./parts";
import { useTeamsVersion } from "./store";
import { TeamTag } from "./TeamTag";
import type { Team, TeamMember, TeamRequest, TeamUser } from "./types";

const nameOf = (user?: TeamUser) => user?.display_name || user?.username || "…";

/**
 * A team's page (proposal 0008): logo, name and tag, region, members with
 * their roles, the record and trophies, and Join, Apply or Leave. Managing
 * the roster, invites and applications is on the web for now.
 */
export function TeamScreen({ teamId }: { teamId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const labels = useTeamLabels();
  const version = useTeamsVersion();
  const [team, setTeam] = useState<Team>();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [mine, setMine] = useState<TeamRequest[]>([]);
  const [error, setError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState("");
  const [answers, setAnswers] = useState<string[]>([]);
  const [leaving, setLeaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [report, setReport] = useState<ReportSpec | null>(null);

  // the team, its roster and my open requests: fetched, then put in state
  const fetchAll = useCallback(
    () => Promise.all([fetchTeam(client, teamId), fetchMembers(client, teamId), myRequests(client).catch(() => ({ requests: [] as TeamRequest[] }))]),
    [client, teamId],
  );
  const show = useCallback(
    ([found, roster, requests]: Awaited<ReturnType<typeof fetchAll>>) => {
      setTeam(found);
      setMembers(roster.members);
      setUsers(roster.users);
      setMine(requests.requests.filter((r) => r.team === teamId && r.status === "Pending"));
    },
    [teamId],
  );
  const load = useCallback(async () => show(await fetchAll()), [fetchAll, show]);

  useEffect(() => {
    let live = true;
    fetchAll().then(
      (data) => {
        if (!live) return;
        show(data);
        setError(undefined);
      },
      (err) => live && setError(describeError(err)),
    );
    return () => {
      live = false;
    };
    // a team event (members, requests, the team itself) loads it again
  }, [fetchAll, show, attempt, version]);

  const myRole = members.find((m) => m.user === me)?.role;
  const invite = mine.find((r) => r.kind === "Invite");
  const application = mine.find((r) => r.kind === "Application");
  const sorted = useMemo(() => sortMembers(members), [members]);
  const userOf = (id: string) => users.find((u) => u._id === id);
  const media = client.configuration?.features?.autumn?.url;
  const avatarOf = (user?: TeamUser) => {
    const id = fileId(user?.avatar);
    return media && id ? `${media}/avatars/${id}` : undefined;
  };

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(undefined);
    try {
      await work();
      await load();
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <ScreenHeader back>
      <Icon name="users-three" size="lg" color={palette.fg2} />
      <AText variant="subheadingTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
        {t`Teams`}
      </AText>
    </ScreenHeader>
  );

  const body = () => {
    if (error && !team)
      return (
        <View style={{ gap: 12, alignItems: "flex-start" }}>
          <NoteBox tone="danger">{error}</NoteBox>
          <Button size="sm" variant="tonal" label={t`Try again`} testID="team-retry" onPress={() => setAttempt((n) => n + 1)} />
        </View>
      );
    if (!team) return <SkeletonRows count={4} />;
    const questions = team.recruiting.questions;
    const ready = questions.every((_, i) => (answers[i] ?? "").trim());
    const record = [
      { value: team.record.tournaments, label: t`Tournaments`, id: "tournaments" },
      { value: team.record.wins, label: t`Tournament wins`, id: "wins" },
      { value: team.record.matches_won, label: t`Matches won`, id: "won" },
      { value: team.record.matches_lost, label: t`Matches lost`, id: "lost" },
    ];
    const count = team.member_count ?? members.length;
    return (
      <View style={{ gap: 24 }}>
        <View testID="team-head" style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <TeamLogo team={team} size={64} />
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <AText testID="team-name" autoDir variant="title" weight="bold" color={palette.header} numberOfLines={2} style={{ flexShrink: 1 }}>
                {team.name}
              </AText>
              <TeamTag team={{ id: team._id, tag: team.tag, colour: team.tag_colour ?? undefined }} inert />
            </View>
            <AText variant="small" color={palette.fg2} testID="team-member-count">
              {[t`${count} of ${memberCap(team)} members`, team.region ? labels.region(team.region) : ""].filter(Boolean).join(" · ")}
            </AText>
            {team.recruiting.open ? <Pill label={t`Recruiting`} tone="success" testID="team-recruiting" /> : null}
          </View>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {invite ? (
            <>
              <Button size="sm" label={t`Join`} disabled={busy} testID="team-join" onPress={() => void run(() => acceptInvite(client, invite._id))} />
              <Button size="sm" variant="tonal" label={t`Decline`} disabled={busy} testID="team-decline" onPress={() => void run(() => declineInvite(client, invite._id))} />
            </>
          ) : application ? (
            <>
              <Pill label={t`Application sent`} tone="accent" testID="team-application-sent" />
              <Button size="sm" variant="tonal" label={t`Withdraw`} disabled={busy} testID="team-withdraw" onPress={() => void run(() => withdraw(client, application._id))} />
            </>
          ) : !myRole && team.recruiting.open && !applying ? (
            <Button size="sm" label={t`Apply to join`} disabled={busy} testID="team-apply" onPress={() => setApplying(true)} />
          ) : null}
          {myRole ? <Pill label={labels.role(myRole)} tone="neutral" dot={false} testID="team-my-role" /> : null}
          {myRole && team.chat ? (
            <Button size="sm" variant="tonal" icon="chat-circle" label={t`Team chat`} testID="team-chat" onPress={() => router.push({ pathname: "/channel/[id]", params: { id: team.chat! } })} />
          ) : null}
          {myRole === "Captain" ? (
            <Button size="sm" variant="tonal" icon="pencil-simple" label={t`Edit team`} testID="team-edit" onPress={() => router.push({ pathname: "/team-edit/[id]", params: { id: team._id } })} />
          ) : null}
          {canRecruit(myRole) ? (
            <Button size="sm" variant="tonal" icon="users-three" label={t`Manage team`} testID="team-manage" onPress={() => router.push({ pathname: "/team-manage/[id]", params: { id: team._id } })} />
          ) : null}
          {!myRole ? (
            <Button
              size="sm"
              variant="text"
              icon="flag"
              label={t`Report team`}
              testID="team-report"
              onPress={() => setReport({ kind: "Team", id: team._id, label: team.name })}
            />
          ) : null}
          {myRole && myRole !== "Captain" ? (
            <Button
              size="sm"
              variant="tonal"
              danger
              label={leaving ? t`Press again to confirm` : t`Leave team`}
              disabled={busy || !me}
              testID="team-leave"
              onPress={() => {
                if (!leaving) return setLeaving(true);
                setLeaving(false);
                void run(() => removeMember(client, team._id, me!));
              }}
            />
          ) : null}
        </View>
        {actionError ? <NoteBox tone="danger">{actionError}</NoteBox> : null}

        {applying ? (
          <Card testID="team-apply-form" gap={12}>
            <AText variant="label" weight="semibold" color={palette.header}>
              {t`Apply to ${team.name}`}
            </AText>
            <TextField label={t`Message (optional)`} helper={t`Say who you are and what you play.`} value={message} onChangeText={setMessage} maxLength={LIMITS.message} multiline testID="team-apply-message" />
            {questions.map((question, i) => (
              <TextField
                key={i}
                label={question}
                value={answers[i] ?? ""}
                onChangeText={(v) => setAnswers((old) => Object.assign([...old], { [i]: v }))}
                maxLength={LIMITS.answer}
                testID={`team-apply-answer-${i}`}
              />
            ))}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button
                grow
                label={t`Apply to join`}
                disabled={!ready || busy}
                status={busy ? "submitting" : "ready"}
                testID="team-apply-send"
                onPress={() =>
                  void run(async () => {
                    await apply(client, team._id, message, questions.map((_, i) => (answers[i] ?? "").trim()));
                    setApplying(false);
                  })
                }
              />
              <Button grow variant="tonal" label={t`Cancel`} onPress={() => setApplying(false)} />
            </View>
          </Card>
        ) : null}


        <Block title={t`About the team`}>
          {team.description ? (
            <AText testID="team-description" autoDir variant="bodyLoose" color={palette.fg}>
              {team.description}
            </AText>
          ) : null}
          {team.games.length ? (
            <AText testID="team-games" autoDir variant="label" color={palette.fg2}>
              {team.games.join(" · ")}
            </AText>
          ) : null}
          {team.languages.length ? (
            <AText variant="label" color={palette.fg2}>
              {team.languages.map(labels.language).join(" · ")}
            </AText>
          ) : null}
          {team.recruiting.open && team.recruiting.note ? (
            <NoteBox tone="info" testID="team-recruiting-note">
              {team.recruiting.note}
            </NoteBox>
          ) : null}
        </Block>

        <Block title={t({ message: "Record", context: "team record" })}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {record.map((r) => (
              <Tile key={r.id} value={String(r.value)} label={r.label} testID={`team-record-${r.id}`} />
            ))}
          </View>
        </Block>

        <Block title={t`Trophies`}>
          {team.trophies.length ? (
            <RowGroup>
              {team.trophies.map((trophy, i) => (
                <ListRow
                  key={`${trophy.tournament}-${i}`}
                  first={i === 0}
                  icon={trophy.placed === 1 ? "crown" : "medal"}
                  title={trophy.tournament_name || trophy.name || t`Tournament`}
                  autoDir
                  description={[labels.placed(trophy.placed), trophy.server_name, labels.date(trophy.at)].filter(Boolean).join(" · ")}
                  testID={`team-trophy-${i}`}
                />
              ))}
            </RowGroup>
          ) : (
            <AText variant="small" color={palette.muted}>
              {t`No trophies yet.`}
            </AText>
          )}
        </Block>

        <Block title={t`Members`}>
          {sorted.length ? (
            <RowGroup>
              {sorted.map((member, i) => (
                <ListRow
                  key={member.user}
                  first={i === 0}
                  leading={<Avatar url={avatarOf(userOf(member.user))} name={nameOf(userOf(member.user))} size={24} />}
                  title={nameOf(userOf(member.user))}
                  autoDir
                  description={labels.role(member.role)}
                  testID={`team-member-${member.user}`}
                />
              ))}
            </RowGroup>
          ) : (
            <EmptyState icon="users-three" title={t`No members yet.`} />
          )}
        </Block>
      </View>
    );
  };

  return (
    <SafeAreaView testID="team-page" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      {header}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96, gap: 24 }}>{body()}</ScrollView>
      <ReportSheet spec={report} onClose={() => setReport(null)} />
    </SafeAreaView>
  );
}
