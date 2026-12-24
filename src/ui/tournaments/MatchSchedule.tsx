import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { DateTimeField } from "@/ui/events/DateTimeField";
import { Button } from "@/ui/kit/Button";
import { Card } from "@/ui/kit/Layout";
import { NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { scheduleMatch } from "./api";
import { useTournamentLabels } from "./labels";
import { roundWindow, schedulable } from "./logic";
import { Block, Fact } from "./parts";
import type { Match, Tournament } from "./types";

/** The first full hour from now, inside the round when it has days */
function firstChoice(window?: { from: Date; until: Date }): Date {
  const hour = 60 * 60_000;
  const next = new Date(Math.ceil((Date.now() + 1) / hour) * hour);
  return window && next < window.from ? window.from : next;
}

/**
 * League and group play (proposal 0006, "What Discord communities ask
 * for"): a captain proposes a time inside the round's days, the other
 * captain accepts it (the same time), a referee sets it at once. Both sides
 * are reminded 10 minutes before, and the no-show wait starts then.
 */
export function MatchSchedule({ tournament: tt, match: m, side, referee, names }: { tournament: Tournament; match: Match; side?: "a" | "b"; referee: boolean; names: [string, string] }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const labels = useTournamentLabels();
  const window = roundWindow(tt, m);
  const [at, setAt] = useState(() => firstChoice(window));
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  if (!schedulable(m)) return null;
  const open = tt.status === "Running" && m.status !== "Done" && !m.result && !!m.a && !!m.b;
  if (!m.scheduled_at && !m.proposal && !(open && (side || referee))) return null;
  const sideName = (s: "a" | "b") => (s === "a" ? names[0] : names[1]);
  const theirs = !!m.proposal && !!side && m.proposal.slot !== side;

  const send = async (key: string, when: Date) => {
    setBusy(key);
    setError(undefined);
    try {
      await scheduleMatch(client, tt.server, tt._id, m._id, when);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <Block title={t`Match time`} testID="match-schedule">
      <Card gap={4}>
        {m.scheduled_at ? <Fact icon="calendar" label={t`Agreed time`} value={labels.when(m.scheduled_at)} testID="schedule-agreed" /> : null}
        {m.proposal ? <Fact icon="clock" label={t`${sideName(m.proposal.slot)} proposes`} value={labels.when(m.proposal.at)} testID="schedule-proposal" /> : null}
        {window ? <Fact icon="calendar" label={t`This round`} value={`${labels.when(window.from.toISOString())} – ${labels.when(window.until.toISOString())}`} /> : null}
        {!m.scheduled_at && !m.proposal ? (
          <AText variant="label" color={palette.fg2}>
            {t`No time agreed yet.`}
          </AText>
        ) : null}
      </Card>
      {open && theirs && m.proposal ? (
        <Button icon="check" label={t`Accept this time`} status={busy === "accept" ? "submitting" : "ready"} testID="schedule-accept" onPress={() => void send("accept", new Date(m.proposal!.at))} />
      ) : null}
      {open && (side || referee) ? (
        <View style={{ gap: 8 }}>
          <DateTimeField label={referee && !side ? t`Set a time` : t`Propose a time`} value={at} min={window?.from ?? new Date()} onChange={setAt} testID="schedule-at" />
          <Button
            variant={theirs ? "tonal" : "primary"}
            label={referee && !side ? t`Set the time` : t`Propose this time`}
            status={busy === "propose" ? "submitting" : "ready"}
            testID="schedule-send"
            onPress={() => void send("propose", at)}
          />
          <AText variant="small" color={palette.fg2}>
            {referee && !side ? t`As referee, the time you set counts at once.` : t`The other captain accepts the same time. Both sides are reminded 10 minutes before.`}
          </AText>
        </View>
      ) : null}
      {error ? <NoteBox tone="danger" inline>{error}</NoteBox> : null}
    </Block>
  );
}
