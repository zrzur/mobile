import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { EmptyState, NoteBox, SheetHeader } from "@/ui/kit";
import { Button } from "@/ui/kit/Button";
import { haptics } from "@/ui/kit/haptics";
import { SheetModal } from "@/ui/kit/Sheet";
import { AText } from "@/ui/kit/Text";

import { messageTime } from "../time";
import { SILENT_FLAG } from "./silent";
import { forChannel, type ScheduledMessage } from "./model";
import { cancelScheduled, refreshScheduled, useScheduled } from "./store";
import { ScheduleSheet } from "./ScheduleSheet";

/**
 * A chat's scheduled messages (web modals/ScheduledMessages): soonest first,
 * each with its time, whether it is silent, why it failed if it did, and
 * Send now, Change the time and Cancel.
 */
export function ScheduledListSheet({ channel, onClose, onToast }: { channel: Channel; onClose: () => void; onToast: (text: string) => void }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const { list: all } = useScheduled();
  const list = forChannel(all, channel.id);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [moving, setMoving] = useState<ScheduledMessage | null>(null);

  useEffect(() => {
    refreshScheduled(client).catch((err) => setError(describeError(err)));
  }, [client]);

  const reason = (code?: string | null) => {
    switch (code) {
      case "MissingPermission":
      case "NotFound":
      case "UnknownChannel":
        return t`You can no longer send messages there.`;
      case "Blocked":
      case "BlockedByOther":
      case "DirectMessagesRestricted":
      case "DirectMessagesPaused":
        return t`This person can't receive your messages right now.`;
      case "InSlowmode":
        return t`Slow mode was on at that moment.`;
      default:
        return t`It could not be sent.`;
    }
  };

  const act = async (id: string, run: () => Promise<unknown>) => {
    setBusy(id);
    setError(undefined);
    try {
      await run();
      haptics.success();
    } catch (err) {
      haptics.error();
      setError(describeError(err));
    } finally {
      setBusy(undefined);
    }
  };
  const sendNow = (m: ScheduledMessage) =>
    act(m._id, async () => {
      await channel.sendMessage({ content: m.content, replies: m.replies, ...(m.silent ? { flags: SILENT_FLAG } : {}) });
      await cancelScheduled(client, m._id);
    });

  return (
    <>
      <SheetModal visible onClose={onClose} testID="scheduled-list" panelStyle={{ padding: 16, paddingTop: 24, gap: 16 }}>
        <SheetHeader icon="clock" title={t`Scheduled messages`} />
        {error ? <NoteBox>{error}</NoteBox> : null}
        {!list.length ? (
          <EmptyState icon="clock" title={t`Nothing is scheduled here.`} />
        ) : (
          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 8 }}>
            {list.map((m) => (
              <View key={m._id} testID={`scheduled-${m._id}`} style={{ padding: 12, gap: 10, borderRadius: radius.lg, backgroundColor: palette.field }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Icon name={m.state === "Failed" ? "warning" : "clock"} size="sm" color={m.state === "Failed" ? palette.danger : palette.muted} />
                  <AText variant="small" weight="semibold" color={m.state === "Failed" ? palette.danger : palette.fg2} style={{ flexShrink: 1 }}>
                    {m.state === "Failed" ? reason(m.error) : messageTime(i18n, new Date(m.send_at))}
                  </AText>
                  {m.silent ? <Icon name="bell-slash" size="sm" color={palette.muted} /> : null}
                </View>
                <AText autoDir variant="body" color={palette.fg} numberOfLines={4}>
                  {client.markdownToText(m.content)}
                </AText>
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                  <Button size="sm" label={t`Send now`} onPress={() => void sendNow(m)} status={busy === m._id ? "submitting" : "ready"} disabled={!!busy && busy !== m._id} />
                  <Button size="sm" variant="tonal" label={t`Change the time`} onPress={() => setMoving(m)} disabled={!!busy} />
                  <Button size="sm" variant="tonal" label={t`Cancel`} onPress={() => void act(m._id, () => cancelScheduled(client, m._id))} disabled={!!busy} />
                </View>
              </View>
            ))}
          </ScrollView>
        )}
        <Button label={t`Close`} variant="tonal" fill onPress={onClose} />
      </SheetModal>
      {moving ? <ScheduleSheet channel={channel} content={moving.content} silent={moving.silent} editing={moving} onScheduled={onToast} onClose={() => setMoving(null)} /> : null}
    </>
  );
}
