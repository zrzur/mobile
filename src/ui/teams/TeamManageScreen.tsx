import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useSelfId } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup, ScreenHeader, SearchField } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Avatar } from "@/ui/Avatar";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Card } from "@/ui/kit/Layout";
import { ListRow } from "@/ui/kit/ListRow";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { EmptyState, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { confirmsName } from "@/ui/settings/accountLogic";

import { acceptApplication, disbandTeam, fetchMembers, fetchTeam, handOver, invite, refuseApplication, removeMember, setRole, teamRequests, withdraw } from "./api";
import { useTeamLabels } from "./labels";
import { FREE, LIMITS, PLUS, fileId, memberActions, sortMembers } from "./logic";
import { Block, FeatherHint } from "./parts";
import { useTeamsVersion } from "./store";
import type { Team, TeamMember, TeamRequest, TeamUser } from "./types";

/** Case- and mark-blind search text */
const fold = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[̀-ًͯ-ٟ]/g, "")
    .toLocaleLowerCase();

/** At most this many people offered under the search */
const OFFERED = 8;

/**
 * Manage a team (proposal 0008), for the captain and co-captains: roles,
 * Make captain and Remove; invite people and cancel invites; answer
 * applications; and, for the captain, disband the team.
 */
export function TeamManageScreen({ teamId }: { teamId: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useSelfId();
  const labels = useTeamLabels();
  const version = useTeamsVersion();
  const [team, setTeam] = useState<Team>();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [requests, setRequests] = useState<TeamRequest[]>([]);
  const [people, setPeople] = useState<TeamUser[]>([]);
  const [error, setError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [open, setOpen] = useState<string>();
  const [confirm, setConfirm] = useState<string>();
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState("");

  const fetchAll = useCallback(
    () => Promise.all([fetchTeam(client, teamId), fetchMembers(client, teamId), teamRequests(client, teamId).catch(() => ({ requests: [] as TeamRequest[], users: [] as TeamUser[] }))]),
    [client, teamId],
  );
  const show = useCallback(([found, roster, pending]: Awaited<ReturnType<typeof fetchAll>>) => {
    setTeam(found);
    setMembers(roster.members);
    setRequests(pending.requests.filter((r) => r.status === "Pending"));
    setPeople([...roster.users, ...pending.users]);
  }, []);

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
  }, [fetchAll, show, version]);

  const run = async (key: string, work: () => Promise<unknown>) => {
    setBusy(key);
    setActionError(undefined);
    setConfirm(undefined);
    try {
      await work();
      show(await fetchAll());
      return true;
    } catch (err) {
      setActionError(describeError(err));
      return false;
    } finally {
      setBusy(undefined);
    }
  };
  /** A step that can't be undone asks twice: the first press arms it */
  const twice = (key: string, work: () => Promise<unknown>) => {
    if (confirm !== key) return setConfirm(key);
    void run(key, work);
  };

  // the team is gone afterwards: nothing to load again, back to My teams
  const disband = async () => {
    setBusy("disband");
    setActionError(undefined);
    try {
      await disbandTeam(client, teamId, typed.trim());
      router.replace("/teams");
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };

  const myRole = members.find((m) => m.user === me)?.role;
  const captain = myRole === "Captain";
  const sorted = useMemo(() => sortMembers(members), [members]);
  const media = client.configuration?.features?.autumn?.url;
  const personOf = (id: string): TeamUser | undefined => people.find((u) => u._id === id) ?? (client.users?.get?.(id) ? { _id: id, username: client.users.get(id)!.username, display_name: client.users.get(id)!.displayName } : undefined);
  const nameOf = (id: string) => {
    const u = personOf(id);
    return u?.display_name || u?.username || "…";
  };
  const avatarOf = (id: string) => {
    const file = fileId(personOf(id)?.avatar);
    return media && file ? `${media}/avatars/${file}` : undefined;
  };

  // people to invite: friends first, then anyone the app knows who matches
  const known = useSolid(
    useCallback(
      () =>
        (client.users?.filter?.((u) => !u.bot && u.id !== me) ?? [])
          .map((u) => `${u.relationship === "Friend" ? 0 : 1}\u0001${u.id}\u0001${u.displayName ?? ""}\u0001${u.username}`)
          .join("\u0002"),
      [client, me],
    ),
  );
  const offered = useMemo(() => {
    const q = fold(query.trim());
    const inTeam = new Set([...members.map((m) => m.user), ...requests.filter((r) => r.kind === "Invite").map((r) => r.user)]);
    return (known ? known.split("\u0002") : [])
      .map((row) => {
        const [rank, id, display, username] = row.split("\u0001");
        return { rank: Number(rank), id, name: display || username, username };
      })
      .filter((p) => !inTeam.has(p.id) && (q ? fold(`${p.name} ${p.username}`).includes(q) : p.rank === 0))
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
      .slice(0, OFFERED);
  }, [known, query, members, requests]);

  const invites = requests.filter((r) => r.kind === "Invite");
  const applications = requests.filter((r) => r.kind === "Application");
  const cap = team?.perks?.team_members ?? FREE.members;
  const coCap = team?.perks?.team_cocaptains ?? FREE.cocaptains;
  const coCount = members.filter((m) => m.role === "CoCaptain").length;
  const hint = captain && !team?.perks?.plus && cap < PLUS.members;

  const body = () => {
    if (error && !team) return <NoteBox tone="danger">{error}</NoteBox>;
    if (!team) return <SkeletonRows count={4} />;
    if (myRole !== "Captain" && myRole !== "CoCaptain") return <NoteBox tone="info">{t`Only the captain or a co-captain can do this.`}</NoteBox>;
    return (
      <View style={{ gap: 32 }}>
        {actionError ? <NoteBox tone="danger">{actionError}</NoteBox> : null}

        <Block title={t`Members`} aside={<AText variant="caption" color={palette.fg2}>{t`${members.length} of ${cap}`}</AText>} testID="team-manage-members">
          <AText variant="small" color={palette.fg2}>
            {t`Co-captains: ${coCount} of ${coCap}.`}
          </AText>
          {hint ? <FeatherHint label={t`Up to ${PLUS.members} members and ${PLUS.cocaptains} co-captains with Feather`} testID="team-manage-feather-hint" /> : null}
          <RowGroup>
            {sorted.map((m, i) => {
              const can = memberActions(myRole, m.role);
              const any = can.promote || can.demote || can.handOver || can.remove;
              const expanded = open === m.user;
              return (
                <View key={m.user}>
                  <ListRow
                    first={i === 0}
                    leading={<Avatar url={avatarOf(m.user)} name={nameOf(m.user)} size={24} />}
                    title={nameOf(m.user)}
                    autoDir
                    description={labels.role(m.role)}
                    chevron={any ? (expanded ? "up" : "down") : undefined}
                    onPress={any ? () => setOpen(expanded ? undefined : m.user) : undefined}
                    accessibilityLabel={t`Role of ${nameOf(m.user)}`}
                    testID={`team-manage-member-${m.user}`}
                  />
                  {expanded ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, paddingBottom: 12 }}>
                      {can.promote ? (
                        <Button size="sm" variant="tonal" label={t({ message: "Make co-captain", context: "team role" })} disabled={!!busy || coCount >= coCap} testID={`team-manage-promote-${m.user}`} onPress={() => void run(m.user, () => setRole(client, teamId, m.user, "CoCaptain"))} />
                      ) : null}
                      {can.demote ? (
                        <Button size="sm" variant="tonal" label={t({ message: "Make member", context: "team role" })} disabled={!!busy} testID={`team-manage-demote-${m.user}`} onPress={() => void run(m.user, () => setRole(client, teamId, m.user, "Member"))} />
                      ) : null}
                      {can.handOver ? (
                        <Button
                          size="sm"
                          variant="tonal"
                          label={confirm === `captain-${m.user}` ? t`Press again: ${nameOf(m.user)} becomes captain` : t`Make captain`}
                          disabled={!!busy}
                          testID={`team-manage-captain-${m.user}`}
                          onPress={() => twice(`captain-${m.user}`, () => handOver(client, teamId, m.user))}
                        />
                      ) : null}
                      {can.remove ? (
                        <Button
                          size="sm"
                          variant="tonal"
                          danger
                          label={confirm === `remove-${m.user}` ? t`Press again to confirm` : t`Remove ${nameOf(m.user)}`}
                          disabled={!!busy}
                          testID={`team-manage-remove-${m.user}`}
                          onPress={() => twice(`remove-${m.user}`, () => removeMember(client, teamId, m.user))}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </RowGroup>
        </Block>

        <Block title={t`Invite players`} testID="team-manage-invite">
          <View style={{ flexDirection: "row", minHeight: 44 }}>
            <SearchField value={query} onChange={setQuery} placeholder={t`Search your friends and people you know`} testID="team-manage-search" />
          </View>
          <TextField label={t`Message (optional)`} value={note} onChangeText={setNote} maxLength={LIMITS.message} testID="team-manage-invite-message" />
          {offered.length ? (
            <RowGroup>
              {offered.map((p, i) => (
                <ListRow
                  key={p.id}
                  first={i === 0}
                  leading={<Avatar url={avatarOf(p.id)} name={p.name} size={24} />}
                  title={p.name}
                  autoDir
                  description={`@${p.username}`}
                  end={
                    <Button
                      size="sm"
                      variant="tonal"
                      label={t`Invite`}
                      disabled={!!busy || members.length >= cap}
                      status={busy === `invite-${p.id}` ? "submitting" : "ready"}
                      testID={`team-manage-invite-${p.id}`}
                      onPress={() => void run(`invite-${p.id}`, () => invite(client, teamId, p.id, note)).then((ok) => ok && setNote(""))}
                    />
                  }
                  testID={`team-manage-offer-${p.id}`}
                />
              ))}
            </RowGroup>
          ) : query.trim() ? (
            <AText variant="small" color={palette.muted}>
              {t`No one found. Only people you share a server or a chat with can be found here.`}
            </AText>
          ) : null}
        </Block>

        <Block title={t`Invites sent`} testID="team-manage-invites">
          {invites.length ? (
            <RowGroup>
              {invites.map((r, i) => (
                <ListRow
                  key={r._id}
                  first={i === 0}
                  leading={<Avatar url={avatarOf(r.user)} name={nameOf(r.user)} size={24} />}
                  title={nameOf(r.user)}
                  autoDir
                  description={t({ message: "Waiting", context: "team request" })}
                  end={<Button size="sm" variant="tonal" label={t`Cancel invite`} disabled={!!busy} testID={`team-manage-cancel-${r._id}`} onPress={() => void run(r._id, () => withdraw(client, r._id))} />}
                  testID={`team-manage-sent-${r._id}`}
                />
              ))}
            </RowGroup>
          ) : (
            <AText variant="small" color={palette.muted}>
              {t`No invites are waiting.`}
            </AText>
          )}
        </Block>

        <Block title={t`Applications`} testID="team-manage-applications">
          {applications.length ? (
            applications.map((r) => (
              <Card key={r._id} gap={8} testID={`team-manage-application-${r._id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Avatar url={avatarOf(r.user)} name={nameOf(r.user)} size={24} />
                  <AText autoDir variant="label" weight="semibold" color={palette.header} style={{ flex: 1 }} numberOfLines={1}>
                    {nameOf(r.user)}
                  </AText>
                </View>
                {r.message ? (
                  <AText autoDir variant="bodyLoose" color={palette.fg}>
                    {r.message}
                  </AText>
                ) : null}
                {r.answers.map((answer, i) => (
                  <View key={i} style={{ gap: 2 }}>
                    <AText autoDir variant="caption" weight="semibold" color={palette.fg2}>
                      {team.recruiting.questions[i] ?? t`Question ${i + 1}`}
                    </AText>
                    <AText autoDir variant="label" color={palette.fg}>
                      {answer}
                    </AText>
                  </View>
                ))}
                <TextField
                  label={t`Reason (optional)`}
                  value={reasons[r._id] ?? ""}
                  onChangeText={(v) => setReasons((old) => ({ ...old, [r._id]: v }))}
                  maxLength={LIMITS.reason}
                  testID={`team-manage-reason-${r._id}`}
                />
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button size="sm" label={t`Accept`} disabled={!!busy} testID={`team-manage-accept-${r._id}`} onPress={() => void run(r._id, () => acceptApplication(client, teamId, r._id))} />
                  <Button size="sm" variant="tonal" label={t`Refuse`} disabled={!!busy} testID={`team-manage-refuse-${r._id}`} onPress={() => void run(r._id, () => refuseApplication(client, teamId, r._id, reasons[r._id]))} />
                </View>
              </Card>
            ))
          ) : (
            <EmptyState icon="users-three" text={t`No applications are waiting.`} testID="team-manage-applications-empty" />
          )}
        </Block>

        {captain ? (
          <Block title={t`Disband the team`} testID="team-manage-disband">
            <AText variant="small" color={palette.fg2}>
              {t`The team, its tag and its record are gone for everyone. This can't be undone.`}
            </AText>
            <TextField label={t`Type the team's name to confirm`} value={typed} onChangeText={setTyped} autoCorrect={false} testID="team-manage-disband-name" />
            <View style={{ alignItems: "flex-start" }}>
              <Button
                size="sm"
                variant="danger"
                label={t`Disband`}
                disabled={!!busy || !confirmsName(typed, team.name)}
                testID="team-manage-disband-confirm"
                status={busy === "disband" ? "submitting" : "ready"}
                onPress={() => void disband()}
              />
            </View>
          </Block>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView testID="team-manage" style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader back>
        <Icon name="users-three" size="lg" color={palette.fg2} />
        <AText variant="subheadingTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
          {team ? team.name : t`Teams`}
        </AText>
      </ScreenHeader>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 96, gap: 24 }}>
        {body()}
      </ScrollView>
    </SafeAreaView>
  );
}
