import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { Card } from "@/ui/kit/Layout";
import { Pill } from "@/ui/kit/Pill";
import { NoteBox } from "@/ui/kit/States";
import { AText } from "@/ui/kit/Text";

import { vetoStep } from "./api";
import { vetoMaps, vetoRemaining, vetoTurn } from "./logic";
import { Block } from "./parts";
import type { Match, Tournament, VetoAction } from "./types";

/**
 * The map veto before a match (proposal 0006, "What Discord communities ask
 * for"): the captains ban in turn, side A first, then pick one map per game;
 * the last map left is the decider. Everyone sees the steps as they come
 * (the gateway updates the match); the captain whose turn it is chooses.
 */
export function MatchVeto({ tournament: tt, match: m, side, names }: { tournament: Tournament; match: Match; side?: "a" | "b"; names: [string, string] }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [chosen, setChosen] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!tt.veto) return null;
  const steps = m.veto ?? [];
  const open = (m.status === "Ready" || m.status === "Running") && !m.reports.a && !m.reports.b && tt.status === "Running";
  const turn = open ? vetoTurn(tt.veto, m) : undefined;
  if (!steps.length && !turn) return null;
  const left = vetoRemaining(tt.veto, m);
  const sideName = (s?: "a" | "b" | null) => (s === "a" ? names[0] : s === "b" ? names[1] : "");
  const actionLabel = (a: VetoAction) => (a === "Ban" ? t({ message: "Ban", context: "map veto" }) : a === "Pick" ? t({ message: "Pick", context: "map veto" }) : t({ message: "Decider", context: "map veto" }));
  const mine = !!turn && turn.slot === side;
  const series = vetoMaps(m);

  const send = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(undefined);
    try {
      await vetoStep(client, tt.server, tt._id, m._id, chosen);
      setChosen(undefined);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Block title={t`Map veto`} testID="match-veto">
      {steps.length ? (
        <Card gap={8}>
          {steps.map((s, i) => (
            <View key={`${i}-${s.map}`} testID={`veto-step-${i}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 }}>
              <Pill label={actionLabel(s.action)} tone={s.action === "Ban" ? "danger" : s.action === "Pick" ? "accent" : "neutral"} dot={false} />
              <AText autoDir variant="label" weight="semibold" color={s.action === "Ban" ? palette.fg2 : palette.fg} style={{ flex: 1, textDecorationLine: s.action === "Ban" ? "line-through" : "none" }}>
                {s.map}
              </AText>
              {s.slot ? (
                <AText autoDir variant="small" color={palette.fg2} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {sideName(s.slot)}
                </AText>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}
      {turn ? (
        mine ? (
          <View style={{ gap: 8 }}>
            <AText variant="label" weight="semibold" color={palette.fg} testID="veto-your-turn">
              {turn.action === "Ban" ? t`Your turn: ban a map.` : t`Your turn: pick a map.`}
            </AText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {left.map((map) => (
                <Chip key={map} label={map} radio selected={chosen === map} testID={`veto-map-${map}`} onPress={() => setChosen(map)} />
              ))}
            </View>
            <Button
              label={chosen ? (turn.action === "Ban" ? t`Ban ${chosen}` : t`Pick ${chosen}`) : turn.action === "Ban" ? t`Choose a map to ban` : t`Choose a map to pick`}
              danger={turn.action === "Ban"}
              disabled={!chosen}
              status={busy ? "submitting" : "ready"}
              testID="veto-send"
              onPress={() => void send()}
            />
          </View>
        ) : (
          <AText variant="label" color={palette.fg2} testID="veto-waiting">
            {turn.action === "Ban" ? t`${sideName(turn.slot)} bans a map.` : t`${sideName(turn.slot)} picks a map.`}
          </AText>
        )
      ) : series.length ? (
        <AText autoDir variant="label" weight="semibold" color={palette.fg} testID="veto-series">
          {t`Maps in play order: ${series.join(", ")}`}
        </AText>
      ) : null}
      {error ? <NoteBox tone="danger" inline>{error}</NoteBox> : null}
    </Block>
  );
}
