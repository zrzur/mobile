import { useLingui } from "@lingui/react/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { memo, useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { Avatar } from "@/ui/Avatar";
import { AText, ContextMenu, copyToClipboard, GroupRow, haptics, Icon, type IconName, MENU_DELAY, PressableRow, PressScale, RowGroup, Sheet, useReduceMotion } from "@/ui/kit";

import { MessageContent } from "../MessageContent";
import { showToast } from "../overlays";
import type { OutboxEntry } from "./rules";
import { cancelSend, retrySend, useOutboxProgress } from "./store";
import { hit, radius } from "@/theme/tokens";

const REFUSED = new Set(["BlockedLink", "AutoModBlocked"]);

/** A small button under a message that did not go out (web Button xs: tonal, or text in the danger colour) */
function ActionButton({ icon, label, onPress, tonal, testID }: { icon: IconName; label: string; onPress: () => void; tonal?: boolean; testID?: string }) {
  const { palette } = useTheme();
  const ink = tonal ? palette.fg : palette.danger;
  return (
    <PressScale testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={{ top: 6, bottom: 6 }} style={{ minWidth: hit.min }}>
      {({ pressed }) => (
        <View
          style={{
            minHeight: hit.controlSm,
            paddingHorizontal: 12,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: tonal ? palette.tonalBorder : "transparent",
            backgroundColor: tonal ? (pressed ? palette.borderStrong : palette.tonal) : pressed ? palette.navHover : "transparent",
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Icon name={icon} size="md" color={ink} />
          <AText variant="small" weight="semibold" color={ink} numberOfLines={1}>
            {label}
          </AText>
        </View>
      )}
    </PressScale>
  );
}

/**
 * The file's name and how far it is, over a bar that moves with it (web
 * DraftMessage Upload: 13/18 secondary, tabular percent in the reader's
 * digits, a 6 px track that fills from the reading start in 250 ms).
 */
function UploadProgress({ name, progress }: { name: string; progress: number }) {
  const { i18n } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  const fill = useSharedValue(progress);
  useEffect(() => {
    fill.set(reduce ? progress : withTiming(progress, { duration: 250, easing: Easing.linear }));
  }, [fill, progress, reduce]);
  const bar = useAnimatedStyle(() => ({ width: `${Math.round(fill.get() * 100)}%` }));
  const percent = new Intl.NumberFormat(i18n.locale, { style: "percent" }).format(progress);
  return (
    <View style={{ gap: 6, maxWidth: 360, marginVertical: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
        <AText autoDir variant="small" color={palette.fg2} numberOfLines={1} style={{ flexShrink: 1 }}>
          {name}
        </AText>
        <AText variant="small" color={palette.fg2} style={{ flexShrink: 0, fontVariant: ["tabular-nums"] }}>
          {percent}
        </AText>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={name}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
        style={{ height: 6, borderRadius: radius.full, overflow: "hidden", backgroundColor: palette.borderSubtle }}
      >
        <Animated.View style={[{ height: 6, borderRadius: radius.full, backgroundColor: palette.accent }, bar]} />
      </View>
    </View>
  );
}

/** The line in place of the time (web: DraftMessage timestamp) */
function useStatusText(entry: OutboxEntry) {
  const { t } = useLingui();
  if (entry.status === "sending" || entry.status === "sent") return t`Sending...`;
  if (entry.status === "failed") return t`Failed to send`;
  // written without a connection: it goes out by itself
  return t`Waiting to send`;
}

/**
 * A message on its way, under the loaded messages (web: DraftMessage): your
 * avatar and name, "Sending…", "Waiting to send" or "Failed to send" where
 * the time goes, the text, the files with their upload progress and, when
 * the server refused it, why. Retry sending (or Copy text) and Delete
 * message sit under it; holding it opens the same choices.
 */
export const OutboxRow = memo(function OutboxRow({ entry, channel, tail }: { entry: OutboxEntry; channel: Channel; tail?: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const me = useFields(client.user ?? undefined, (u) => ({ name: u.displayName ?? u.username, avatar: u.avatarURL }));
  const member = useFields(channel.server?.member ?? undefined, (m) => ({ nick: m.nickname, avatar: m.avatarURL }));
  const progress = useOutboxProgress(entry.key);
  const [menu, setMenu] = useState(false);
  const status = useStatusText(entry);
  const failed = entry.status === "failed";
  const waiting = entry.status === "unsent";
  const actionable = failed || waiting;
  const showHead = !tail || !!entry.replies?.length;
  const name = member?.nick ?? me?.name ?? "";
  // the server refused the words: sending again would fail the same way
  const refused = failed && !!entry.error && REFUSED.has(entry.error);
  const retry = () => {
    haptics.light();
    retrySend(client, channel, entry.key);
  };
  const copy = () => void copyToClipboard(entry.content).then(() => showToast(t`Copied`));
  const remove = () => cancelSend(channel.id, entry.key);

  return (
    <>
      <ContextMenu enabled={actionable} onOpen={() => setMenu(true)}>
        <PressableRow
          testID={`outbox-row-${entry.key}`}
          accessibilityRole={actionable ? "button" : undefined}
          accessibilityHint={actionable ? t`Hold for options` : undefined}
          highlight={palette.navHover}
          onLongPress={actionable ? () => setMenu(true) : undefined}
          delayLongPress={MENU_DELAY}
          style={{ flexDirection: "row", paddingVertical: showHead ? 2 : 1, marginTop: showHead ? 16 : 0, opacity: failed ? 1 : 0.6 }}
        >
          <View style={{ width: 48, alignItems: "flex-start" }}>{showHead ? <Avatar url={member?.avatar ?? me?.avatar} name={name} size={36} /> : null}</View>
          <View style={{ flex: 1, paddingEnd: 4 }}>
            {showHead ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 20 }}>
                <AText autoDir variant="label" weight="medium" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {name}
                </AText>
                <AText testID="outbox-status" variant="caption" color={failed ? palette.danger : palette.muted} accessibilityLiveRegion="polite">
                  {status}
                </AText>
              </View>
            ) : (
              <AText variant="caption" color={failed ? palette.danger : palette.muted}>
                {status}
              </AText>
            )}
            {entry.content ? <MessageContent content={entry.content} serverId={channel.serverId || undefined} /> : null}
            {entry.files?.map((f, i) => (
              <View key={`${f.uri}-${i}`} style={{ marginTop: 4, gap: 4 }}>
                {f.type.startsWith("image/") ? (
                  <View style={{ width: 160, height: 120, borderRadius: radius.row, overflow: "hidden", backgroundColor: palette.field }}>
                    <Image source={{ uri: f.uri }} style={{ width: 160, height: 120 }} contentFit="cover" blurRadius={f.spoiler ? 28 : 0} accessibilityIgnoresInvertColors />
                  </View>
                ) : (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Icon name="file" size="md" color={palette.iconNeutral} />
                    <AText autoDir variant="small" color={palette.fg2} numberOfLines={1} style={{ flexShrink: 1 }}>
                      {f.name}
                    </AText>
                  </View>
                )}
              </View>
            ))}
            {progress !== undefined ? <UploadProgress name={entry.files?.map((f) => f.name).join(", ") ?? ""} progress={progress} /> : null}
            {failed && entry.error ? (
              <AText testID="outbox-error" variant="small" color={palette.danger}>
                {describeError({ type: entry.error })}
              </AText>
            ) : null}
            {actionable ? (
              // web DraftMessage Actions: Retry (Copy text when the server refused the words) and Delete under it
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                {refused ? (
                  entry.content ? <ActionButton icon="copy" label={t`Copy text`} testID="outbox-copy-inline" onPress={copy} tonal /> : null
                ) : (
                  <ActionButton icon="arrow-clockwise" label={t`Retry sending`} testID="outbox-retry-inline" onPress={retry} tonal />
                )}
                <ActionButton icon="trash" label={t`Delete message`} testID="outbox-delete-inline" onPress={remove} />
              </View>
            ) : null}
          </View>
        </PressableRow>
      </ContextMenu>
      <Sheet visible={menu} onClose={() => setMenu(false)} testID="outbox-menu">
        <RowGroup>
          <GroupRow
            first
            icon="arrow-clockwise"
            label={t`Retry sending`}
            testID="outbox-retry"
            onPress={() => {
              setMenu(false);
              retry();
            }}
          />
          {entry.content ? (
            <GroupRow
              icon="copy"
              label={t`Copy text`}
              testID="outbox-copy"
              onPress={() => {
                setMenu(false);
                copy();
              }}
            />
          ) : null}
        </RowGroup>
        <RowGroup>
          <GroupRow
            first
            danger
            icon="trash"
            label={t`Delete message`}
            testID="outbox-delete"
            onPress={() => {
              setMenu(false);
              remove();
            }}
          />
        </RowGroup>
      </Sheet>
    </>
  );
});
