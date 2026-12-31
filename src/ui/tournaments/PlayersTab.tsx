import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { type ReactElement, useCallback, useMemo, useState } from "react";
import { FlatList, type NativeScrollEvent, type NativeSyntheticEvent, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { TextField } from "@/ui/auth/parts";
import { Button } from "@/ui/kit/Button";
import { SheetHeader } from "@/ui/kit/Layout";
import { ListRow } from "@/ui/kit/ListRow";
import { Pill } from "@/ui/kit/Pill";
import { Sheet } from "@/ui/kit/Sheet";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { EmptyState, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { radius } from "@/theme/tokens";

import { approve, disqualify, reject } from "./api";
import { useTournamentLabels } from "./labels";
import { LIMITS, pendingReason, waitlistPosition } from "./logic";
import { useLoadUsers, usePersonName } from "./PeopleField";
import { useParticipants, useParticipantsLoaded } from "./store";
import type { Participant, ParticipantStatus, Tournament } from "./types";

const ORDER: ParticipantStatus[] = ["Pending", "CheckedIn", "Registered", "Waitlisted", "Eliminated", "Disqualified"];

type Item = { kind: "head"; status: ParticipantStatus; count: number; first: boolean } | { kind: "row"; p: Participant; first: boolean; last: boolean };

/** How the page's list scrolls: padding, pull to refresh, and what shows above the players */
export type PlayersListProps = { header?: ReactElement | null; refreshControl?: ReactElement; onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void; contentContainerStyle?: object };

/**
 * Everyone who entered, by where they stand; organisers approve or refuse
 * entries, organisers and referees disqualify with a reason (logged). The
 * tab is the page's own list (a FlatList: a tournament may have 1024
 * entries), so only the rows on screen are drawn.
 */
export function PlayersTab({ tournament: tt, organiser, referee, header, refreshControl, onScroll, contentContainerStyle }: { tournament: Tournament; organiser: boolean; referee: boolean } & PlayersListProps) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const labels = useTournamentLabels();
  const participants = useParticipants(tt._id);
  const loaded = useParticipantsLoaded(tt._id);
  const nameOf = usePersonName();
  const [open, setOpen] = useState<Participant>();
  const items = useMemo(() => {
    const out: Item[] = [];
    for (const status of ORDER) {
      if (status === "Pending" && !organiser) continue;
      const list = participants.filter((p) => p.status === status).sort((a, b) => (a.seed ?? 9999) - (b.seed ?? 9999) || Date.parse(a.created_at) - Date.parse(b.created_at));
      if (!list.length) continue;
      out.push({ kind: "head", status, count: list.length, first: !out.length });
      list.forEach((p, i) => out.push({ kind: "row", p, first: i === 0, last: i === list.length - 1 }));
    }
    return out;
  }, [participants, organiser]);
  const waiting = useMemo(() => new Map(participants.filter((p) => p.status === "Waitlisted").map((p) => [p._id, waitlistPosition(participants, p._id)])), [participants]);

  const renderItem = useCallback(
    ({ item }: { item: Item }) => {
      if (item.kind === "head") {
        return (
          <View style={{ paddingTop: item.first ? 0 : 24, paddingBottom: 12 }}>
            <AText variant="subheadingTight" weight="semibold" color={palette.header} accessibilityRole="header">
              {`${item.status === "Pending" ? t`Not placed yet` : labels.participant(item.status).label} · ${item.count}`}
            </AText>
          </View>
        );
      }
      const p = item.p;
      const position = waiting.get(p._id);
      const members = tt.team_size > 1 ? p.members.map((id) => nameOf(id, tt.server)).join(", ") : undefined;
      const pending = pendingReason(p, tt.team_size);
      return (
        // the look of a RowGroup, a row at a time
        <View style={{ backgroundColor: palette.field, overflow: "hidden", borderTopLeftRadius: item.first ? radius.lg : 0, borderTopRightRadius: item.first ? radius.lg : 0, borderBottomLeftRadius: item.last ? radius.lg : 0, borderBottomRightRadius: item.last ? radius.lg : 0 }}>
          <ListRow
            first={item.first}
            testID={`player-${p._id}`}
            icon={tt.champion === p._id ? "crown" : tt.team_size > 1 ? "users" : "user"}
            title={p.name}
            autoDir
            titleEnd={p.seed ? <Pill label={t`Seed ${p.seed}`} dot={false} /> : undefined}
            description={
              [
                pending === "incomplete" ? t`Team not complete yet` : pending === "approval" ? t`Waiting for approval` : "",
                position ? plural(position, { one: "Number # on the waiting list", other: "Number # on the waiting list" }) : "",
                members ?? "",
                p.dq_reason ?? "",
              ]
                .filter(Boolean)
                .join(" · ") || undefined
            }
            chevron={organiser || referee}
            onPress={organiser || referee ? () => setOpen(p) : undefined}
          />
        </View>
      );
    },
    [palette, t, labels, waiting, tt.team_size, tt.server, tt.champion, nameOf, organiser, referee],
  );

  return (
    <>
      <FlatList
        testID={loaded && items.length ? "players" : undefined}
        data={loaded ? items : []}
        keyExtractor={(item) => (item.kind === "head" ? `head-${item.status}` : item.p._id)}
        renderItem={renderItem}
        ListHeaderComponent={header ? <View style={{ paddingBottom: 24 }}>{header}</View> : undefined}
        ListEmptyComponent={!loaded ? <SkeletonRows count={5} /> : <EmptyState icon="users-three" title={t`Nobody has entered yet`} text={t`Entries show here as they come in.`} testID="players-empty" />}
        initialNumToRender={20}
        windowSize={7}
        refreshControl={refreshControl}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={contentContainerStyle}
      />
      <PlayerSheet tournament={tt} participant={open} organiser={organiser} onClose={() => setOpen(undefined)} />
    </>
  );
}

function PlayerSheet({ tournament: tt, participant: p, organiser, onClose }: { tournament: Tournament; participant?: Participant; organiser: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const labels = useTournamentLabels();
  const nameOf = usePersonName();
  const [reason, setReason] = useState("");
  const [dq, setDq] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  useLoadUsers(p ? [...p.members, ...(p.substitutes ?? [])] : []);
  const close = () => {
    setReason("");
    setDq(false);
    setError(undefined);
    onClose();
  };
  const act = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError(undefined);
    try {
      await action();
      close();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };
  const canDq = !!p && p.status !== "Disqualified" && p.status !== "Withdrawn" && tt.status !== "Finished" && tt.status !== "Cancelled";
  return (
    <Sheet visible={!!p} onClose={close} testID="player-sheet">
      {p ? (
        <View style={{ gap: 16 }}>
          <SheetHeader title={p.name} />
          <Pill label={labels.participant(p.status).label} tone={labels.participant(p.status).tone} />
          {tt.team_size > 1 ? (
            <AText variant="label" color={palette.fg2}>
              {p.members.map((id) => (id === p.captain ? t`${nameOf(id, tt.server)} (captain)` : nameOf(id, tt.server))).join(", ")}
            </AText>
          ) : null}
          {p.substitutes?.length ? (
            <AText variant="label" color={palette.fg2} testID="player-substitutes">
              {t`Substitutes: ${p.substitutes.map((id) => nameOf(id, tt.server)).join(", ")}`}
            </AText>
          ) : null}
          {p.answers?.length ? (
            <View style={{ gap: 8 }} testID="player-answers" accessibilityLabel={t`Answers`}>
              {p.answers.map((a) => (
                <View key={a.question} style={{ gap: 2 }}>
                  <AText variant="caption" weight="semibold" color={palette.fg2}>
                    {tt.questions?.find((q) => q.id === a.question)?.label ?? a.question}
                  </AText>
                  <AText autoDir variant="label" color={palette.fg} selectable>
                    {a.value}
                  </AText>
                </View>
              ))}
            </View>
          ) : null}
          {tt.rules_acceptance && p.rules_accepted_at ? (
            <AText variant="small" color={palette.fg2} testID="player-rules-accepted">
              {t`Accepted the rules ${labels.when(p.rules_accepted_at)}`}
            </AText>
          ) : null}
          {organiser && pendingReason(p, tt.team_size) === "incomplete" ? (
            <AText variant="small" color={palette.fg2} testID="player-incomplete">
              {plural(tt.team_size - p.members.length, {
                one: "The team is not complete: # more player has to join before it can be approved.",
                other: "The team is not complete: # more players have to join before it can be approved.",
              })}
            </AText>
          ) : null}
          {organiser && p.status === "Pending" ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {pendingReason(p, tt.team_size) === "incomplete" ? null : <Button grow label={t`Approve`} status={busy === "approve" ? "submitting" : "ready"} testID="player-approve" onPress={() => void act("approve", () => approve(client, tt.server, tt._id, p._id))} />}
              <Button grow variant="outline" danger label={t`Refuse`} status={busy === "reject" ? "submitting" : "ready"} testID="player-reject" onPress={() => void act("reject", () => reject(client, tt.server, tt._id, p._id))} />
            </View>
          ) : null}
          {canDq ? (
            dq ? (
              <View style={{ gap: 8 }}>
                <TextField testID="player-dq-reason" label={t`Reason (everyone in the tournament sees it)`} value={reason} onChangeText={setReason} maxLength={LIMITS.dqReason} multiline />
                <Button danger variant="danger" label={t`Disqualify`} disabled={!reason.trim()} status={busy === "dq" ? "submitting" : "ready"} testID="player-dq-confirm" onPress={() => void act("dq", () => disqualify(client, tt.server, tt._id, p._id, reason))} />
              </View>
            ) : (
              <Button variant="outline" danger icon="prohibit" label={t`Disqualify…`} testID="player-dq" onPress={() => setDq(true)} />
            )
          ) : null}
          {error ? <NoteBox tone="danger">{error}</NoteBox> : null}
        </View>
      ) : null}
    </Sheet>
  );
}
