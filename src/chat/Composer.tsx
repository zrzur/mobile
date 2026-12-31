import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { Channel, Message } from "@zrzur/sdk/solid";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, TextInput, type TextInputInstance, useWindowDimensions, View } from "react-native";
import Animated, { FadeOut, KeyboardState, Keyframe, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { inputDirStyle } from "@/ui/kit/bidi";
import { describeError } from "@/auth/errorText";
import { useClient, useLiveStatus } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { explainPermission, permissionOutcome } from "@/lib/permissions";
import { useSolid } from "@/sdk/bridge";
import { fontFamily, lineHeightFor } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { Avatar } from "@/ui/Avatar";
import { EmojiPicker, entryText, type EmojiEntry } from "@/ui/emoji/EmojiPicker";
import { useNow } from "@/ui/events/useNow";
import { AText, Button, haptics, Icon, IconButton, type IconName, MOTION_MS, NoteBox, Turn, useAppear, useReduceMotion } from "@/ui/kit";
import { useHardwareBack } from "@/ui/kit/hardwareBack";
import { useChatKeyboard } from "@/ui/kit/keyboard";
import { composerSpace, keyboardCoversPanel } from "@/ui/kit/keyboardMath";
import { startThread } from "@/ui/threads/startThread";
import { startAccess } from "@/ui/threads/threadAccess";

import { applyCompletion, findTrigger, slashTrigger } from "./autocomplete";
import { registerComposer } from "./composerBus";
import { type MentionNames, toDisplay, toWire } from "./mentionDisplay";
import { getDraft, loadDrafts, setDraft } from "./drafts";
import { CommandForm, CommandPicker, CommandSheet, slashQuery, useChannelCommands, type ApplicationCommand } from "./interactions";
import { CommandBar } from "./interactions/CommandBar";
import { barState, commandStart, frequentCommands, namesCommand, needsForm } from "./interactions/inlineCommand";
import { appAvatar } from "./interactions/CommandPicker";
import { type CommandPrefill, prefillCommand } from "./interactions/commandText";
import { recordCommandUse, useCommandUses } from "./interactions/commandUses";
import { commandsKey, filterCommands, startedCommand, usableCommands } from "./interactions/logic";
import { applyBuiltin, builtinCommand, builtinMatches } from "./format/builtinCommands";
import { onCommandRequest } from "./format/commandRequest";
import { runCommand } from "./interactions/store";
import { type CommandApplication, commandName, localized } from "./interactions/types";
import { DEFAULT_ATTACHMENTS, DEFAULT_MESSAGE_LENGTH, humanFileSize, lengthState, splitBySize } from "./limits";
import { writeLongMessageFile } from "./longMessage/file";
import { canBecomeFile, type LongMessageRules, messageLength, pastedLongText } from "./longMessage/longMessage";
import type { OutboxFile } from "./outbox/rules";
import { sendMessage as queueMessage } from "./outbox/store";
import { canSchedule, forChannel } from "./scheduled/model";
import { ScheduledListSheet } from "./scheduled/ScheduledListSheet";
import { ScheduleSheet } from "./scheduled/ScheduleSheet";
import { takeSilentPrefix } from "./scheduled/silent";
import { loadScheduledOnce, useScheduled } from "./scheduled/store";
import { digitalTime, splitDuration, useSlowmode } from "./slowmode";
import { type Suggestion, Suggestions, suggestionsFor } from "./Suggestions";
import type { ChatPin } from "./keyboardPin";
import type { PickedFile } from "./upload";
import { radius } from "@/theme/tokens";
import { isRTL } from "@/ui/kit/direction";

import { FlockDots } from "./FlockDots";

/** web zRiseIn: the typing line rises 4 px into place, 160 ms */
const riseIn = new Keyframe({
  0: { transform: [{ translateY: 4 }], opacity: 0 },
  100: { transform: [{ translateY: 0 }], opacity: 1 },
}).duration(160);

/**
 * The send button (web Composition + ui/motion/micro.ts): 40 px, filled
 * with the accent only when there is something to send; it presses to 0.9
 * (100 ms) and on send the plane flies off up and forward, then comes back
 * from the other side (250 ms; mirrored in Arabic). Reduce motion: still.
 */
function SendButton({ editing, saving, sendOn, disabled, onSend }: { editing: boolean; saving: boolean; sendOn: boolean; disabled: boolean; onSend: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fade = useSharedValue(1);
  const press = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const flight = useAnimatedStyle(() => ({ opacity: fade.get(), transform: [{ translateX: x.get() }, { translateY: y.get() }] }));
  const fly = () => {
    if (reduce || editing) return;
    const ahead = isRTL() ? -5 : 5;
    x.set(withSequence(withTiming(ahead, { duration: 100 }), withTiming(-ahead, { duration: 0 }), withTiming(0, { duration: 150 })));
    y.set(withSequence(withTiming(-5, { duration: 100 }), withTiming(5, { duration: 0 }), withTiming(0, { duration: 150 })));
    fade.set(withSequence(withTiming(0, { duration: 100 }), withTiming(1, { duration: 150 })));
  };
  return (
    <Pressable
      testID="composer-send"
      accessibilityRole="button"
      accessibilityLabel={editing ? t`Save` : t`Send message`}
      accessibilityState={{ disabled: !sendOn, busy: saving }}
      disabled={disabled}
      onPressIn={() => {
        if (!reduce) scale.set(withTiming(0.9, { duration: 100 }));
      }}
      onPressOut={() => scale.set(withTiming(1, { duration: 100 }))}
      onPress={() => {
        if (sendOn) fly();
        onSend();
      }}
      style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
    >
      {({ pressed }) => (
        // web: the 40 px button fills with the accent only when there is something to send
        <Animated.View
          style={[
            {
              width: 40,
              height: 40,
              borderRadius: radius.md,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: sendOn || saving ? (pressed ? palette.accentPressed : palette.accent) : "transparent",
              opacity: sendOn || saving ? 1 : 0.4,
            },
            press,
          ]}
        >
          {saving ? (
            <ActivityIndicator size="small" color={palette.onAccent} />
          ) : (
            <Animated.View style={flight}>
              <Icon name={editing ? "check" : "paper-plane-tilt"} size="xl" color={sendOn ? palette.onAccent : palette.iconMuted} />
            </Animated.View>
          )}
        </Animated.View>
      )}
    </Pressable>
  );
}

export type ComposerMode = { kind: "reply"; message: Message; mention: boolean } | { kind: "edit"; message: Message } | null;

/**
 * An extra choice in the "+" panel (GIFs, polls, voice messages).
 * `onPress` gets the composer's tools.
 */
export type ComposerAction = {
  id: string;
  icon: IconName;
  label: string;
  onPress: (tools: ComposerTools) => void;
};

/** What an extra piece may do with the message box */
export type ComposerTools = {
  channel: Channel;
  /** Put text where the cursor is */
  insertText: (text: string) => void;
  /** Send a message right away (e.g. a picked GIF) */
  sendNow: (content: string) => Promise<void>;
  /** Send a sticker (yours, or one of the channel's server) as its own message, with the reply (Zrzur 26.5) */
  sendSticker: (stickerId: string) => Promise<void>;
  /** Send a file with the text in the box and the reply (e.g. a voice note), as the web does */
  sendFile: (file: PickedFile) => void;
  /** Close the "+" panel */
  closePanel: () => void;
  /**
   * A sheet opens over the box (GIFs, a poll): the space under the box keeps
   * its height (the keyboard's or the panel's) while the sheet is up, so the
   * box does not drop behind it; `releaseSpace` when it closes (the keyboard
   * comes back if it was up).
   */
  holdSpace: () => void;
  releaseSpace: (refocus?: boolean) => void;
};

type DraftFile = OutboxFile & { id: string };

// ----- the "+" panel and the keyboard share one space under the box -----

const panelListeners = new Set<() => void>();
/** Close the "+" panel (the chat list calls this when it is dragged, as it lowers the keyboard) */
export function dismissComposerPanel() {
  for (const l of panelListeners) l();
}

/** Last keyboard height seen (without the home indicator), so the panel takes the keyboard's place exactly */
let lastKeyboard = 0;
const keyboardListeners = new Set<() => void>();
Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => {
  lastKeyboard = e.endCoordinates.height;
  for (const l of keyboardListeners) l();
});
Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => {
  for (const l of keyboardListeners) l();
});
const subscribeKeyboard = (l: () => void) => {
  keyboardListeners.add(l);
  return () => {
    keyboardListeners.delete(l);
  };
};
/** The keyboard's height while it is up (0 otherwise) */
function useKeyboardHeight() {
  return useSyncExternalStore(
    subscribeKeyboard,
    () => (Keyboard.isVisible() ? lastKeyboard : 0),
    () => 0,
  );
}

/** The panel's height: the keyboard's last height over the safe area, so swapping them moves nothing */
const panelHeight = (keyboardSpace: number, bottomInset: number) => Math.max(260, keyboardSpace > 0 ? keyboardSpace : (lastKeyboard || 300) - bottomInset);

