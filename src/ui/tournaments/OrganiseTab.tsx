import { useLingui } from "@lingui/react/macro";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { Button } from "@/ui/kit/Button";
import { Card } from "@/ui/kit/Layout";
import { ListRow } from "@/ui/kit/ListRow";
import { ReorderList } from "@/ui/kit/ReorderList";
import { NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";
import { LevelBadge } from "@/ui/server/LevelLock";
import { limitLocked, perkLimit, usePerks } from "@/ui/server/perks";
import { ConfirmDialog } from "@/ui/settings/parts";

import { changeState, fetchLog, setReferees, setSeeds } from "./api";
import { useTournamentLabels } from "./labels";
import { moved, seedOrder } from "./logic";
import { Block, FieldCaption } from "./parts";
import { PeopleField, usePersonName } from "./PeopleField";
import { useParticipants } from "./store";
import type { StateChange, Tournament, TournamentLogEntry } from "./types";

/** Most referees the contract allows (a server's perks may set fewer) */
const MOST_REFEREES = 20;
const ROW = 52;

/** The steps an organiser may take by hand from each status */
export function nextSteps(t: Pick<Tournament, "status" | "checkin_minutes">): StateChange[] {
  switch (t.status) {
    case "Draft":
      return ["open", "cancel"];
    case "Registration":
      return t.checkin_minutes ? ["checkin", "start", "cancel"] : ["start", "cancel"];
    case "CheckIn":
      return ["start", "cancel"];
    case "Running":
      return ["finish", "cancel"];
    default:
      return [];
  }
}

/**
 * The organiser's tools (proposal 0006): move the tournament on by hand,
 * name referees, set the seeding before the start, read the log of every
 * decision. Referees see the log.
 */
export function OrganiseTab({ tournament: tt, organiser }: { tournament: Tournament; organiser: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const labels = useTournamentLabels();
  const perks = usePerks(tt.server);
  const participants = useParticipants(tt._id);
  const nameOf = usePersonName();
  const [confirm, setConfirm] = useState<StateChange>();
  // the referees as edited here (undefined: as the tournament has them)
  const [edited, setRefs] = useState<string[]>();
  const referees = edited ?? tt.referees;
  const [order, setOrder] = useState<string[]>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [log, setLog] = useState<TournamentLogEntry[] | null>(null);
  const [logError, setLogError] = useState<string>();

  const seeds = useMemo(() => seedOrder(participants), [participants]);
  const shownOrder = order ?? seeds.map((p) => p._id);
  const byId = new Map(participants.map((p) => [p._id, p]));
  const maxRefs = perkLimit(perks, "tournament_referees", MOST_REFEREES);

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

  const stepText: Record<StateChange, { label: string; title: string; text: string; danger: boolean }> = {
    open: { label: t`Open registration`, title: t`Open registration now?`, text: t`Members can enter at once. It is announced in the announcement channel.`, danger: false },
    checkin: { label: t`Open check-in`, title: t`Open check-in now?`, text: t`Players confirm they are here. Those who don't before the start lose their place.`, danger: false },
    start: { label: t`Start the tournament`, title: t`Start now?`, text: t`Unchecked entries are dropped, the waiting list fills free places, the bracket is drawn and the first matches open.`, danger: false },
    finish: { label: t`Finish`, title: t`Finish the tournament?`, text: t`Matches still open stay as they are. The champion is named from the results.`, danger: false },
    cancel: { label: t`Cancel the tournament`, title: t`Cancel the tournament?`, text: t`It stops for everyone and can't be started again. This is logged.`, danger: true },
  };
  const steps = organiser ? nextSteps(tt) : [];
  const canSeed = organiser && (tt.status === "Draft" || tt.status === "Registration" || tt.status === "CheckIn") && seeds.length > 1;

  const loadLog = () => {
    setLogError(undefined);
    fetchLog(client, tt.server, tt._id).then(setLog, (err) => setLogError(describeError(err)));
  };

  return (
    <View style={{ gap: 32 }} testID="organise">
      {steps.length ? (
        <Block title={t`Run it`}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <AText variant="label" color={palette.fg2}>
              {t`Now:`}
            </AText>
            <AText variant="label" weight="semibold" color={palette.fg}>
              {labels.status(tt.status).label}
            </AText>
          </View>
          <View style={{ gap: 8 }}>
            {steps.map((step) => (
              <Button key={step} variant={stepText[step].danger ? "outline" : step === steps[0] ? "primary" : "tonal"} danger={stepText[step].danger} label={stepText[step].label} testID={`state-${step}`} onPress={() => setConfirm(step)} />
            ))}
          </View>
          <AText variant="small" color={palette.muted}>
            {t`These steps also happen on their own at the times set in the tournament.`}
          </AText>
        </Block>
      ) : null}

      {organiser ? (
        <Block title={t`Referees`} aside={limitLocked(perks, "tournament_referees", MOST_REFEREES) ? <LevelBadge testID="referees-lock" /> : undefined}>
          <FieldCaption hint={t`They settle disputes, set results and can disqualify. Up to ${maxRefs}.`}>{t`Who referees`}</FieldCaption>
          <PeopleField serverId={tt.server} value={referees} onChange={setRefs} max={maxRefs} addLabel={t`Add a referee`} pickTitle={t`Referees`} testID="referees" />
          {referees.join(",") !== tt.referees.join(",") ? (
            <Button size="sm" label={t`Save referees`} status={busy === "refs" ? "submitting" : "ready"} testID="referees-save" onPress={() => void act("refs", async () => {
                await setReferees(client, tt.server, tt._id, referees);
                setRefs(undefined);
              })} />
          ) : null}
        </Block>
      ) : null}

      {canSeed ? (
        <Block title={t`Seeding`}>
          <AText variant="small" color={palette.fg2}>
            {t`Drag to set the order: seed 1 first. Top seeds meet late. Without an order, seeding is random.`}
          </AText>
          <ReorderList
            items={shownOrder}
            keyOf={(id) => id}
            rowHeight={ROW}
            gap={4}
            handleLabel={(i) => t`Move seed ${i + 1}`}
            onMove={(from, to) => setOrder(moved(shownOrder, from, to))}
            testID="seeding"
            renderItem={(id, i, handle) => (
              <View style={{ height: ROW, borderRadius: radius.md, backgroundColor: palette.field, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12 }}>
                <AText variant="label" weight="bold" color={palette.fg2} style={{ width: 28 }}>
                  {String(i + 1)}
                </AText>
                <AText autoDir variant="bodyTight" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
                  {byId.get(id)?.name ?? "…"}
                </AText>
                {handle}
              </View>
            )}
          />
          {order ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button variant="ghost" label={t`Reset`} onPress={() => setOrder(undefined)} />
              <Button grow label={t`Save seeding`} status={busy === "seeds" ? "submitting" : "ready"} testID="seeding-save" onPress={() => void act("seeds", async () => {
                await setSeeds(client, tt.server, tt._id, order);
                setOrder(undefined);
              })} />
            </View>
          ) : null}
        </Block>
      ) : null}

      {error ? <NoteBox tone="danger" testID="organise-error">{error}</NoteBox> : null}

      {tt.archived ? null : (
        <Block title={t`Log`}>
          {log ? (
            log.length ? (
              <RowGroup>
                {log.map((entry, i) => (
                  <ListRow
                    key={entry._id}
                    first={i === 0}
                    icon="clock-counter-clockwise"
                    title={`${nameOf(entry.actor, tt.server)} · ${entry.action}`}
                    description={[labels.when(entry.at), entry.reason ?? ""].filter(Boolean).join(" · ")}
                  />
                ))}
              </RowGroup>
            ) : (
              <Card>
                <AText variant="label" color={palette.fg2}>
                  {t`No decisions yet.`}
                </AText>
              </Card>
            )
          ) : (
            <View style={{ alignItems: "flex-start", gap: 8 }}>
              <AText variant="small" color={palette.fg2}>
                {t`Every decision of organisers and referees is kept here.`}
              </AText>
              <Button size="sm" variant="tonal" icon="list" label={t`Show the log`} testID="log-show" onPress={loadLog} />
              {logError ? <NoteBox tone="danger">{logError}</NoteBox> : null}
            </View>
          )}
        </Block>
      )}

      {confirm ? (
        <ConfirmDialog
          visible
          title={stepText[confirm].title}
          text={stepText[confirm].text}
          confirm={stepText[confirm].label}
          danger={stepText[confirm].danger}
          onConfirm={async () => {
            await changeState(client, tt.server, tt._id, confirm);
          }}
          onClose={() => setConfirm(undefined)}
        />
      ) : null}
    </View>
  );
}
