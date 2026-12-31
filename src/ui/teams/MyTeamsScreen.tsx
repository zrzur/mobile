import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup, ScreenHeader } from "@/ui/app/parts";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { EmptyState, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { acceptInvite, declineInvite, myRequests, userTeams, withdraw } from "./api";
import { useTeamLabels } from "./labels";
import { FREE } from "./logic";
import { Block, TeamRow } from "./parts";
import { useTeamsVersion } from "./store";
import type { Team, TeamRequest, TeamRole, TeamUser } from "./types";

/**
 * Your teams (proposal 0008): invites to answer, the teams you are in, the
 * applications you sent, and Create a team.
 */
export function MyTeamsScreen() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const labels = useTeamLabels();
  const version = useTeamsVersion();
  const [teams, setTeams] = useState<{ team: Team; role: TeamRole }[]>();
  const [requests, setRequests] = useState<TeamRequest[]>([]);
  const [requestTeams, setRequestTeams] = useState<Team[]>([]);
  const [people, setPeople] = useState<TeamUser[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  // my teams and my open requests: fetched, then put in state
  const fetchAll = useCallback(async () => (me ? Promise.all([userTeams(client, me), myRequests(client)]) : undefined), [client, me]);
  const show = useCallback((data: Awaited<ReturnType<typeof fetchAll>>) => {
    if (!data) return;
    const [own, pending] = data;
    setTeams(own);
    setRequests(pending.requests.filter((r) => r.status === "Pending"));
    setRequestTeams(pending.teams);
    setPeople(pending.users);
  }, []);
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
  }, [fetchAll, show, attempt, version]);

  const act = async (id: string, work: () => Promise<unknown>) => {
    setBusy(id);
    try {
      await work();
      await load();
      setError(undefined);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };

  const teamOfRequest = (r: TeamRequest) => requestTeams.find((x) => x._id === r.team);
  const nameOf = (id: string) => {
    const u = people.find((p) => p._id === id);
    return u?.display_name || u?.username || "…";
  };
  const invites = requests.filter((r) => r.kind === "Invite");
  const applications = requests.filter((r) => r.kind === "Application");
  const full = (teams?.length ?? 0) >= FREE.teamsPerUser;
  const create = () => router.push("/team-new");

  return (
    <SafeAreaView testID="my-teams-page" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <Icon name="users-three" size="lg" color={palette.fg2} />
        <AText variant="subheadingTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {t`My teams`}
        </AText>
        <Button size="sm" icon="plus" label={t`Create a team`} disabled={full} testID="my-teams-create" onPress={create} />
      </ScreenHeader>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 96, gap: 24 }}>
        {error ? (
          <View style={{ gap: 8, alignItems: "flex-start" }}>
            <NoteBox tone="danger">{error}</NoteBox>
            {!teams ? <Button size="sm" variant="tonal" label={t`Try again`} testID="my-teams-retry" onPress={() => setAttempt((n) => n + 1)} /> : null}
          </View>
        ) : null}
        {!teams && !error ? <SkeletonRows count={3} /> : null}

        {invites.length ? (
          <Block title={t`Team invite`} testID="my-teams-invites">
            <RowGroup>
              {invites.map((r, i) => {
                const team = teamOfRequest(r);
                return team ? (
                  <View key={r._id} style={{ gap: 8, paddingBottom: 12 }}>
                    <TeamRow team={team} first={i === 0} description={t`Invited by ${nameOf(r.by)}`} />
                    <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16 }}>
                      <Button size="sm" label={t`Join`} disabled={!!busy} status={busy === r._id ? "submitting" : "ready"} testID={`my-teams-join-${r._id}`} onPress={() => void act(r._id, () => acceptInvite(client, r._id))} />
                      <Button size="sm" variant="tonal" label={t`Decline`} disabled={!!busy} testID={`my-teams-decline-${r._id}`} onPress={() => void act(r._id, () => declineInvite(client, r._id))} />
                    </View>
                  </View>
                ) : null;
              })}
            </RowGroup>
          </Block>
        ) : null}

        {teams ? (
          <Block title={t`Your teams`} aside={<AText variant="caption" color={palette.fg2}>{t`${teams.length} of ${FREE.teamsPerUser}`}</AText>}>
            {teams.length ? (
              <RowGroup>
                {teams.map((x, i) => (
                  <TeamRow key={x.team._id} team={x.team} first={i === 0} description={labels.role(x.role)} />
                ))}
              </RowGroup>
            ) : (
              <EmptyState
                icon="users-three"
                text={t`You're not in a team yet. Create one, or find one that is recruiting.`}
                action={
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button size="sm" label={t`Create a team`} onPress={create} testID="my-teams-empty-create" />
                    <Button size="sm" variant="tonal" label={t`Find a team`} onPress={() => router.push("/discover")} />
                  </View>
                }
                testID="my-teams-empty"
              />
            )}
          </Block>
        ) : null}

        {applications.length ? (
          <Block title={t`Applications sent`} testID="my-teams-applications">
            <RowGroup>
              {applications.map((r, i) => {
                const team = teamOfRequest(r);
                return team ? (
                  <TeamRow
                    key={r._id}
                    team={team}
                    first={i === 0}
                    description={t({ message: "Waiting", context: "team request" })}
                    end={<Button size="sm" variant="tonal" label={t`Withdraw`} disabled={!!busy} testID={`my-teams-withdraw-${r._id}`} onPress={() => void act(r._id, () => withdraw(client, r._id))} />}
                  />
                ) : null;
              })}
            </RowGroup>
          </Block>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
