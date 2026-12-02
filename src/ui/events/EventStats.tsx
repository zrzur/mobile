import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { RowGroup } from "@/ui/app/parts";
import { AText } from "@/ui/auth/parts";
import { Button } from "@/ui/kit/Button";

import { dayBarWidth, dayLabel, statsView } from "./eventOrganiser";
import { fetchEventStats } from "./eventsStore";
import { InfoRow, Panel } from "./parts";
import type { EventStats as Stats, ServerEvent } from "./types";

/**
 * Organisers: the numbers of an event (web: EventStats). How many answered
 * and how, how full it is, on which days people signed up, and how many
 * were in the voice channel when it started. Numbers only: no names.
 */
export function EventStats({ event, serverId }: { event: ServerEvent; serverId: string }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [state, setState] = useState<{ key: string; stats?: Stats; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  // asked again when an answer changes the counts
  const counts = event.counts;
  const key = [event._id, counts?.going, counts?.maybe, counts?.not_going, counts?.waiting, event.status, attempt].join("|");

  useEffect(() => {
    let live = true;
    fetchEventStats(client, serverId, event._id).then(
      (stats) => live && setState({ key, stats }),
      (err) => live && setState({ key, error: describeError(err) }),
    );
    return () => {
      live = false;
    };
  }, [client, serverId, event._id, key]);

  // the numbers from before stay while new ones load
  if (state?.stats) {
    const now = state.stats;
    const { answered, fill, days, most } = statsView(now);
    const number = (value: number | string, testID?: string) => (
      <AText testID={testID} variant="bodyLarge" weight="semibold" color={palette.fg} style={{ fontVariant: ["tabular-nums"] }}>
        {String(value)}
      </AText>
    );
    return (
      <View testID="event-stats" style={{ gap: 12 }}>
        <RowGroup>
          <InfoRow first icon="chat-circle" title={t`Answers`} end={number(answered, "event-stats-answered")} />
          <InfoRow icon="check" title={t({ message: "Going", context: "event answer" })} end={number(now.counts.going)} />
          {fill !== undefined ? <InfoRow icon="users-three" title={t`Seats taken`} end={number(`${fill}%`, "event-stats-fill")} /> : null}
          {now.counts.waiting ? <InfoRow icon="hourglass" title={t`Waiting`} end={number(now.counts.waiting)} /> : null}
          {now.present_at_start != null ? <InfoRow icon="speaker-high" title={t`In voice at the start`} text={t`Only the number is kept, never who it was.`} end={number(now.present_at_start)} /> : null}
        </RowGroup>
        {days.length ? (
          <Panel>
            <AText variant="small" weight="semibold" color={palette.fg2} accessibilityRole="header">
              {t`Answers by day`}
            </AText>
            <View testID="event-stats-days" accessibilityRole="list" style={{ gap: 6 }}>
              {days.map((day) => (
                <View key={day.day} accessibilityLabel={`${dayLabel(day.day, i18n.locale)}: ${t`${day.total} answers, ${day.going} going`}`} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <AText variant="small" color={palette.fg2} style={{ width: 56 }}>
                    {dayLabel(day.day, i18n.locale)}
                  </AText>
                  <View style={{ flex: 1, height: 8, borderRadius: radius.full, backgroundColor: palette.frame, overflow: "hidden" }}>
                    <View style={{ height: "100%", width: `${dayBarWidth(day.total, most)}%`, borderRadius: radius.full, backgroundColor: palette.accent }} />
                  </View>
                  <AText variant="small" weight="semibold" color={palette.fg} style={{ width: 28, textAlign: "right" }}>
                    {String(day.total)}
                  </AText>
                </View>
              ))}
            </View>
          </Panel>
        ) : null}
      </View>
    );
  }
  if (state?.error && state.key === key) {
    return (
      <Panel testID="event-stats">
        <AText variant="small" color={palette.fg2} accessibilityRole="alert">
          {state.error}
        </AText>
        <View style={{ flexDirection: "row" }}>
          <Button size="sm" variant="tonal" label={t`Try again`} onPress={() => setAttempt((n) => n + 1)} />
        </View>
      </Panel>
    );
  }
  return (
    <Panel testID="event-stats">
      <AText variant="small" color={palette.fg2} aria-busy>
        {t`Loading the numbers…`}
      </AText>
    </Panel>
  );
}