/** A sheet's exit (SheetModal, 250 ms) before the keyboard may come back */
const AFTER_SHEET_MS = 300;

/** The image on the clipboard, saved as a PNG in the cache (undefined when there is none) */
async function clipboardImageFile(): Promise<PickedFile | undefined> {
  const image = await Clipboard.getImageAsync({ format: "png" });
  if (!image?.data) return undefined;
  const base64 = image.data.replace(/^data:[^,]*,/, "");
  const name = `pasted-${Date.now()}.png`;
  const file = new File(Paths.cache, name);
  file.create();
  file.writeSync(base64, { encoding: "base64" });
  return { uri: file.uri, name, type: "image/png", size: Math.round((base64.length * 3) / 4) };
}

// ----- the line above the box: who is typing, and slowmode -----

/** Durations in words in the reader's language (web: useDurationFormat) */
function durationWords(locale: string, seconds: number) {
  const { hours, minutes, seconds: s } = splitDuration(seconds);
  const part = (n: number, unit: "hour" | "minute" | "second") => new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(n);
  const parts = [hours ? part(hours, "hour") : "", minutes ? part(minutes, "minute") : "", s || (!hours && !minutes) ? part(s, "second") : ""].filter(Boolean);
  try {
    return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(parts);
  } catch {
    return parts.join(" ");
  }
}

/**
 * The quiet line above the message box (web: CompositionInfo): who is
 * typing, with their avatars, and at the end the slowmode clock: the
 * countdown while you wait, "Slowmode immune" for those who may skip it.
 * A tap on the clock says the channel's rule.
 */
export function ComposerInfo({ channel, onToast }: { channel: Channel | undefined; onToast?: (text: string) => void }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  const client = useClient();
  const slow = useSlowmode(channel);
  const typing = useSolid(
    useCallback(() => {
      if (!channel) return "";
      return (channel.typing ?? [])
        .filter((u) => u && u.id !== client.user?.id && u.relationship !== "Blocked")
        .sort((a, b) => a.id.toUpperCase().localeCompare(b.id.toUpperCase()))
        .map((u) => `${u.id}\u0002${u.displayName ?? u.username}\u0002${u.avatarURL ?? ""}`)
        .join("\u0001");
    }, [client, channel]),
  );
  const people = typing ? typing.split("\u0001").map((row) => row.split("\u0002")) : [];
  const names = people.map((p) => p[1]);
  const rule = slow.every ? durationWords(i18n.locale, slow.every) : "";
  // web msgid: "Members can send one message every {0}."
  const ruleText = t`Members can send one message every ${String(rule)}.`;

  return (
    <View style={{ minHeight: 24, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 }}>
      {people.length ? (
        <Animated.View
          entering={reduce ? undefined : riseIn}
          exiting={reduce ? undefined : FadeOut.duration(MOTION_MS.exit)}
          style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }}
          accessibilityLiveRegion="polite"
          testID="typing-line"
        >
          <FlockDots color={palette.muted} moving />
          <View style={{ flexDirection: "row" }}>
            {people.slice(0, 3).map(([id, name, avatar], i) => (
              <View key={id} style={{ marginStart: i ? -6 : 0, borderRadius: radius.full, borderWidth: 1, borderColor: palette.frame }}>
                <Avatar url={avatar || undefined} name={name} size={16} />
              </View>
            ))}
          </View>
          <AText variant="small" color={palette.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
            {names.length === 1 ? (
              <Trans>
                <AText variant="small" weight="semibold" color={palette.fg2}>
                  {names[0]}
                </AText>{" "}
                is typing…
              </Trans>
            ) : names.length < 5 ? (
              <Trans>
                <AText variant="small" weight="semibold" color={palette.fg2}>
                  {names.slice(0, -1).join(", ")}
                </AText>{" "}
                and{" "}
                <AText variant="small" weight="semibold" color={palette.fg2}>
                  {names[names.length - 1]}
                </AText>{" "}
                are typing…
              </Trans>
            ) : (
              <Trans>Several people are typing…</Trans>
            )}
          </AText>
        </Animated.View>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {slow.every ? (
        <Pressable
          testID="slowmode-line"
          accessibilityRole="text"
          accessibilityHint={ruleText}
          onPress={() => onToast?.(ruleText)}
          hitSlop={{ top: 10, bottom: 10 }}
          style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
        >
          <Icon name="clock" size="sm" color={slow.left ? palette.warningText : palette.muted} />
          <AText variant="caption" weight="semibold" color={slow.left ? palette.warningText : palette.muted} style={{ fontVariant: ["tabular-nums"] }}>
            {slow.immune ? t`Slowmode immune` : slow.left > 0 ? digitalTime(slow.left) : t`Slowmode is enabled.`}
          </AText>
        </Pressable>
      ) : null}
    </View>
  );
}

// ----- the bars above the box -----

/** "Replying to" bar (web: MessageReplyPreview): who and what, the @ On/Off switch, dismiss */
function ReplyBar({ message, mention, self, onToggle, onDismiss }: { message: Message; mention: boolean; self: boolean; onToggle?: () => void; onDismiss: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const f = useFields(message, (m) => ({
    // the SDK name and avatar, as in MessageRow: masquerade, then the webhook's own (a webhook post has no author), nickname, display name, username
    name: m.username ?? "",
    avatar: m.avatarURL,
    text: (m.content ?? "").replace(/\s+/g, " ").slice(0, 160),
    files: m.attachments?.length ?? 0,
  }));
  return (
    <View
      testID="composer-reply-bar"
      style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingStart: 12, borderRadius: radius.md, backgroundColor: palette.floating, borderWidth: 1, borderColor: palette.borderSoft }}
    >
      <AText variant="smallLoose" color={palette.fg2}>
        {t`Replying to`}
      </AText>
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Avatar url={f?.avatar} name={f?.name} size={16} />
        <AText autoDir variant="smallLoose" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 0, maxWidth: "50%" }}>
          {f?.name ?? ""}
        </AText>
        <AText autoDir variant="smallLoose" color={palette.fg2} numberOfLines={1} style={{ flexShrink: 1 }}>
          {f?.text || (f?.files ? t`Sent an attachment` : "")}
        </AText>
      </View>
      {!self && onToggle ? (
        <Pressable
          testID="composer-reply-mention"
          accessibilityRole="switch"
          accessibilityLabel={t`Mention`}
          accessibilityState={{ checked: mention }}
          aria-checked={mention}
          onPress={() => {
            haptics.selection();
            onToggle();
          }}
          style={{ minWidth: 44, height: 44, paddingHorizontal: 4, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 }}
        >
          <Icon name="at" size="md" color={mention ? palette.accentText : palette.muted} />
          <AText variant="caption" weight="semibold" color={mention ? palette.accentText : palette.muted}>
            {mention ? t`On` : t`Off`}
          </AText>
        </Pressable>
      ) : null}
      <IconButton testID="composer-mode-cancel" icon="x-circle" size="menu" label={t`Cancel`} onPress={onDismiss} />
    </View>
  );
}

