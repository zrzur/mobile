import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { RowGroup } from "@/ui/app/parts";
import { TextField } from "@/ui/auth/parts";
import { Button } from "@/ui/kit/Button";
import { SheetHeader } from "@/ui/kit/Layout";
import { ListRow } from "@/ui/kit/ListRow";
import { Pill } from "@/ui/kit/Pill";
import { Sheet } from "@/ui/kit/Sheet";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { EmptyState, NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { approve, disqualify, reject } from "./api";
import { useTournamentLabels } from "./labels";
import { LIMITS, waitlistPosition } from "./logic";
import { Block } from "./parts";
import { useLoadUsers, usePersonName } from "./PeopleField";
import { useParticipants, useParticipantsLoaded } from "./store";
import type { Participant, ParticipantStatus, Tournament } from "./types";

const ORDER: ParticipantStatus[] = ["Pending", "CheckedIn", "Registered", "Waitlisted", "Eliminated", "Disqualified"];

/**
 * Everyone who entered, by where they stand; organisers approve or refuse
 * entries, organisers and referees disqualify with a reason (logged).
 */
export function PlayersTab({ tournament: tt, organiser, referee }: { tournament: Tournament; organiser: boolean; referee: boolean }) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const participants = useParticipants(tt._id);
  const loaded = useParticipantsLoaded(tt._id);
  const nameOf = usePersonName();
  const [open, setOpen] = useState<Participant>();
  if (!loaded) return <SkeletonRows count={5} />;
  const groups = ORDER.map((status) => ({ status, list: participants.filter((p) => p.status === status).sort((a, b) => (a.seed ?? 9999) - (b.seed ?? 9999) || Date.parse(a.created_at) - Date.parse(b.created_at)) })).filter(
    (g) => g.list.length && (g.status !== "Pending" || organiser),
  );
  if (!groups.length) return <EmptyState icon="users-three" title={t`Nobody has entered yet`} text={t`Entries show here as they come in.`} testID="players-empty" />;
  return (
    <View style={{ gap: 24 }} testID="players">
      {groups.map((g) => (
        <Block key={g.status} title={`${labels.participant(g.status).label} · ${g.list.length}`}>
          <RowGroup>
            {g.list.map((p, i) => {
              const position = p.status === "Waitlisted" ? waitlistPosition(participants, p._id) : undefined;
              const members = tt.team_size > 1 ? p.members.map((id) => nameOf(id, tt.server)).join(", ") : undefined;
              return (
                <ListRow
                  key={p._id}
                  first={i === 0}
                  testID={`player-${p._id}`}
                  icon={tt.champion === p._id ? "crown" : tt.team_size > 1 ? "users" : "user"}
                  title={p.name}
                  autoDir
                  titleEnd={p.seed ? <Pill label={t`Seed ${p.seed}`} dot={false} /> : undefined}
                  description={[position ? t`Number ${position} on the waiting list` : "", members ?? "", p.dq_reason ?? ""].filter(Boolean).join(" · ") || undefined}
                  chevron={organiser || referee}
                  onPress={organiser || referee ? () => setOpen(p) : undefined}
                />
              );
            })}
          </RowGroup>
        </Block>
      ))}
      <PlayerSheet tournament={tt} participant={open} organiser={organiser} onClose={() => setOpen(undefined)} />
    </View>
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
          {organiser && p.status === "Pending" ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button grow label={t`Approve`} status={busy === "approve" ? "submitting" : "ready"} testID="player-approve" onPress={() => void act("approve", () => approve(client, tt.server, tt._id, p._id))} />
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
