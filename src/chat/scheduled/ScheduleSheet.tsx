import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { DateTimeField } from "@/ui/events/DateTimeField";
import { Icon } from "@/ui/Icon";
import { NoteBox, RowGroup, SheetHeader } from "@/ui/kit";
import { Button } from "@/ui/kit/Button";
import { haptics } from "@/ui/kit/haptics";
import { PressableRow } from "@/ui/kit/Press";
import { SheetModal } from "@/ui/kit/Sheet";
import { AText } from "@/ui/kit/Text";

import { presetTimes, type ReminderPreset, suggestedCustomTime } from "../keep";
import { clock, dateLocale, messageTime } from "../time";
import { scheduleProblem, type ScheduledMessage } from "./model";
import { editScheduled, scheduleMessage, useScheduled } from "./store";

/**
 * "Schedule message" (web modals/ScheduleMessage on a phone): the text of
 * the message box goes out later. Three ready-made times (in an hour,
 * tonight, tomorrow morning) send it to the schedule at once; "Pick a time"
 * opens the phone's date and time pickers. With `editing` it changes the
 * time of a message already scheduled.
 */
export function ScheduleSheet({
  channel,
  content,
  replies,
  silent,
  editing,
  onScheduled,
  onClose,
}: {
  channel: Channel;
  content: string;
  replies?: { id: string; mention: boolean }[];
  silent: boolean;
  editing?: ScheduledMessage;
  onScheduled: (text: string) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const { maxDays } = useScheduled();
  const [now] = useState(() => new Date());
  const [presets] = useState(() => presetTimes(now).filter((p) => p.preset !== "20m"));
  const [custom, setCustom] = useState(!!editing);
  const [at, setAt] = useState(() => (editing ? new Date(editing.send_at) : suggestedCustomTime(now)));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const names: Record<ReminderPreset, string> = {
    "20m": t`In 20 minutes`,
    "1h": t`In 1 hour`,
    tonight: t`Tonight`,
    morning: t`Tomorrow morning`,
  };
  const shown = (time: Date) =>
    time.toDateString() === now.toDateString()
      ? clock(time, i18n.locale)
      : `${new Intl.DateTimeFormat(dateLocale(i18n.locale), { weekday: "short" }).format(time)} ${clock(time, i18n.locale)}`;

  const set = async (time: Date) => {
    if (busy) return;
    const wrong = scheduleProblem(time, new Date(), maxDays);
    if (wrong) {
      haptics.error();
      setProblem(wrong === "past" ? t`Pick a time at least a minute ahead.` : t`Pick a time within the next ${maxDays} days.`);
      return;
    }
    setProblem(undefined);
    setBusy(true);
    try {
      if (editing) await editScheduled(client, editing._id, { send_at: time.getTime() });
      else await scheduleMessage(client, { channel: channel.id, content, send_at: time.getTime(), silent, ...(replies?.length ? { replies } : {}) });
      haptics.success();
      onScheduled(t`Message scheduled for ${messageTime(i18n, time)}.`);
      onClose();
    } catch (err) {
      haptics.error();
      setProblem(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const words = client.markdownToText(editing?.content ?? content).slice(0, 140);
  const choice = (key: string, title: string, end: ReactNode, onPress: () => void, first: boolean, extra?: object) => (
    <PressableRow
      key={key}
      testID={`schedule-${key}`}
      accessibilityRole="button"
      disabled={busy}
      highlight={palette.navSelected}
      onPress={onPress}
      {...extra}
      style={{
        minHeight: 52,
        paddingVertical: 8,
        paddingHorizontal: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.divider,
        opacity: busy ? 0.6 : 1,
      }}
    >
      <AText variant="bodyLarge" weight="medium" color={palette.fg} style={{ flex: 1 }}>
        {title}
      </AText>
      {end}
    </PressableRow>
  );

  return (
    <SheetModal visible onClose={onClose} testID="schedule-dialog" dismissible={!busy} panelStyle={{ padding: 16, paddingTop: 24, gap: 16 }}>
      <SheetHeader icon="clock" title={editing ? t`Change the time` : t`Schedule message`} />
      {words ? (
        <View style={{ borderStartWidth: 2, borderStartColor: palette.borderStrong, paddingStart: 12, gap: 4 }}>
          <AText autoDir variant="label" color={palette.fg2} numberOfLines={2}>
            {words}
          </AText>
          {silent && !editing ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Icon name="bell-slash" size="sm" color={palette.muted} />
              <AText variant="small" color={palette.muted}>{t`Sent silently`}</AText>
            </View>
          ) : null}
        </View>
      ) : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={t`When`}>
        <RowGroup>
          {!editing
            ? presets.map((p, i) =>
                choice(
                  p.preset,
                  p.preset === "morning" && p.sameDay ? t`This morning` : names[p.preset],
                  <AText variant="small" color={palette.muted}>
                    {shown(p.at)}
                  </AText>,
                  () => void set(p.at),
                  i === 0,
                ),
              )
            : null}
          {choice(
            "custom",
            t`Pick a time`,
            <Icon name={custom ? "caret-up" : "caret-down"} size="md" color={palette.muted} />,
            () => {
              haptics.selection();
              setCustom((v) => !v);
            },
            !!editing,
            { accessibilityState: { expanded: custom } },
          )}
        </RowGroup>
      </View>
      {custom ? (
        <DateTimeField
          label={t`Send at`}
          value={at}
          min={now}
          testID="schedule-custom"
          onChange={(value) => {
            setAt(value);
            setProblem(undefined);
          }}
        />
      ) : null}
      {problem ? <NoteBox>{problem}</NoteBox> : null}
      <View style={{ gap: 8 }}>
        {custom ? (
          <Button testID="schedule-set" label={editing ? t`Save` : t`Schedule`} onPress={() => void set(at)} status={busy ? "submitting" : "ready"} fill />
        ) : null}
        <Button label={t`Cancel`} onPress={onClose} variant="tonal" fill disabled={busy} />
      </View>
    </SheetModal>
  );
}