/** Files waiting to be sent, as cards (web: FileCarousel): preview, spoiler, remove, name, size; "+" adds more */
function FileStrip({ files, max, onRemove, onSpoiler, onAdd }: { files: DraftFile[]; max: number; onRemove: (id: string) => void; onSpoiler: (id: string) => void; onAdd?: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View testID="composer-files" style={{ padding: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.borderSubtle, backgroundColor: palette.floating }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 10, alignItems: "stretch" }}>
        {files.map((f, i) => {
          const image = f.type.startsWith("image/");
          const video = f.type.startsWith("video/");
          const ext = f.name.includes(".") ? f.name.split(".").pop()!.slice(0, 5) : "";
          return (
            <View key={f.id} style={{ flexDirection: "row", gap: 10 }}>
              {i === max ? <View aria-hidden style={{ width: 2, borderRadius: radius.bar, backgroundColor: palette.borderStrong }} /> : null}
              <View
                testID={`composer-file-${i}`}
                accessibilityHint={i >= max ? t`Sent in the next message` : undefined}
                style={{ width: 164, padding: 6, gap: 2, borderRadius: radius.md, backgroundColor: palette.field, opacity: i >= max ? 0.45 : 1 }}
              >
                <View style={{ height: 104, marginBottom: 6, borderRadius: radius.row, overflow: "hidden", backgroundColor: palette.navHover, alignItems: "center", justifyContent: "center" }}>
                  {image || video ? (
                    <Image source={{ uri: f.uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" blurRadius={f.spoiler ? 18 : 0} accessibilityIgnoresInvertColors />
                  ) : (
                    <View style={{ alignItems: "center", gap: 6 }}>
                      <Icon name={f.type.startsWith("audio/") ? "music-note" : f.type.startsWith("text/") ? "file-text" : "file"} size="hero" color={palette.iconNeutral} />
                      {ext ? (
                        <AText variant="micro" weight="bold" color={palette.muted}>
                          {ext}
                        </AText>
                      ) : null}
                    </View>
                  )}
                  {video ? (
                    <View style={{ position: "absolute", width: 34, height: 34, borderRadius: radius.sm, backgroundColor: palette.overlayScrim, alignItems: "center", justifyContent: "center" }}>
                      <Icon name="play" size="sm" color={palette.onOverlay} />
                    </View>
                  ) : null}
                  {f.spoiler ? (
                    <View style={{ position: "absolute", bottom: 6, start: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.full, backgroundColor: palette.overlayScrim }}>
                      <AText variant="micro" weight="bold" color={palette.onOverlay}>
                        {t`Spoiler`}
                      </AText>
                    </View>
                  ) : null}
                  {image || video ? (
                    <View style={{ position: "absolute", top: 0, start: 0 }}>
                      <IconButton
                        testID={`composer-file-spoiler-${i}`}
                        icon={f.spoiler ? "eye" : "eye-slash"}
                        size="sm"
                        tone="overlay"
                       
                        box={28}
                        active={!!f.spoiler}
                        label={f.spoiler ? t`Remove spoiler` : t`Mark as spoiler`}
                        onPress={() => onSpoiler(f.id)}
                      />
                    </View>
                  ) : null}
                  <View style={{ position: "absolute", top: 0, end: 0 }}>
                    <IconButton testID={`composer-file-remove-${i}`} icon="x" size="sm" tone="overlay" box={28} label={t`Remove ${f.name}`} onPress={() => onRemove(f.id)} />
                  </View>
                </View>
                <AText autoDir variant="small" weight="semibold" color={palette.fg} numberOfLines={1} style={{ paddingHorizontal: 2 }}>
                  {f.name}
                </AText>
                <AText variant="caption" color={palette.muted} style={{ paddingHorizontal: 2 }}>
                  {humanFileSize(f.size ?? 0)}
                </AText>
              </View>
            </View>
          );
        })}
        {onAdd ? (
          <Pressable
            testID="composer-file-add"
            accessibilityRole="button"
            accessibilityLabel={t`Add file`}
            onPress={onAdd}
            style={({ pressed }) => ({ width: 64, borderRadius: radius.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: pressed ? palette.accent : palette.borderStrong, alignItems: "center", justifyContent: "center" })}
          >
            <Icon name="plus" size="xl" color={palette.muted} />
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** One tile of the "+" panel (web: ComposerAddPanel tile, 3 per row, 84 px) */
function AddTile({ id, icon, label, onPress }: { id: string; icon: IconName; label: string; onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={`composer-add-${id}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        width: "31.5%",
        height: 84,
        padding: 8,
        borderRadius: radius.lg,
        backgroundColor: pressed ? palette.navSelected : palette.field,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
      })}
    >
      <Icon name={icon} size="xxl" color={palette.fg} />
      <AText variant="small" weight="medium" color={palette.fg} numberOfLines={2} style={{ textAlign: "center" }}>
        {label}
      </AText>
    </Pressable>
  );
}

/**
 * The message box (web: Composition + MessageBox on a phone).
 *
 * Above the box: the reply bar, the file cards, the slash-command list (or,
 * once a command is picked, its bar with the options typed as `name:value`)
 * or the @ # : suggestions, the "too long" line. The box: "+", the text (grows
 * to 40 % of the space above the keyboard, 20 % with a reply or files, then
 * scrolls), emoji, the length counter and Send. Under the box sits the
 * keyboard's space: it follows the keyboard frame by frame (also while the
 * chat is dragged down), and the "+" panel takes the keyboard's place there.
 *
 * Sending is instant: the text leaves the box at once and the message shows
 * in the chat as "Sending…" (the outbox), waits offline, retries itself.
 * Blocked states (timed out, announcement channel, no permission) show in
 * the box itself.
 *
 * The app's own commands (/shrug, /me…) change the text as it is sent, and
 * show in the list while the command word is typed (web builtinCommands).
 *
 * Slots: `actions` adds tiles to the "+" panel, `accessory` draws above
 * the box, `replacement` takes the box's place with its size and look (the
 * voice recorder; the box stays mounted under it, so nothing typed is
 * lost), `idleButton` takes Send's place while
 * there is nothing to send (the microphone), `onTools` hands the
 * composer's tools out.
 */
export function Composer({
  channel,
  placeholder,
  mode,
  onClearMode,
  onToggleMention,
  onSent,
  actions,
  accessory,
  replacement,
  idleButton,
  onTools,
  onEditLast,
  pin,
  onToast,
}: {
  channel: Channel;
  placeholder: string;
  mode: ComposerMode;
  onClearMode: () => void;
  onToggleMention?: () => void;
  onSent: () => void;
  actions?: ComposerAction[];
  accessory?: ReactNode;
  /** drawn in the box's place, over it (web: the docked voice recorder) */
  replacement?: ReactNode;
  /** drawn in Send's place while the box is empty and has no files (web: the microphone) */
  idleButton?: ReactNode;
  onTools?: (tools: ComposerTools) => void;
  /** Up arrow in an empty box (a hardware keyboard): edit your last message (web onEditLastMessage) */
  onEditLast?: () => void;
  /** the chat list's pin (chat/keyboardPin): it follows the space under the box frame by frame */
  pin?: ChatPin;
  /** a short note over the chat (e.g. "Message scheduled for…") */
  onToast?: (text: string) => void;
}) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const status = useLiveStatus();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  // the reply and edit bars come and go by the kit's rules (fade, a small rise)
  const bar = useAppear();
  const window = useWindowDimensions();
  const keyboardHeight = useKeyboardHeight();
  const now = useNow(60_000);
  const editing = mode?.kind === "edit";
  // mentions show as names in the box and go out as their codes (see mentionDisplay)
  const mentions = useRef(new Map<string, string>());
  const mentionNames: MentionNames = {
    user: (id) => {
      const member = channel.serverId ? client.serverMembers.getByKey({ server: channel.serverId, user: id }) : undefined;
      const user = client.users.get(id);
      return member?.nickname ?? user?.displayName ?? user?.username;
    },
    channel: (id) => client.channels.get(id)?.name,
    role: (id) => channel.server?.roles?.get(id)?.name,
  };
  const shown = (raw: string) => toDisplay(raw, mentionNames, mentions.current);
  const wire = (value: string) => toWire(value, mentions.current);
  // the drafts load late: they read the names as they are then
  const mentionNamesRef = useRef(mentionNames);
  useEffect(() => {
    mentionNamesRef.current = mentionNames;
  });
  const [text, setText] = useState(() => shown(editing ? (mode.message.content ?? "") : getDraft(channel.id)));
  const [files, setFiles] = useState<DraftFile[]>([]);
  const [focused, setFocused] = useState(false);
  const [adding, setAdding] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "Send silently": for the next message only (web draft.silent); `@silent` at the start does the same
  const [silent, setSilent] = useState(false);
  // "Schedule message": the sheet over the box, with the text it schedules
  const [scheduling, setScheduling] = useState<{ content: string; replies?: { id: string; mention: boolean }[] } | null>(null);
  const [scheduledOpen, setScheduledOpen] = useState(false);
  const scheduled = useScheduled();
  const scheduledHere = forChannel(scheduled.list, channel.id);
  const scheduledFailed = scheduledHere.filter((m) => m.state === "Failed").length;
  useEffect(() => loadScheduledOnce(client), [client]);
  const [selection, setSelection] = useState({ start: text.length, end: text.length });
  const [command, setCommand] = useState<ApplicationCommand | null>(null);
  // what was typed after a command's name (`/play game:chess`): its form starts with it
  const [prefill, setPrefill] = useState<CommandPrefill>();
  // the command being filled in over the box (web CommandBar); Send runs it through `barRun`
  const [barCommand, setBarCommand] = useState<ApplicationCommand | null>(null);
  const barRun = useRef<(() => void) | null>(null);
  const [slashNote, setSlashNote] = useState<string | null>(null);
  const [commandSheet, setCommandSheet] = useState(false);
  const [clipboardImage, setClipboardImage] = useState(false);
  const [pasteHidden, setPasteHidden] = useState(false);
  const input = useRef<TextInputInstance>(null);
  const typingSent = useRef(0);
  const slow = useSlowmode(channel);

  const rules = useFields(channel, (c) => ({
    send: c.type === "SavedMessages" || c.type === "DirectMessage" || c.type === "Group" || c.havePermission("SendMessage"),
    upload: c.type === "SavedMessages" || c.havePermission("UploadFiles"),
    announcementOnly: !!c.announcement && !c.havePermission("ManageMessages"),
    timeoutUntil: c.server?.member?.timeout?.getTime() ?? 0,
    thread: c.type === "TextChannel" && !c.isThread && !c.isVoice && startAccess(c) === "allowed",
    nsfw: c.mature,
    schedule: canSchedule(c, !!client.user?.bot),
    // a DM with a bot: its commands one tap away in the row (web: composer-commands, features.bot_dms)
    botDm: c.type === "DirectMessage" && !!c.recipient?.bot && (client.configuration?.features as { bot_dms?: boolean } | undefined)?.bot_dms === true,
    shape: { id: c.id, type: c.type, serverId: c.serverId || undefined, parentId: c.parentId, recipient: c.recipient ? { id: c.recipient.id, bot: c.recipient.bot } : undefined },
  }));
  const timedOut = !!rules && rules.timeoutUntil > now;
  const blocked = !rules ? null : timedOut ? "timeout" : rules.announcementOnly ? "announcement" : !rules.send ? "permission" : null;

  // the saved drafts may still be loading when the box first shows
  useEffect(() => {
    if (editing) return;
    let alive = true;
    void loadDrafts().then(() => {
      const saved = getDraft(channel.id);
      if (alive && saved) setText((current) => current || toDisplay(saved, mentionNamesRef.current, mentions.current));
    });
    return () => {
      alive = false;
    };
  }, [channel.id, editing]);

  useEffect(() => {
    if (!mode) return;
    if (Platform.OS !== "android") {
      input.current?.focus();
      return;
    }
    // Reply and Edit come from the message sheet: while it closes, Android keeps the
    // keyboard for the sheet's window, so the box was focused with no keyboard (Discord
    // opens it). Focus once the sheet is gone.
    const first = setTimeout(() => input.current?.focus(), 320);
    // focused while the sheet's window still had the screen: no keyboard. Focus again.
    const again = setTimeout(() => {
      if (Keyboard.isVisible()) return;
      input.current?.blur();
      requestAnimationFrame(() => input.current?.focus());
    }, 700);
    return () => {
      clearTimeout(first);
      clearTimeout(again);
    };
  }, [mode]);

  const limits = client.limits as { message_length?: number; message_attachments?: number; file_upload_size_limits?: Record<string, number> } | undefined;
  const maxLength = limits?.message_length ?? DEFAULT_MESSAGE_LENGTH;
  const maxFiles = limits?.message_attachments ?? DEFAULT_ATTACHMENTS;
  const maxSize = limits?.file_upload_size_limits?.attachments;
  // counted as the server counts (characters, not UTF-16 units: an emoji is one)
  const textLength = messageLength(wire(text));
  const length = lengthState(textLength, maxLength);
  const over = textLength - maxLength;
  const tooLong = length.show && length.over;
  /** What decides whether text may become `message.txt` here (web longMessageRules) */
  const longRules: LongMessageRules = {
    maxLength,
    canUpload: !!rules?.upload && !editing && !blocked,
    maxFileSize: maxSize ?? Number.POSITIVE_INFINITY,
    filesInDraft: files.length,
    maxFiles,
  };
  const canSendAsFile = tooLong && canBecomeFile(wire(text), longRules);
  const ready = (text.trim().length > 0 || files.length > 0) && !saving && !tooLong && !slow.left && !blocked;

  // slash commands: the list while the text is "/" and one word
  const query = !editing ? slashQuery(text) : undefined;
  // loaded once the box has focus, so the list is there when "/" is typed
  const commands = useChannelCommands(client, rules?.shape, focused || query !== undefined || text.startsWith("/") || commandSheet);
  const mentionTrigger = useMemo(
    () => (focused && query === undefined && selection.start === selection.end ? findTrigger(text, selection.end) : undefined),
    [focused, query, text, selection.start, selection.end],
  );
  // the app's own commands while only the command word is typed (web CommandPicker builtins)
  const builtinTrigger = useMemo(() => (focused && query !== undefined ? slashTrigger(text) : undefined), [focused, query, text]);
  const trigger = builtinTrigger ?? mentionTrigger;
  // the bots' list goes when it has nothing for the word and the app's commands do
  const botMatches = useMemo(
    () => (commands.list && query !== undefined ? filterCommands(commands.list.commands, query, (c) => commandName(c, i18n.locale)).length : undefined),
    [commands.list, query, i18n.locale],
  );
  const showBotCommands = query !== undefined && focused && !(builtinTrigger && commands.status !== "loading" && commands.status !== "error" && !botMatches);
  // one box for every command (web): with the bots' list up, the app's own commands go in it, not in a second box
  const builtinsInPicker = showBotCommands && !!builtinTrigger && commands.status === "ready";
  const builtinList = useMemo(() => (builtinsInPicker && query !== undefined ? builtinMatches(query) : []), [builtinsInPicker, query]);
  /** An option's or a command's name in the reader's language */
  const optionLabel = useCallback((o: { name: string; name_localizations?: Record<string, string> }) => localized(o.name, o.name_localizations, i18n.locale), [i18n.locale]);
  const usable = useMemo(() => (commands.list ? usableCommands(commands.list.commands, !!rules?.nsfw) : []), [commands.list, rules?.nsfw]);
  // "Frequently used": counted on this device, per server (Discord)
  const commandKey = rules?.shape ? commandsKey(rules.shape) : undefined;
  const uses = useCommandUses(commandKey);
  const frequent = useMemo(() => frequentCommands(uses, usable), [uses, usable]);
  // the bar: the command picked, or one typed (or pasted) in full with a space after it (web)
  const typedBar = useMemo(() => {
    if (editing || barCommand || !/^\/\S+\s/.test(text)) return undefined;
    const found = startedCommand(text, usable, optionLabel);
    return found && !needsForm(found) ? found : undefined;
  }, [editing, barCommand, text, usable, optionLabel]);
  const activeCommand = editing ? null : (barCommand ?? typedBar ?? null);
  // the bar lists values for this option itself: the @ # suggestions stay away
  const barList = useMemo(() => {
    if (!activeCommand) return false;
    const bar = barState(text, selection.end, activeCommand, optionLabel);
    const o = bar.current;
    return !!bar.level.subs.length || (!!o && (["User", "Role", "Channel", "Mentionable", "Boolean"].includes(o.type) || !!o.choices?.length || !!o.autocomplete));
  }, [activeCommand, text, selection.end, optionLabel]);
  const mediaUrl = client.configuration?.features?.autumn?.url;
  /** A bot's picture: its user's (with the default face), else the one in the command list */
  const botAvatar = useCallback((app: CommandApplication | undefined) => (app ? (client.users.get(app._id)?.avatarURL ?? appAvatar(app, mediaUrl)) : undefined), [client, mediaUrl]);
  const activeApp = activeCommand ? commands.list?.applications.find((a) => a._id === activeCommand.application_id) : undefined;

  // the keyboard's space under the box, frame by frame; the panel takes it when open.
  // Android is edge-to-edge (SDK 58): the same options as every other keyboard reader,
  // so the height counts from the screen bottom like on iOS and the window is left alone
  const keyboard = useChatKeyboard();
  const ownPanel = useSharedValue(0);
  const panel = pin?.panel ?? ownPanel;
  // where the panel is going (the chat's pin lays the space out at the ends of a move)
  const ownTarget = useSharedValue(0);
  const panelTarget = pin?.panelTarget ?? ownTarget;
  const bottomInset = insets.bottom;
  // with the chat's pin the spacer takes the laid-out space (on Android a shrinking space is laid
  // out once and the pin lifts the chat while it comes down); elsewhere it follows frame by frame
  const laidOut = pin?.layout;
  const space = useAnimatedStyle(() => ({ height: laidOut ? laidOut.get() : composerSpace(keyboard.height.get(), panel.get(), bottomInset) }));
  // the keyboard's last settled height over the safe area (the panel takes exactly that)
  const keyboardSpace = useSharedValue(0);
  // the keyboard is coming up in the panel's place: the panel's space goes once it is covered
  const handOver = useSharedValue(false);
  // the tiles stay drawn while their space closes, so it does not go blank first
  const [lingering, setLingering] = useState(false);
  const OPEN = KeyboardState.OPEN;
  useAnimatedReaction(
    () => ({ h: keyboard.height.get(), open: keyboard.state.get() === OPEN }),
    ({ h, open }) => {
      if (open && h - bottomInset > 0) keyboardSpace.set(h - bottomInset);
      if (!handOver.get()) return;
      if (keyboardCoversPanel(h, bottomInset, panel.get(), open)) {
        handOver.set(false);
        // covered: drop it at once; a smaller keyboard (a hardware keyboard's bar): ease down to it
        panelTarget.set(0);
        panel.set(h - bottomInset >= panel.get() - 0.5 || reduceMotion ? 0 : withTiming(0, { duration: 250 }));
        scheduleOnRN(setLingering, false);
      }
    },
    [bottomInset, reduceMotion],
  );
  const [panelH, setPanelH] = useState(() => panelHeight(0, bottomInset));

  const openPanel = () => {
    setPasteHidden(false);
    void Clipboard.hasImageAsync().then(setClipboardImage, () => setClipboardImage(false));
    handOver.set(false);
    const h = panelHeight(keyboardSpace.get(), bottomInset);
    setPanelH(h);
    if (Keyboard.isVisible()) {
      // the panel takes the keyboard's place without a jump
      panelTarget.set(h);
      panel.set(h);
      Keyboard.dismiss();
    } else {
      panelTarget.set(h);
      panel.set(reduceMotion ? h : withTiming(h, { duration: 250 }));
    }
    setAdding(true);
  };
  const closePanel = useCallback(
    (forKeyboard = false) => {
      setAdding(false);
      if (panel.get() <= 0) return;
      setLingering(true);
      if (forKeyboard) {
        // the keyboard comes up in its place: the space goes once the keyboard covers it
        handOver.set(true);
        return;
      }
      handOver.set(false);
      panelTarget.set(0);
      if (reduceMotion) {
        panel.set(0);
        setLingering(false);
      } else {
        panel.set(
          withTiming(0, { duration: 250 }, (done) => {
            if (done) scheduleOnRN(setLingering, false);
          }),
        );
      }
    },
    [panel, panelTarget, handOver, reduceMotion],
  );
  // Android's Back closes the open "+" panel first, like the keyboard, instead of leaving the chat
  useHardwareBack(adding, () => closePanel());

  // the keyboard went down while no sheet or panel holds its place: the space under the box
  // goes too (a held space could stay behind when Android hid the keyboard behind our back)
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = Keyboard.addListener("keyboardDidHide", () => {
      if (adding || emoji || heldFrom.current || handOver.get()) return;
      if (panel.get() > 0) closePanel();
    });
    return () => sub.remove();
  }, [adding, emoji, panel, handOver, closePanel]);

  // a sheet over the box (emoji, GIFs, commands, a poll): the space under the box keeps its height
  // while it is up, and the keyboard comes back afterwards if it was up
  const heldFrom = useRef<"keyboard" | "panel" | null>(null);
  const holdSpace = useCallback(() => {
    const keyboardUp = Keyboard.isVisible();
    const now = composerSpace(keyboard.height.get(), panel.get(), bottomInset);
    setAdding(false);
    handOver.set(false);
    if (now <= 0) {
      heldFrom.current = null;
      return;
    }
    heldFrom.current = keyboardUp ? "keyboard" : "panel";
    setLingering(!keyboardUp);
    panelTarget.set(now);
    panel.set(now);
    if (keyboardUp) Keyboard.dismiss();
  }, [keyboard, panel, panelTarget, handOver, bottomInset]);
  /**
   * Hold the space and open a sheet over the box. On Android the sheet's window
   * never hears the keyboard go when it opens while the keyboard is still going
   * down (the sheet stayed lifted by the keyboard's height over an empty space,
   * seen 2026-12-03), so it opens once the chat has heard the keyboard go.
   */
  const openOver = useCallback(
    (open: () => void) => {
      const keyboardUp = Keyboard.isVisible();
      holdSpace();
      Keyboard.dismiss();
      if (!keyboardUp || Platform.OS !== "android") {
        open();
        return;
      }
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        sub.remove();
        clearTimeout(timer);
        open();
      };
      const sub = Keyboard.addListener("keyboardDidHide", go);
      const timer = setTimeout(go, 400);
    },
    [holdSpace],
  );
  const releaseSpace = useCallback(
    (refocus = true) => {
      const from = heldFrom.current;
      heldFrom.current = null;
      if (!from) return;
      if (from === "keyboard" && refocus) {
        // after the sheet's exit (one Modal at a time on iOS); the keyboard takes the held space over
        setTimeout(() => {
          handOver.set(true);
          input.current?.focus();
          // the keyboard did not come (the screen moved on): let the space go
          setTimeout(() => {
            if (!Keyboard.isVisible() && heldFrom.current === null) closePanel();
          }, 700);
        }, AFTER_SHEET_MS);
        return;
      }
      closePanel();
    },
    [handOver, closePanel],
  );
  useEffect(() => {
    const listener = () => closePanel();
    panelListeners.add(listener);
    return () => {
      panelListeners.delete(listener);
    };
  }, [closePanel]);

  function change(value: string) {
    const next = shown(value);
    setText(next);
    setSlashNote(null);
    // the command's name was edited away: out of the bar
    if (barCommand && !namesCommand(next, barCommand, optionLabel)) setBarCommand(null);
    if (!editing) setDraft(channel.id, wire(next));
  }

  function addFiles(picked: PickedFile[]) {
    const { ok, tooLarge } = splitBySize(picked, maxSize);
    if (tooLarge.length && maxSize) {
      const maxSizeFormatted = humanFileSize(maxSize);
      haptics.error();
      if (tooLarge.length === 1) {
        const file = tooLarge[0];
        const fileSize = humanFileSize(file.size ?? 0);
        setError(t`"${file.name}" is ${fileSize}. You can send files up to ${maxSizeFormatted}. Make it smaller or share a link to it instead.`);
      } else {
        const rejectedFiles = tooLarge;
        setError(t`${plural(rejectedFiles.length, {
            one: `# file is larger than ${maxSizeFormatted} and was not added. Make it smaller or share a link to it instead.`,
            other: `# files are larger than ${maxSizeFormatted} and were not added. Make them smaller or share links to them instead.`,
          })}`);
      }
    } else setError(null);
    setFiles((list) => [...list, ...ok.filter((x) => !list.some((y) => y.uri === x.uri)).map((f) => ({ ...f, id: `${f.uri}#${Math.random().toString(36).slice(2)}` }))]);
  }

  async function pickImages() {
    closePanel();
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], allowsMultipleSelection: true, selectionLimit: maxFiles, quality: 0.9 });
    if (result.canceled) return;
    addFiles(result.assets.map((a) => ({ uri: a.uri, name: a.fileName ?? `image-${a.assetId ?? a.uri.split("/").pop()}`, type: a.mimeType ?? "image/jpeg", size: a.fileSize })));
  }

  async function takePhoto() {
    closePanel();
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      explainPermission("camera-photo", permissionOutcome(permission));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.9 });
    if (result.canceled) return;
    const a = result.assets[0];
    addFiles([{ uri: a.uri, name: a.fileName ?? a.uri.split("/").pop() ?? "photo.jpg", type: a.mimeType ?? "image/jpeg", size: a.fileSize }]);
  }

  async function pickFiles() {
    closePanel();
    const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (result.canceled) return;
    addFiles(result.assets.map((a) => ({ uri: a.uri, name: a.name, type: a.mimeType ?? "application/octet-stream", size: a.size })));
  }

  /** The image on the clipboard, as a file in the cache */
  async function pasteImage() {
    closePanel();
    setPasteHidden(true);
    try {
      const file = await clipboardImageFile();
      if (file) addFiles([file]);
    } catch {
      setError(t`The image could not be pasted.`);
    }
  }

  /**
   * Text written into the box by the command bar (or a pick): mention codes
   * in it show as names, the cursor lands after what shows
   */
  function writeBox(raw: string, rawCursor: number) {
    const cursor = shown(raw.slice(0, rawCursor)).length;
    change(raw);
    setSelection({ start: cursor, end: cursor });
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelection?.(cursor, cursor);
    });
  }

  /**
   * A picked command (web pick): `/name ` and its first required option go
   * in the box and the command bar opens over it; Send runs it. A command
   * with a file option opens its form instead (a file can't be typed).
   * @param path Sub-command names (a command mention tapped in a message)
   */
  function chooseCommand(c: ApplicationCommand, typed?: CommandPrefill, path: string[] = []) {
    if (!needsForm(c)) {
      const start = commandStart(c, optionLabel, path);
      writeBox(start, start.length);
      setBarCommand(c);
      return;
    }
    // the typed "/name" goes; a draft written before opening the sheet stays
    if (text.startsWith("/")) change("");
    // as for the sheets: the form's window takes the keyboard, and on Android the
    // chat never heard it go (the box stayed up with an empty space under it)
    openOver(() => {
      setPrefill(typed);
      setCommand(c);
    });
  }

  /** A command went out from the bar: the box empties, the use is counted */
  function barDone(c: ApplicationCommand) {
    change("");
    setSelection({ start: 0, end: 0 });
    setBarCommand(null);
    recordCommandUse(commandKey, c);
    haptics.light();
    onSent();
  }

  /** The bar's close button: the command and what was typed for it go */
  function cancelBar() {
    change("");
    setSelection({ start: 0, end: 0 });
    setBarCommand(null);
  }

  /** A command with no options typed in full and sent: it runs */
  function runTyped(c: ApplicationCommand) {
    change("");
    setSelection({ start: 0, end: 0 });
    haptics.light();
    recordCommandUse(commandKey, c);
    runCommand(client, channel.id, c, []).catch(() => {
      // the failure shows in the chat where the answer would be
    });
    onSent();
  }

  /** A long text as `message.txt` in the tray (undefined when it stays text) */
  function textAsFile(value: string): PickedFile | undefined {
    if (!canBecomeFile(value, longRules)) return undefined;
    const file = writeLongMessageFile(value);
    if (file) addFiles([file]);
    return file;
  }

  /**
   * The whole message, too long to send, becomes `message.txt`; the box is
   * emptied and the file waits to be sent (or removed) like any other (web sendAsFile)
   */
  function sendAsFile(): boolean {
    if (!textAsFile(wire(text))) return false;
    change("");
    setSelection({ start: 0, end: 0 });
    haptics.light();
    AccessibilityInfo.announceForAccessibility(t`Your message was turned into the file message.txt.`);
    input.current?.focus();
    return true;
  }

  async function send(extra: PickedFile[] = []) {
    if (blocked || saving || slow.left) return;
    // a command being filled in runs (its bar checks the options first)
    if (activeCommand && !extra.length) {
      barRun.current?.();
      return;
    }
    // too long to send as a message: Enter turns it into message.txt first
    if (!extra.length && tooLong && sendAsFile()) return;
    // a slash command named in full (`/name`, or `/name opt:value` typed or pasted) runs or opens
    // its form with those values, instead of being sent as text (web CommandPicker)
    if (!editing && text.startsWith("/") && !extra.length && !files.length && commands.list) {
      const named = startedCommand(text, usableCommands(commands.list.commands, !!rules?.nsfw), (c) => commandName(c, i18n.locale));
      if (named && !named.options?.length) return runTyped(named);
      if (named) {
        const label = (o: { name: string; name_localizations?: Record<string, string> }) => localized(o.name, o.name_localizations, i18n.locale);
        return chooseCommand(named, prefillCommand(text, named, label, { yes: t`Yes`, no: t`No` }));
      }
      if (slashQuery(text) !== undefined && !slashNote && !builtinCommand(text)) {
        setSlashNote(t`No command has this name. Press Enter again to send it as a message.`);
        return;
      }
    }
    const withExtra = extra.length > 0 && !editing && !tooLong;
    if (!ready && !withExtra) return;
    // the app's own commands change the text first; one that needs text and has none sends nothing
    const own = editing ? undefined : applyBuiltin(wire(text).trim());
    if (own === "" && !extra.length) return;
    setError(null);
    if (editing) {
      setSaving(true);
      try {
        await mode.message.edit({ content: wire(text).trim() });
        setText("");
        onClearMode();
        haptics.light();
      } catch (err) {
        haptics.error();
        setError(describeError(err));
      } finally {
        setSaving(false);
      }
      return;
    }
    const all: OutboxFile[] = [...files, ...extra].slice(0, maxFiles).map((f) => ({ uri: f.uri, name: f.name, type: f.type, size: f.size, spoiler: (f as DraftFile).spoiler }));
    const content = own || wire(text).trim();
    const replies = mode?.kind === "reply" ? [{ id: mode.message.id, mention: mode.mention }] : undefined;
    // `@silent` at the start (taken off) or "Send silently": no push or desktop notification
    const prefix = takeSilentPrefix(content);
    const quiet = silent || prefix.silent;
    setSilent(false);
    // the box empties at once; the message shows in the chat as "Sending…"
    setText("");
    setDraft(channel.id, "");
    setFiles((list) => list.slice(maxFiles));
    setSlashNote(null);
    onClearMode();
    onSent();
    haptics.light();
    void queueMessage(client, channel, { content: prefix.content, replies, files: all, silent: quiet }, status === "connected");
  }

  function onChangeText(value: string) {
    // pasted text that would make the message too long becomes message.txt, as on Discord; the
    // text already in the box stays (a paste is known by the jump, see longMessage PASTE_MIN_CHARS)
    const pasted = pastedLongText(text, value, longRules);
    if (pasted && textAsFile(pasted.inserted)) {
      const kept = pasted.before + pasted.after;
      const cursor = pasted.before.length;
      change(kept);
      setSelection({ start: cursor, end: cursor });
      requestAnimationFrame(() => input.current?.setSelection?.(cursor, cursor));
      haptics.light();
      AccessibilityInfo.announceForAccessibility(t`The pasted text was added as the file message.txt.`);
      return;
    }
    change(value);
    // tell others we are typing, at most every 3 seconds
    const at = Date.now();
    if (value && at - typingSent.current > 3000) {
      // offline the socket is gone and the SDK throws: typing is only a hint, so skip it
      try {
        channel.startTyping?.();
        typingSent.current = at;
      } catch {
        // retried on the next keystroke
      }
    }
  }

  /**
   * A hardware keyboard, as on the web (TextEditor2): Enter sends (inside a
   * ``` code block it starts a new line), Shift+Enter starts a new line, Up
   * in an empty box edits your last message, Escape leaves a reply or an
   * edit, Tab takes the first suggestion. Only the web build gets these
   * keys: on iOS and Android a TextInput reports only the typed character
   * (Return is "Enter" from the on-screen keyboard too, without Shift), and
   * no Escape, arrows or Tab, so there Return keeps starting a new line.
   */
  function onHardwareKey(e: { nativeEvent: unknown; preventDefault?: () => void }) {
    const key = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };
    if (key.isComposing) return;
    const stop = () => (e as { preventDefault?: () => void }).preventDefault?.();
    if (key.key === "Enter" && !key.shiftKey) {
      const before = text.slice(0, selection.start);
      if ((before.match(/```/g)?.length ?? 0) % 2 === 1) return;
      stop();
      void send();
    } else if (key.key === "ArrowUp" && !text && !editing && onEditLast && !key.shiftKey) {
      stop();
      onEditLast();
    } else if (key.key === "Escape" && mode) {
      stop();
      if (mode.kind === "edit") setText("");
      onClearMode();
    } else if (key.key === "Tab" && !key.shiftKey && trigger) {
      const first = suggestionsFor(client, channel, trigger)[0];
      if (!first) return;
      stop();
      pickSuggestion(first);
    }
  }

  function insertText(value: string) {
    const at = Math.min(selection.start, text.length);
    const end = Math.min(selection.end, text.length);
    const before = text.slice(0, at);
    const space = before && !/\s$/.test(before) && /^[:<]/.test(value) ? " " : "";
    const next = before + space + value + text.slice(end);
    // a code put in (Mention, a custom emoji) shows as its name: the cursor goes after what shows
    const cursor = shown(before + space + value).length;
    change(next);
    setSelection({ start: cursor, end: cursor });
    requestAnimationFrame(() => input.current?.setSelection?.(cursor, cursor));
  }

  function pickSuggestion(s: Suggestion) {
    if (!trigger) return;
    const result = applyCompletion(text, trigger, s.insert);
    const cursor = shown(result.text.slice(0, result.cursor)).length;
    change(result.text);
    setSelection({ start: cursor, end: cursor });
    requestAnimationFrame(() => input.current?.setSelection?.(cursor, cursor));
  }

  // text from elsewhere (the user menu's Mention) lands at the cursor, and the box takes the focus
  const insertLatest = useRef(insertText);
  useEffect(() => {
    insertLatest.current = insertText;
  });
  useEffect(() => {
    if (editing) return;
    return registerComposer(channel.id, (value) => {
      insertLatest.current(value);
      input.current?.focus();
    });
  }, [channel.id, editing]);

  const tools: ComposerTools = {
    channel,
    insertText,
    sendNow: async (content) => {
      onSent();
      await queueMessage(client, channel, { content }, status === "connected");
    },
    sendSticker: async (stickerId) => {
      // like the web's sendSticker: the reply goes with it, the text in the box stays
      const replies = mode?.kind === "reply" ? [{ id: mode.message.id, mention: mode.mention }] : undefined;
      onClearMode();
      onSent();
      haptics.light();
      try {
        await channel.sendMessage({ sticker: stickerId, ...(replies ? { replies } : {}) });
      } catch (err) {
        haptics.error();
        setError(describeError(err));
      }
    },
    sendFile: (file) => void send([file]),
    closePanel: () => closePanel(),
    holdSpace,
    releaseSpace,
  };

  useEffect(() => {
    onTools?.(tools);
  });

  // a command mention tapped in a message (web requestedCommand): its form opens, or the list shows it
  const latest = useRef({ list: commands.list, chooseCommand, change });
  useEffect(() => {
    latest.current = { list: commands.list, chooseCommand, change };
  });
  useEffect(() => {
    if (editing) return;
    return onCommandRequest((request) => {
      const { list, chooseCommand: choose, change: write } = latest.current;
      const found = list?.commands.find((c) => c._id === request.id);
      if (found) return choose(found, undefined, request.path);
      write(`/${request.name}`);
      input.current?.focus();
    });
  }, [editing]);

  /** The commands sheet (the "+" tile and the row button); typing "/" keeps the list above the box */
  function openCommands() {
    openOver(() => setCommandSheet(true));
  }

  /** A command picked in the sheet: the sheet leaves first, then it runs or its form opens */
  function pickFromSheet(c: ApplicationCommand) {
    setCommandSheet(false);
    // a form opens for a command with a file option: the keyboard does not come back; else it goes in the box
    releaseSpace(!needsForm(c));
    // one Modal at a time on iOS: the form opens once the sheet's exit ran (MessageSheet afterSheet)
    setTimeout(() => chooseCommand(c), 280);
  }

  /** What a tile of the "+" panel does */
  function runTile(id: string) {
    switch (id) {
      case "camera":
        return void takePhoto();
      case "pictures":
        return void pickImages();
      case "files":
        return void pickFiles();
      case "paste":
        return void pasteImage();
      case "thread":
        closePanel();
        return startThread(channel.id);
      case "commands":
        return openCommands();
      case "silent":
        haptics.selection();
        return setSilent((on) => !on);
      case "schedule": {
        const content = wire(text).trim();
        if (!content) {
          haptics.error();
          return setError(t`Write a message first.`);
        }
        closePanel();
        setError(null);
        return setScheduling({ content, replies: mode?.kind === "reply" ? [{ id: mode.message.id, mention: mode.mention }] : undefined });
      }
      default:
        return actions?.find((a) => a.id === id)?.onPress(tools);
    }
  }

  const choices: { id: string; icon: IconName; label: string }[] = [
    ...(rules?.upload
      ? [
          { id: "camera", icon: "video-camera" as IconName, label: t`Camera` },
          { id: "pictures", icon: "image" as IconName, label: t`Photos and videos` },
          { id: "files", icon: "file" as IconName, label: t`Files` },
          ...(clipboardImage ? [{ id: "paste", icon: "copy" as IconName, label: t`Paste image` }] : []),
        ]
      : []),
    ...(actions ?? []).map((a) => ({ id: a.id, icon: a.icon, label: a.label })),
    ...(rules?.thread ? [{ id: "thread", icon: "chats-circle" as IconName, label: t`New thread` }] : []),
    // scheduling and silent sending: text messages where one may write (web canSchedule)
    ...(rules?.schedule && !editing
      ? [
          { id: "schedule", icon: "clock" as IconName, label: t`Schedule message` },
          { id: "silent", icon: (silent ? "bell" : "bell-slash") as IconName, label: silent ? t`Send with notifications` : t`Send silently` },
        ]
      : []),
    { id: "commands", icon: "lightning", label: t`Commands` },
  ];

  // grows to 40 % of the space above the keyboard (20 % with a reply or files), then scrolls
  const crowded = files.length > 0 || mode?.kind === "reply";
  const visible = window.height - insets.top - (keyboardHeight || (adding ? panelH + bottomInset : 0));
  const maxInput = Math.max(44, Math.floor(visible * (crowded ? 0.2 : 0.4)) - 16);
  /** one line of the draft: 20 px, Arabic 28 (its marks below the line need the room) */
  const inputLine = lineHeightFor(i18n.locale, 20, 16);
  const sendOn = ready;
  // nothing typed or attached: the microphone beside the emoji instead of Send (web draftEmpty),
  // on phones too (owner, 2026-12-01: recording sits with the box's other icons); Send comes back
  // with the first letter
  const idle = !!idleButton && !text.trim() && !files.length && !editing && !saving;
  const replySelf = mode?.kind === "reply" && mode.message.authorId === client.user?.id;
  const showPasteChip = focused && clipboardImage && !pasteHidden && !text && !files.length && !!rules?.upload && !editing;

  useEffect(() => {
    if (!focused || editing) return;
    let live = true;
    void Clipboard.hasImageAsync().then(
      (has) => live && setClipboardImage(has),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [focused, editing]);

  // while the reader is further up the list, only the box rides on the lift (keyboardPin boxLift)
  const boxLift = pin?.boxLift;
  const ride = useAnimatedStyle(() => ({ transform: [{ translateY: boxLift ? -boxLift.get() : 0 }] }));
  return (
    <Animated.View style={ride}>
      <View style={{ paddingHorizontal: 12, paddingBottom: 8, gap: 8 }}>
        {files.length ? (
          <Animated.View entering={bar.entering} exiting={bar.exiting}>
            <FileStrip
              files={files}
              max={maxFiles}
              onRemove={(id) => setFiles((list) => list.filter((f) => f.id !== id))}
              onSpoiler={(id) => setFiles((list) => list.map((f) => (f.id === id ? { ...f, spoiler: !f.spoiler } : f)))}
              onAdd={rules?.upload ? () => void pickFiles() : undefined}
            />
          </Animated.View>
        ) : null}
        {mode?.kind === "reply" ? (
          // keyed by the message: replying to another one swaps the bar with the same fade
          <Animated.View key={`reply-${mode.message.id}`} entering={bar.entering} exiting={bar.exiting}>
            <ReplyBar message={mode.message} mention={mode.mention} self={replySelf} onToggle={onToggleMention} onDismiss={onClearMode} />
          </Animated.View>
        ) : mode?.kind === "edit" ? (
          <Animated.View
            key="edit"
            entering={bar.entering}
            exiting={bar.exiting}
            style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingStart: 12, borderRadius: radius.md, backgroundColor: palette.floating, borderWidth: 1, borderColor: palette.borderSoft }}
          >
            <Icon name="pencil-simple" size="md" color={palette.muted} />
            <AText variant="smallLoose" color={palette.fg2} numberOfLines={1} style={{ flex: 1 }}>
              {t`Edit message`}
            </AText>
            <IconButton
              testID="composer-mode-cancel"
              icon="x-circle"
              size="menu"
              label={t`Cancel editing`}
              onPress={() => {
                setText("");
                onClearMode();
              }}
            />
          </Animated.View>
        ) : null}
        {showBotCommands && !activeCommand ? (
          <CommandPicker
            load={commands}
            query={query}
            mediaUrl={mediaUrl}
            avatarOf={botAvatar}
            onPick={(c) => chooseCommand(c)}
            builtins={builtinList}
            onPickBuiltin={(command) => pickSuggestion({ kind: "builtin", id: command.name, name: `/${command.name}`, command, insert: `/${command.name}` })}
            frequent={frequent}
            nsfw={!!rules?.nsfw}
            maxHeight={Math.max(160, Math.min(visible - 190, Math.floor(visible * 0.62)))}
          />
        ) : null}
        {activeCommand ? (
          <CommandBar
            key={activeCommand._id}
            channel={channel}
            command={activeCommand}
            avatar={botAvatar(activeApp)}
            botName={activeApp?.display_name ?? activeApp?.username}
            text={text}
            cursor={Math.min(selection.end, text.length)}
            toWire={wire}
            maxListHeight={Math.max(140, Math.floor(visible * 0.35))}
            onEdit={(edit) => writeBox(edit.text, edit.cursor)}
            runRef={barRun}
            onDone={() => barDone(activeCommand)}
            onCancel={cancelBar}
          />
        ) : null}
        {trigger && !barList && !(activeCommand && trigger === builtinTrigger) && !(builtinsInPicker && trigger === builtinTrigger) ? <Suggestions channel={channel} trigger={trigger} onPick={pickSuggestion} /> : null}
        {accessory}
        {showPasteChip ? (
          <Animated.View entering={bar.entering} exiting={bar.exiting} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Pressable
              testID="composer-paste-image"
              accessibilityRole="button"
              onPress={() => void pasteImage()}
              hitSlop={{ top: 4, bottom: 4 }}
              style={({ pressed }) => ({ minHeight: 36, paddingHorizontal: 12, borderRadius: radius.full, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pressed ? palette.navSelected : palette.tonal })}
            >
              <Icon name="image" size="md" color={palette.fg} />
              <AText variant="small" weight="semibold" color={palette.fg}>
                {t`Paste image`}
              </AText>
            </Pressable>
            <IconButton icon="x" size="sm" box={36} label={t`Dismiss`} onPress={() => setPasteHidden(true)} />
          </Animated.View>
        ) : null}
        {tooLong ? (
          <NoteBox testID="composer-too-long" icon="warning">
            <AText variant="smallLoose" color={palette.fg}>
              <Plural
                value={over}
                one={`This message is too long. Remove # character to send it (up to ${maxLength}).`}
                other={`This message is too long. Remove # characters to send it (up to ${maxLength}).`}
              />
            </AText>
            {canSendAsFile ? (
              <View style={{ alignSelf: "flex-start", marginTop: 6 }}>
                <Button testID="composer-send-as-file" variant="outline" size="sm" label={t`Send as a file`} onPress={() => void sendAsFile()} />
              </View>
            ) : null}
          </NoteBox>
        ) : null}
        {silent && !editing ? (
          <Pressable
            testID="composer-silent-on"
            accessibilityRole="button"
            accessibilityLabel={t`The next message is sent silently. Tap to send it with notifications.`}
            onPress={() => setSilent(false)}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}
          >
            <Icon name="bell-slash" size="sm" color={palette.muted} />
            <AText variant="small" color={palette.muted}>{t`Sends silently`}</AText>
            <Icon name="x" size="xs" color={palette.muted} />
          </Pressable>
        ) : null}
        {slashNote || error ? (
          <AText variant="small" color={error ? palette.danger : palette.muted} numberOfLines={3} accessibilityLiveRegion="polite">
            {error ?? slashNote}
          </AText>
        ) : null}
        <View>
          <View
            // while the recorder is in its place the box stays mounted (a held microphone keeps its touch) but unseen
            importantForAccessibility={replacement ? "no-hide-descendants" : "auto"}
            accessibilityElementsHidden={!!replacement}
            style={{
              opacity: replacement ? 0 : 1,
              // web: 56 px dock, 7 px padding, 40 px icon slots; here 44 px tap boxes
              minHeight: 56,
              paddingVertical: 5,
              paddingHorizontal: 5,
              borderRadius: radius.card,
              borderWidth: 1,
              borderColor: focused ? palette.accent : palette.dockBorder,
              backgroundColor: palette.barFill,
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 2,
              shadowColor: palette.shadow,
              shadowOpacity: palette.dark ? 0.25 : 0.08,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 4 },
            }}
          >
            {blocked ? (
              <>
                <View style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="prohibit" size="lg" color={palette.muted} />
                </View>
                <AText testID="composer-blocked" variant="label" color={palette.fg2} style={{ flex: 1, paddingVertical: 12, paddingEnd: 8 }}>
                  {blocked === "timeout"
                    ? t`You are timed out and can't send messages right now.`
                    : blocked === "announcement"
                      ? t`This is an announcement channel. Only people who can manage messages post here.`
                      : t`You don't have permission to send messages in this channel.`}
                </AText>
              </>
            ) : (
              <>
                {!editing ? (
                  <Pressable
                    testID="composer-add"
                    accessibilityRole="button"
                    accessibilityLabel={adding ? t`Close` : t`Add`}
                    accessibilityState={{ expanded: adding }}
                    onPress={() => {
                      haptics.selection();
                      if (adding) {
                        closePanel(true);
                        input.current?.focus();
                      } else openPanel();
                    }}
                    style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                  >
                    {/* "+" turns into "×" while the panel is open */}
                    <Turn deg={adding ? 45 : 0}>
                      <Icon name="plus" size="xl" color={palette.iconMuted} />
                    </Turn>
                  </Pressable>
                ) : (
                  <View style={{ width: 8 }} />
                )}
                <TextInput
                  disableFullscreenUI
                  ref={input}
                  testID="composer-input"
                  value={text}
                  onChangeText={onChangeText}
                  onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
                  placeholder={placeholder}
                  placeholderTextColor={palette.muted}
                  accessibilityLabel={placeholder}
                  selectionColor={palette.accent}
                  cursorColor={palette.accent}
                  multiline
                  scrollEnabled
                  // a chat: Return starts a new line (iMessage); sentences start capitalised; the keyboard follows the theme
                  returnKeyType="default"
                  submitBehavior="newline"
                  autoCapitalize="sentences"
                  keyboardAppearance={palette.dark ? "dark" : "light"}
                  // a hardware keyboard (web build): see onHardwareKey
                  onKeyPress={Platform.OS === "web" ? onHardwareKey : undefined}
                  rows={Platform.OS === "web" ? 1 : undefined}
                  onFocus={() => {
                    setFocused(true);
                    if (adding) closePanel(true);
                  }}
                  onBlur={() => setFocused(false)}
                  style={{
                    flex: 1,
                    maxHeight: maxInput,
                    minHeight: 44,
                    // Arabic takes its taller line (the placeholder sat high in a 20 px line); the
                    // padding gives back the difference, so one line is still 44 px
                    paddingTop: (44 - inputLine) / 2,
                    paddingBottom: (44 - inputLine) / 2,
                    paddingHorizontal: 4,
                    fontSize: 16,
                    lineHeight: inputLine,
                    color: palette.fg,
                    fontFamily: fontFamily(i18n.locale),
                    // the draft takes its own direction, like dir="auto" on the web (Arabic starts on the right)
                    ...inputDirStyle(text),
                    textAlignVertical: "center",
                  }}
                />
                {rules?.botDm && !editing ? (
                  <IconButton
                    testID="composer-commands"
                    icon="terminal"
                    size="xl"
                    label={t`Commands`}
                    onPress={() => {
                      haptics.selection();
                      openCommands();
                    }}
                  />
                ) : null}
                {scheduledHere.length && !editing ? (
                  <View>
                    <IconButton
                      testID="composer-scheduled"
                      icon="clock"
                      size="xl"
                      color={scheduledFailed ? palette.danger : undefined}
                      label={
                        scheduledFailed
                          ? t`${plural(scheduledFailed, { one: "# scheduled message could not be sent", other: "# scheduled messages could not be sent" })}`
                          : t`${plural(scheduledHere.length, { one: "# scheduled message", other: "# scheduled messages" })}`
                      }
                      onPress={() => {
                        haptics.selection();
                        setScheduledOpen(true);
                      }}
                    />
                    <View pointerEvents="none" style={{ position: "absolute", top: 4, end: 2, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: radius.full, backgroundColor: scheduledFailed ? palette.dangerFill : palette.accent, alignItems: "center", justifyContent: "center" }}>
                      <AText variant="micro" weight="bold" color={palette.onAccent}>
                        {String(scheduledHere.length)}
                      </AText>
                    </View>
                  </View>
                ) : null}
                <IconButton
                  testID="composer-emoji"
                  icon="smiley"
                  size="xl"
                  label={t`Open emoji picker`}
                  onPress={() => {
                    // the picker opens over the box; the box stays where it is behind it
                    openOver(() => setEmoji(true));
                  }}
                />
                <View style={{ alignItems: "center" }}>
                  {length.show ? (
                    <AText testID="composer-length" variant="microLoose" weight="semibold" color={length.over ? palette.danger : palette.muted} style={{ writingDirection: "ltr", fontVariant: ["tabular-nums"] }}>
                      {length.wayOver ? t`Too long` : String(length.left).replace("-", "−")}
                    </AText>
                  ) : null}
                  {idle ? (
                    idleButton
                  ) : (
                  <SendButton editing={editing} saving={saving} sendOn={sendOn} disabled={!sendOn && !(text.startsWith("/") && !editing)} onSend={() => void send()} />
                  )}
                </View>
              </>
            )}
          </View>
          {replacement ? <View style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }}>{replacement}</View> : null}
        </View>
      </View>
      {/* the keyboard's place: follows it frame by frame; the "+" panel lives here */}
      {/* with the chat's pin the tiles hang below the box, outside the laid-out space, so they show
          while the chat is lifted into place; elsewhere the space clips them as it opens */}
      <Animated.View style={[{ overflow: laidOut ? "visible" : "hidden" }, space]}>
        {adding || lingering ? (
          <ScrollView
            testID="composer-add-panel"
            style={laidOut ? { position: "absolute", top: 0, start: 0, end: 0, height: panelH } : { height: panelH }}
            contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 16, justifyContent: "flex-start" }}
            keyboardShouldPersistTaps="always"
          >
            {choices.map((c) => (
              <AddTile key={c.id} id={c.id} icon={c.icon} label={c.label} onPress={() => runTile(c.id)} />
            ))}
          </ScrollView>
        ) : null}
      </Animated.View>
      {scheduling ? (
        <ScheduleSheet
          channel={channel}
          content={takeSilentPrefix(scheduling.content).content.trim()}
          replies={scheduling.replies}
          silent={silent || takeSilentPrefix(scheduling.content).silent}
          onScheduled={(note) => {
            // scheduled: the box empties, as after sending (web onScheduled)
            setText("");
            setDraft(channel.id, "");
            setSilent(false);
            onClearMode();
            onToast?.(note);
          }}
          onClose={() => setScheduling(null)}
        />
      ) : null}
      {scheduledOpen ? <ScheduledListSheet channel={channel} onToast={(note) => onToast?.(note)} onClose={() => setScheduledOpen(false)} /> : null}
      <EmojiPicker
        visible={emoji}
        onClose={() => {
          setEmoji(false);
          releaseSpace();
        }}
        testID="composer-emoji-picker"
        onPick={(entry: EmojiEntry) => insertText(entryText(entry))}
      />
      <CommandSheet
        visible={commandSheet}
        load={commands}
        nsfw={rules?.nsfw}
        onClose={() => {
          setCommandSheet(false);
          releaseSpace();
        }}
        onPick={pickFromSheet}
      />
      {command ? (
        <CommandForm
          channel={channel}
          command={command}
          prefill={prefill}
          onClose={() => {
            setCommand(null);
            releaseSpace();
          }}
          onDone={() => {
            recordCommandUse(commandKey, command);
            setCommand(null);
            // back to the box, as after a sent message: the keyboard's return also resets
            // the height Android never reported going (the box floated over an empty space)
            releaseSpace();
            onSent();
          }}
        />
      ) : null}
    </Animated.View>
  );
}
