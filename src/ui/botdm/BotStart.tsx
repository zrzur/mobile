import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { router } from "expo-router";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { showToast } from "@/ui/kit/toast";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { layout, radius } from "@/theme/tokens";
import { Avatar } from "@/ui/Avatar";
import { AText, Button, MenuRow } from "@/ui/kit";
import { buzz, haptics } from "@/ui/kit/haptics";

import { botDmsOn, dmBot, runStart, startPlace, useBotStart, waitingPayload } from "./botLinks";

/** The bot of a DM, as the bar needs it, kept up to date */
export function useDmBot(channel: Channel | undefined) {
  return useFields(channel, (c) => {
    const bot = dmBot(c);
    return bot ? { id: bot.id, name: bot.displayName ?? bot.username, avatar: bot.avatarURL, blocked: bot.relationship === "Blocked" } : null;
  });
}

/** Show a failure that is not already shown in the timeline (web: an interaction's error type is) */
function reportFailure(error: unknown) {
  buzz("error");
  showToast(describeError(error), "error");
}

/**
 * Whether the message box gives way to "You stopped …" (web BotStopped):
 * a DM with a bot that the person stopped, with bots in DMs on
 */
export function useBotStopped(channel: Channel | undefined): boolean {
  const client = useClient();
  const bot = useDmBot(channel);
  return !!bot?.blocked && botDmsOn(client);
}

/**
 * Above the message box when a bot link waits for Start (web: BotStartBar):
 * "You opened a link to …" and Start, which sends the link's payload. The
 * answer comes at the end of the conversation: `onStart` goes there.
 */
export function BotStartBar({ channel, onStart }: { channel: Channel | undefined; onStart?: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const bot = useDmBot(channel);
  const id = channel?.id ?? "";
  const { waiting, busy } = useBotStart(id);
  if (!channel || !bot || startPlace(client, channel, waiting) !== "bar") return null;
  const start = () => {
    haptics.selection();
    onStart?.();
    runStart(client, id, bot.id, waitingPayload(id)).catch(reportFailure);
  };
  return (
    <Bar testID="bot-start-bar">
      <Avatar url={bot.avatar} name={bot.name} size={32} />
      <AText variant="small" color={palette.fg2} style={{ flex: 1, minWidth: 0 }}>
        {t`You opened a link to ${bot.name}.`}
      </AText>
      <Button testID="bot-start-button" size="sm" icon="play" label={t`Start`} status={busy ? "submitting" : "ready"} disabled={busy} onPress={start} />
    </Bar>
  );
}

/** Restart bot: unblock it, then press Start again (web: useRestartBot) */
function useRestartBot(channel: Channel | undefined) {
  const client = useClient();
  return () => {
    const bot = dmBot(channel);
    if (!channel || !bot) return;
    const id = channel.id;
    bot
      .unblockUser()
      .then(() => (botDmsOn(client) ? runStart(client, id, bot.id, waitingPayload(id)) : undefined))
      .catch(reportFailure);
  };
}

/**
 * In place of the message box after Stop bot (web: BotStopped): the bot
 * can't write, and Restart bot undoes it and presses Start again
 */
export function BotStopped({ channel }: { channel: Channel }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const bot = useDmBot(channel);
  const restart = useRestartBot(channel);
  if (!bot) return null;
  return (
    <Bar testID="bot-stopped">
      <AText variant="small" color={palette.fg2} style={{ flex: 1, minWidth: 0 }}>
        {t`You stopped ${bot.name}. It can't send you messages.`}
      </AText>
      <Button size="sm" variant="tonal" label={t`Restart bot`} onPress={restart} />
    </Bar>
  );
}

/**
 * The DM header menu rows of a conversation with a bot (web: BotMenuItems):
 * its profile, and Stop bot (a block) or Restart bot. Nothing for other
 * conversations. `onDone` closes the menu.
 */
export function BotMenuRows({ channel, onDone, first }: { channel: Channel | undefined; onDone: () => void; first?: boolean }) {
  const { t } = useLingui();
  const bot = useDmBot(channel);
  const restart = useRestartBot(channel);
  if (!channel || !bot) return null;
  return (
    <>
      <MenuRow
        first={first}
        icon="user-circle"
        label={t`View profile`}
        onPress={() => {
          onDone();
          router.push(`/profile/${bot.id}` as never);
        }}
      />
      {bot.blocked ? (
        <MenuRow
          icon="play"
          label={t`Restart bot`}
          testID="bot-restart"
          onPress={() => {
            onDone();
            restart();
          }}
        />
      ) : (
        <MenuRow
          icon="prohibit"
          danger
          label={t`Stop bot`}
          testID="bot-stop"
          onPress={() => {
            onDone();
            dmBot(channel)?.blockUser().catch(reportFailure);
          }}
        />
      )}
    </>
  );
}

function Bar({ children, testID }: { children: React.ReactNode; testID: string }) {
  const { palette } = useTheme();
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginHorizontal: layout.gutter,
        marginBottom: 8,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: palette.borderSubtle,
        backgroundColor: palette.field,
      }}
    >
      {children}
    </View>
  );
}
