import { Trans, useLingui } from "@lingui/react/macro";
import type { Message } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import {
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type GestureResponderEvent,
  I18nManager,
  Pressable,
  Text,
  View,
} from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { AText } from "@/ui/kit/Text";
import { Avatar } from "@/ui/Avatar";
import { Icon, type IconName } from "@/ui/Icon";
import { OfficialLabel } from "@/ui/app/ConversationList";
import { ulidTime } from "@/ui/discover/logic";
import { openUserMenu, tapPoint, useOpenProfile } from "@/ui/profile/store";
import { ThreadChip } from "@/ui/threads/ThreadChip";
import type { MessageViewerItem } from "@/ui/viewer/AttachmentViewer";
import { AudioAttachment } from "@/ui/viewer/MediaPlayers";
import { MENU_DELAY } from "@/ui/kit/ContextMenu";
import { haptics } from "@/ui/kit/haptics";
import { PRESS_SPRING, settle, useReduceMotion } from "@/ui/kit/motion";
import {
  keepRow,
  keptRow,
  useMotionStatus,
  useRowMotion,
} from "@/ui/kit/useMotion";
import { PressableRow } from "@/ui/kit/Press";
import { backEdgeSlop, crossed } from "@/ui/kit/swipeMath";

import { MessageContent } from "./MessageContent";
import {
  isPictureReady,
  markPictureReady,
  messagePictureUrl,
  type PictureFile,
} from "./messagePictures";
import { useSettled } from "./useSettled";
import { openLink, openViewer, type ViewerItem, showToast } from "./overlays";
import {
  hidesContent,
  isAudioAttachment,
  MessageExtras,
  pollSummary,
} from "./rich";
import { TextPreview } from "./rich/TextPreview";
import { isTextAttachment, textFileUrl } from "./longMessage/textPreview";
import { MessageBlocks } from "./slots";
import {
  arrowProgress,
  PULL_MAX,
  PULL_START,
  pullArmed,
  pullSince,
  pullVelocity,
  rowOffset,
  SCROLL_SLOP,
} from "./swipe";
import { ReactionEmoji } from "@/chat/reactions/ReactionEmoji";
import { WhoReactedSheet } from "./reactions/WhoReactedSheet";
import { SystemLine } from "./SystemLine";
import { isolate } from "./inlineRun";
import { placedAttachments } from "./interactions/logic";
import { useInteractionState } from "./interactions/store";
import { fontFamily } from "@/theme/fonts";
import { ForwardedFrame } from "./forwarded/ForwardedFrame";
import { forwardOrigin } from "./forwarded/origin";
import { clearPressedFile, markPressedFile } from "@/media/pressedFile";
import { VideoPoster } from "@/media/poster";
import { clock, messageTime } from "./time";
import { useAdvancedPrefs } from "@/ui/settings/user/advancedPrefs";
import { openExternal } from "@/ui/kit/openLink";
import { radius } from "@/theme/tokens";
import { decorationUrl, userStyleOf } from "@/ui/designs/style";
import { Decorated, InkName } from "@/ui/designs/parts";
import { BotLabel } from "@/ui/profile/parts";
import { nameFontStyle } from "@/ui/settings/user/profile-look";
import { withAlpha } from "./rich/parts";
import { fitMessageMedia } from "./mediaSize";
import { authorInk } from "./nameInk";
import { RollingCount } from "./reactions/RollingCount";
import { ShieldedMedia } from "@/ui/shield/ShieldedMedia";
import { useMediaShieldFor } from "@/ui/shield/store";
import { usePaneWidth } from "@/ui/kit/usePaneWidth";

type Attachment = {
  id: string;
  url?: string;
  name?: string;
  kind: ViewerItem["kind"];
  width?: number;
  height?: number;
  size?: string;
  bytes?: number;
  textUrl?: string;
};

/** fg at a share of alpha (web: color-mix(in srgb, var(--z-fg-primary) N%, transparent)) */
function fgMix(fg: string, share: number) {
  return fg.length === 7
    ? `${fg}${Math.round(share * 255)
        .toString(16)
        .padStart(2, "0")}`
    : fg;
}

/** The finger gets 44 px around a 28 px chip (web: an unseen ::before area) */
const CHIP_SLOP = { top: 8, bottom: 8, left: 4, right: 4 };

/**
 * The 18 px emoji box of a reaction chip; each time `bounce` goes up it
 * jumps (web bounceEmoji: scale 1.3 and -8° at 35 %, 0.95 and 3° at 70 %,
 * back; the web takes 380 ms, the app 240 ms, its small-motion limit). Reduce motion: still.
 */
function BouncyEmoji({
  bounce,
  children,
}: {
  bounce: number;
  children: React.ReactNode;
}) {
  const reduce = useReduceMotion();
  // a plain box until the first bounce: a chip that never bounces holds no animation
  if (!bounce || reduce) return <View style={EMOJI_BOX}>{children}</View>;
  return <BouncingEmoji bounce={bounce}>{children}</BouncingEmoji>;
}

const EMOJI_BOX = {
  width: 18,
  height: 18,
  alignItems: "center",
  justifyContent: "center",
  overflow: "visible",
} as const;

function BouncingEmoji({
  bounce,
  children,
}: {
  bounce: number;
  children: React.ReactNode;
}) {
  const scale = useSharedValue(1);
  const turn = useSharedValue(0);
  useEffect(() => {
    scale.set(
      withSequence(
        withTiming(1.3, { duration: 84 }),
        withTiming(0.95, { duration: 84 }),
        withTiming(1, { duration: 72 }),
      ),
    );
    turn.set(
      withSequence(
        withTiming(-8, { duration: 84 }),
        withTiming(3, { duration: 84 }),
        withTiming(0, { duration: 72 }),
      ),
    );
  }, [bounce, scale, turn]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }, { rotate: `${turn.get()}deg` }],
  }));
  return <Animated.View style={[EMOJI_BOX, style]}>{children}</Animated.View>;
}

/**
 * Reactions (web: elements/Reactions): equal 28 px chips, 18 px emoji box,
 * 13/600 tabular count; yours framed in the accent. The add chip is always
 * shown on touch screens.
 */
function Reactions({
  message,
  selfId,
  serverId,
  onAdd,
}: {
  message: Message;
  selfId?: string;
  serverId?: string;
  onAdd?: (message: Message) => void;
}) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const list = useFields(message, (m) =>
    // a message deleted while its row is still drawn (a bulk delete) has no reactions left
    [...(m.reactions?.entries() ?? [])]
      .filter(([, users]) => users.size > 0)
      .map(([emoji, users]) => ({
        emoji,
        count: users.size,
        mine: !!selfId && users.has(selfId),
      })),
  );
  // who reacted: the sheet stays mounted while it slides out (open false), then goes with the next message
  const [who, setWho] = useState<{ emoji: string; open: boolean } | null>(null);
  // your own reactions' bounces, for this message only (a recycled row must not replay them)
  const [bounces, setBounces] = useState<{
    id: string;
    by: Record<string, number>;
  }>({ id: message.id, by: {} });
  const bounce = bounces.id === message.id ? bounces.by : {};
  const setBounce = (
    next: (b: Record<string, number>) => Record<string, number>,
  ) =>
    setBounces((x) => ({
      id: message.id,
      by: next(x.id === message.id ? x.by : {}),
    }));
  const [whoFor, setWhoFor] = useState(message.id);
  if (whoFor !== message.id) {
    setWhoFor(message.id);
    setWho(null);
  }
  if (!list?.length) return null;
  const rest = fgMix(palette.fg, 0.07);
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8,
        marginTop: 4,
      }}
    >
      {list.map((r) => {
        return (
          <Pressable
            key={r.emoji}
            testID={`reaction-${r.emoji}`}
            accessibilityRole="button"
            accessibilityLabel={`${r.emoji} ${r.count}`}
            accessibilityState={{ selected: r.mine }}
            aria-pressed={r.mine}
            hitSlop={CHIP_SLOP}
            // hold: who reacted (web: the tooltip on hover)
            onLongPress={() => {
              haptics.medium();
              setWho({ emoji: r.emoji, open: true });
            }}
            delayLongPress={MENU_DELAY}
            onPress={() => {
              // add: a tick; remove: a light tap
              if (r.mine) {
                haptics.light();
                void message.unreact(r.emoji);
              } else {
                haptics.selection();
                // your own reaction gives a little bounce (web bounceEmoji)
                setBounce((b) => ({ ...b, [r.emoji]: (b[r.emoji] ?? 0) + 1 }));
                void message.react(r.emoji);
              }
            }}
            style={({ pressed }) => ({
              height: 28,
              borderRadius: radius.row,
              paddingStart: 8,
              paddingEnd: 10,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              borderWidth: 1,
              borderColor: r.mine ? palette.accent : "transparent",
              backgroundColor: pressed
                ? fgMix(palette.fg, 0.12)
                : r.mine
                  ? fgMix(palette.fg, 0.1)
                  : rest,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            })}
          >
            <BouncyEmoji bounce={bounce[r.emoji] ?? 0}>
              <ReactionEmoji emoji={r.emoji} size={18} />
            </BouncyEmoji>
            <View style={{ minWidth: 8, alignItems: "center" }}>
              <RollingCount
                id={`${message.id}:${r.emoji}`}
                value={r.count}
                color={r.mine ? palette.accentText : palette.fg2}
              />
            </View>
          </Pressable>
        );
      })}
      {onAdd ? (
        <Pressable
          testID="reaction-add"
          accessibilityRole="button"
          accessibilityLabel={t`Add reaction`}
          hitSlop={CHIP_SLOP}
          onPress={() => onAdd(message)}
          style={({ pressed }) => ({
            width: 36,
            height: 28,
            borderRadius: radius.row,
            borderWidth: 1,
            borderColor: pressed ? palette.borderStrong : "transparent",
            backgroundColor: pressed ? fgMix(palette.fg, 0.12) : rest,
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <Icon name="smiley" size="menu" color={palette.iconMuted} />
          <AText
            variant="micro"
            weight="bold"
            color={palette.iconMuted}
            style={{ position: "absolute", top: 1, end: 5, lineHeight: 11 }}
            accessibilityElementsHidden
          >
            +
          </AText>
        </Pressable>
      ) : null}
      {who !== null ? (
        <WhoReactedSheet
          key={who.emoji}
          visible={who.open}
          message={message}
          emoji={who.emoji}
          selfId={selfId}
          serverId={serverId}
          onClose={() => setWho((w) => (w ? { ...w, open: false } : w))}
        />
      ) : null}
    </View>
  );
}

/** A picture inside an embed, full screen */
function openImage(image: { url: string; width?: number; height?: number }) {
  openViewer(
    [
      {
        id: image.url,
        url: image.url,
        kind: "image",
        width: image.width,
        height: image.height,
      },
    ],
    0,
  );
}

/** The message travels with each item: the viewer's Report attachment needs it */
type Source = { messageId: string; authorId?: string; serverId?: string };

function viewerItems(files: Attachment[], source: Source): MessageViewerItem[] {
  return files
    .filter((f) => f.url)
    .map((f) => ({
      id: f.id,
      url: f.url!,
      name: f.name,
      kind: f.kind,
      width: f.width,
      height: f.height,
      size: f.size,
      ...source,
    }));
}

function Attachments({
  files: current,
  source,
  message,
  onHold,
}: {
  files: Attachment[];
  source: Source;
  message: Message;
  onHold?: (fileId: string) => void;
}) {
  const { palette } = useTheme();
  // an edit that changes a picture keeps the previous one until the new one is ready (web createSettled)
  const files = useSettled(
    current,
    current.filter((f) => f.kind === "image" && f.url).map((f) => f.url!),
  );
  // Zrzur Shield: pictures from someone who isn't a friend, in DMs (web)
  const shield = useMediaShieldFor(message);
  const { width } = usePaneWidth();
  const reduce = useReduceMotion();
  const max = Math.min(420, width - 12 * 2 - 48 - 8);
  const open = (id: string) => {
    const items = viewerItems(files, source).filter(
      (f) => f.kind === "image" || f.kind === "video",
    );
    openViewer(
      items,
      Math.max(
        0,
        items.findIndex((f) => f.id === id),
      ),
    );
  };
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      {files.map((f) => {
        if ((f.kind === "image" || f.kind === "video") && f.url) {
          // the whole picture in 420 × 420, small ones scaled up to 160 × 120 (web mediaSize.ts)
          const box = fitMessageMedia(f.width, f.height, max);
          return (
            <ShieldedMedia
              key={f.id}
              shield={shield}
              kind={f.kind}
              uri={f.url}
              width={box.width}
              height={box.height}
            >
              <Pressable
                testID={`attachment-${f.id}`}
                accessibilityRole="imagebutton"
                accessibilityLabel={f.name}
                onPress={() => open(f.id)}
                onLongPress={onHold ? () => onHold(f.id) : undefined}
                delayLongPress={MENU_DELAY}
              >
                {f.kind === "image" ? (
                  <Image
                    source={{ uri: f.url }}
                    // a picture already fetched shows at once: no empty box, no fade (web Attachment data-instant)
                    style={{
                      width: box.width,
                      height: box.height,
                      borderRadius: radius.md,
                      backgroundColor: isPictureReady(f.url)
                        ? undefined
                        : palette.field,
                    }}
                    cachePolicy="memory-disk"
                    contentFit="contain"
                    // fades in once loaded (web arrivingPicture, 280 ms)
                    transition={reduce || isPictureReady(f.url) ? null : 280}
                    key={f.url}
                    recyclingKey={f.url}
                    onLoad={() => markPictureReady(f.url)}
                  />
                ) : (
                  <VideoPoster
                    uri={f.url}
                    width={box.width}
                    height={box.height}
                  />
                )}
              </Pressable>
            </ShieldedMedia>
          );
        }
        if (f.textUrl) {
          // a text file (a long message sent as message.txt): its first lines, as the web shows it
          return (
            <TextPreview
              key={f.id}
              id={f.id}
              name={f.name}
              size={f.size}
              bytes={f.bytes}
              url={f.url}
              textUrl={f.textUrl}
              width={max}
              onHold={onHold ? () => onHold(f.id) : undefined}
            />
          );
        }
        if (f.kind === "audio" && f.url) {
          return (
            <View key={f.id} style={{ maxWidth: max }}>
              <AudioAttachment uri={f.url} name={f.name} size={f.size} />
            </View>
          );
        }
        return (
          <Pressable
            key={f.id}
            testID={`attachment-${f.id}`}
            accessibilityRole="link"
            onPress={() => f.url && void openExternal(f.url)}
            onLongPress={onHold ? () => onHold(f.id) : undefined}
            delayLongPress={MENU_DELAY}
            accessibilityLabel={f.name}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingVertical: 8,
              paddingHorizontal: 12,
              // no frame on a phone (web --z-box-border: none)
              borderRadius: radius.lg,
              backgroundColor: pressed ? palette.navSelected : palette.field,
              width: max,
            })}
          >
            <View
              style={{
                width: 36,
                height: 36,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="file" size="xxl" color={palette.iconNeutral} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <AText
                autoDir
                variant="labelTight"
                weight="medium"
                color={palette.fg}
                numberOfLines={1}
              >
                {f.name ?? f.id}
              </AText>
              {f.size ? (
                <AText variant="caption" color={palette.muted}>
                  {f.size}
                </AText>
              ) : null}
            </View>
            <View
              style={{
                width: 36,
                height: 36,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon
                name="download-simple"
                size="lg"
                color={palette.iconMuted}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * "<user> used /command" above a bot's answer (web: InteractionHeader): the
 * same elbow as a reply, the person's 16 px picture and name (tap: profile,
 * hold: their menu), then "used" and the command in the link colour. User
 * and message commands (the Apps menu) are shown without a slash.
 */
function InteractionHeader({
  userId,
  name,
  botId,
  serverId,
  selecting,
}: {
  userId: string;
  name: string;
  botId?: string;
  serverId?: string;
  selecting?: boolean;
}) {
  const { i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const openProfile = useOpenProfile();
  const user = useSolid(
    useCallback(() => client.users.get(userId), [client, userId]),
  );
  const who = useFields(
    user,
    (u) => ({
      name:
        (serverId
          ? client.serverMembers.getByKey({ server: serverId, user: userId })
              ?.nickname
          : undefined) ??
        u.displayName ??
        u.username,
      avatar:
        (serverId
          ? client.serverMembers.getByKey({ server: serverId, user: userId })
              ?.avatarURL
          : undefined) ?? u.avatarURL,
    }),
    [serverId],
  );
  useEffect(() => {
    if (!user) void client.users.fetch(userId).catch(() => undefined);
  }, [client, user, userId]);
  const kind = useInteractionState((s) =>
    serverId
      ? s.commands[serverId]?.commands.find(
          (c) => c.application_id === botId && c.name === name,
        )?.type
      : undefined,
  );
  const command = kind && kind !== "ChatInput" ? name : `/${name}`;
  const shown = who?.name ?? "…";
  return (
    <View
      testID="interaction-header"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 20,
        marginStart: 29,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: 22,
          height: 10,
          borderStartWidth: 2,
          borderTopWidth: 2,
          borderColor: palette.borderStrong,
          borderTopStartRadius: radius.xs,
          marginTop: 8,
          marginEnd: 2,
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shown}
        disabled={selecting}
        onPress={(e) => openProfile(userId, serverId, tapPoint(e))}
        onLongPress={() => openUserMenu(userId, serverId)}
        delayLongPress={300}
        hitSlop={{ top: 12, bottom: 12 }}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          flexShrink: 1,
        }}
      >
        <Avatar url={who?.avatar} name={shown} size={16} />
        <AText
          autoDir
          variant="smallLoose"
          weight="semibold"
          color={palette.fg}
          numberOfLines={1}
          style={{ flexShrink: 1 }}
        >
          {shown}
        </AText>
      </Pressable>
      <AText
        variant="smallLoose"
        color={palette.muted}
        numberOfLines={1}
        style={{ flexShrink: 0 }}
      >
        <Trans>
          used{" "}
          <Text
            style={{
              color: palette.link,
              fontFamily: fontFamily(i18n.locale, "medium"),
              writingDirection: "ltr",
            }}
          >
            {isolate(command)}
          </Text>
        </Trans>
      </AText>
    </View>
  );
}

/**
 * The message a reply answers (web MessageReply): the elbow, a 14 px
 * picture, the name in its role colour ("@" first when the reply pings
 * them), a file mark when it carried files, then its text.
 */
function ReplyPreview({
  id,
  mention,
  onJump,
}: {
  id: string;
  mention?: boolean;
  onJump?: (id: string) => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const reply = useSolid(
    useCallback(() => client.messages.get(id), [client, id]),
  );
  const fields = useFields(reply, (m) => ({
    // the SDK name: masquerade, then the webhook's own name (a webhook has no author), nickname, display name, username
    name: m.username ?? "",
    authorId: m.authorId,
    role: typeof m.roleColour === "string" ? m.roleColour : undefined,
    blocked: m.author?.relationship === "Blocked",
    avatar: m.avatarURL,
    files: m.attachments?.length ?? 0,
    text:
      m.contentPlain?.trim() ||
      (m.poll ? pollSummary(m.poll).split(/\r?\n/)[0] : "") ||
      "",
  }));
  const ink = fields
    ? authorInk(fields.role, undefined, palette.fg2, palette.dark)
    : undefined;
  return (
    <Pressable
      testID={`reply-jump-${id}`}
      accessibilityRole="button"
      onPress={onJump ? () => onJump(id) : undefined}
      hitSlop={{ top: 8, bottom: 8 }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        minHeight: 20,
        marginStart: 29,
      }}
    >
      <View
        style={{
          width: 24,
          height: 10,
          borderStartWidth: 2,
          borderTopWidth: 2,
          borderColor: palette.borderStrong,
          borderTopStartRadius: radius.sm,
          marginTop: 8,
          marginEnd: 4,
        }}
      />
      {fields?.blocked ? (
        <AText
          variant="smallLoose"
          color={palette.fg2}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {t`Blocked user`}
        </AText>
      ) : fields ? (
        <>
          <Avatar url={fields.avatar} name={fields.name} size={14} />
          <AText
            autoDir
            variant="label"
            weight="medium"
            color={ink!.color}
            numberOfLines={1}
            style={[{ flexShrink: 1 }, ink!.effect]}
          >
            {isolate(`${mention ? "@" : ""}${fields.name}`)}
          </AText>
          {fields.files ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                flexShrink: 0,
              }}
            >
              <Icon name="file" size="md" color={palette.fg2} />
              <AText
                variant="smallLoose"
                color={palette.fg2}
                numberOfLines={1}
                style={{ fontStyle: "italic" }}
              >
                {fields.files > 1
                  ? t`Sent multiple attachments`
                  : t`Sent an attachment`}
              </AText>
            </View>
          ) : null}
          {fields.text ? (
            <AText
              autoDir
              variant="smallLoose"
              color={palette.fg2}
              numberOfLines={1}
              style={{ flex: 1 }}
            >
              {fields.text}
            </AText>
          ) : null}
        </>
      ) : (
        <AText
          variant="smallLoose"
          color={palette.muted}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {t`Message not loaded, click to jump`}
        </AText>
      )}
    </Pressable>
  );
}

export type MessageRowProps = {
  id: string;
  tail: boolean;
  selfId?: string;
  serverId?: string;
  onLongPress: (message: Message) => void;
  /** Swipe to reply; off when the person cannot reply here */
  onReply?: (message: Message) => void;
  /** Tap on a reply preview */
  onJump?: (id: string) => void;
  /** Flash it: the message a jump landed on */
  highlighted?: boolean;
  /** Selection mode: a tap selects instead of opening anything */
  selecting?: boolean;
  selected?: boolean;
  onSelect?: (id: string) => void;
  /** The add chip after the reactions (opens the reaction picker) */
  onAddReaction?: (message: Message) => void;
};

/** How long the mark on a message a jump landed on lasts (web zJumpFlash) */
export const JUMP_FLASH_MS = 1600;

/**
 * The flash on the message a jump landed on (web zJumpFlash, 1.6 s,
 * cubic-bezier(.2,0,0,1)): accent 22 % with a 3 px accent bar on the start
 * edge, 14 % at 60 %, then gone. Reduce motion: a still tint while it lasts.
 */
function JumpFlash() {
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  const fade = useSharedValue(reduce ? 0.64 : 1);
  useEffect(() => {
    if (reduce) return;
    const curve = Easing.bezier(0.2, 0, 0, 1);
    fade.set(
      withSequence(
        withTiming(0.64, { duration: JUMP_FLASH_MS * 0.6, easing: curve }),
        withTiming(0, { duration: JUMP_FLASH_MS * 0.4, easing: curve }),
      ),
    );
  }, [fade, reduce]);
  const style = useAnimatedStyle(() => ({ opacity: fade.get() }));
  return (
    <Animated.View
      testID="jump-flash"
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          top: 0,
          bottom: 0,
          start: -2,
          end: 0,
          borderStartWidth: 3,
          borderStartColor: palette.accent,
          backgroundColor: withAlpha(palette.accent, 0.22),
        },
        style,
      ]}
    />
  );
}

/**
 * Pull a row toward the start side to reply (web: swipeToReply.ts). A row
 * that can't be replied to (or while selecting) gets no gesture at all.
 */
function SwipeToReply({
  enabled,
  onReply,
  children,
}: {
  enabled: boolean;
  onReply: () => void;
  children: React.ReactNode;
}) {
  if (!enabled) return <>{children}</>;
  return <ReplyPull onReply={onReply}>{children}</ReplyPull>;
}

function ReplyPull({
  onReply,
  children,
}: {
  onReply: () => void;
  children: React.ReactNode;
}) {
  const { palette } = useTheme();
  const rtl = I18nManager.isRTL;
  // the drawn pull (px toward the start side), the translation where the
  // gesture became active, whether letting go replies, and the arrow's pop
  const offset = useSharedValue(0);
  const startX = useSharedValue(0);
  const armed = useSharedValue(0);
  const pop = useSharedValue(1);
  const accent = palette.accent;
  const field = palette.field;
  const reduce = useReduceMotion();
  // the latest onReply, read when the pull lets go: a new callback each
  // render must not hand the gesture a new config (which re-sends it to native)
  const replyRef = useRef(onReply);
  useEffect(() => {
    replyRef.current = onReply;
  }, [onReply]);
  const reply = useCallback(() => replyRef.current(), []);
  const config = useMemo(() => {
    const buzz = () => haptics.light();
    return {
      // only the reply direction starts it; up and down stay a scroll
      activeOffsetX: (rtl ? [-9999, PULL_START] : [-PULL_START, 9999]) as [
        number,
        number,
      ],
      failOffsetY: [-SCROLL_SLOP, SCROLL_SLOP] as [number, number],
      // the first 24 px from the back-swipe edge (left in English, right in
      // Arabic) belong to the stack's swipe-back; in Arabic the reply pull
      // goes toward that same edge, so the two would fight there
      hitSlop: backEdgeSlop(rtl),
      onActivate: (e: { translationX: number }) => {
        "worklet";
        // from here the row follows the finger 1:1 (no jump by the slop)
        startX.set(e.translationX);
      },
      onUpdate: (e: { translationX: number }) => {
        "worklet";
        const next = rowOffset(pullSince(e.translationX, startX.get(), rtl));
        offset.set(next);
        const now = pullArmed(next) ? 1 : 0;
        if (crossed(!!armed.get(), !!now)) {
          // the decision point: one buzz and a small pop of the arrow
          scheduleOnRN(buzz);
          if (!reduce)
            pop.set(
              withSequence(
                withTiming(1.18, { duration: 90 }),
                withSpring(1, PRESS_SPRING),
              ),
            );
        }
        armed.set(now);
      },
      onDeactivate: (e: { velocityX: number; canceled: boolean }) => {
        "worklet";
        // a pull another gesture took over (a scroll, the system) never replies
        if (armed.get() && !e.canceled) scheduleOnRN(reply);
        armed.set(0);
        // home with the finger's speed; reduce motion: a short ease
        offset.set(settle(0, pullVelocity(e.velocityX, rtl), reduce));
      },
      onFinalize: () => {
        "worklet";
        // after onDeactivate (which already sent the row home), or a touch that never became a pull
        armed.set(0);
      },
    };
  }, [rtl, offset, startX, armed, pop, reply, reduce]);
  const pan = usePanGesture(config);
  // the spring may overshoot home a little: the row never crosses to the other side
  const row = useAnimatedStyle(() => {
    const x = Math.min(PULL_MAX, Math.max(0, offset.get()));
    return { transform: [{ translateX: rtl ? x : -x }] };
  });
  const mark = useAnimatedStyle(() => {
    const grow = arrowProgress(offset.get());
    return {
      opacity: grow,
      // reduce motion: the arrow only fades
      transform: [{ scale: reduce ? 1 : (0.6 + 0.4 * grow) * pop.get() }],
      backgroundColor: armed.get() ? accent : field,
    };
  });
  return (
    <GestureDetector gesture={pan}>
      <View>
        {/* level with the middle of the row: at its top, a tall message (a picture, an embed) had
            the arrow off the screen and the pull showed nothing (owner 2026-12-03) */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            end: 14,
            top: 0,
            bottom: 0,
            justifyContent: "center",
          }}
        >
          <Animated.View
            style={[
              {
                width: 36,
                height: 36,
                borderRadius: radius.full,
                alignItems: "center",
                justifyContent: "center",
              },
              mark,
            ]}
          >
            <Icon name="arrow-bend-up-left" size="lg" color={palette.fg} />
          </Animated.View>
        </View>
        <Animated.View style={row}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

/** The id the bridge to other platforms posts under (web BRIDGE_USER) */
const BRIDGE_USER = "01FHGJ3NPP7XANQQH8C2BE44ZY";
const DAY = 24 * 60 * 60 * 1000;

/** A 16 px mark after the name; a press says what it means (web: the tooltip) */
function MarkIcon({
  name,
  label,
  color,
}: {
  name: IconName;
  label: string;
  color: string;
}) {
  return (
    <Pressable
      accessibilityRole="image"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => showToast(label)}
    >
      <Icon name={name} size="sm" color={color} />
    </Pressable>
  );
}

/**
 * One message, like the web's Message on a phone: 48 px info column with a
 * 36 px avatar at the start of a group, name in the role colour, calendar
 * time, "(edited)", reply preview, text, extra blocks (slots.tsx), files
 * and reactions. Swipe to reply; tap the avatar or name for the profile.
 */
export const MessageRow = memo(function MessageRow({
  id,
  tail,
  selfId,
  serverId,
  onLongPress,
  onReply,
  onJump,
  highlighted,
  selecting,
  selected,
  onSelect,
  onAddReaction,
}: MessageRowProps) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const openProfile = useOpenProfile();
  const cdn = client.configuration?.features?.autumn?.url;
  // Settings → Advanced (web appearance:compact_mode, appearance:name_styles)
  const { compactMode, nameStyles } = useAdvancedPrefs();
  const message = useSolid(
    useCallback(() => client.messages.get(id), [client, id]),
  );
  const f = useFields(message, (m) => ({
    // the SDK name: masquerade, then the webhook's own name (a webhook post has no author, it used to show "…"), nickname, display name, username
    name: m.username ?? "…",
    // a gradient role is drawn in its first colour (web roleInk)
    role: typeof m.roleColour === "string" ? m.roleColour : undefined,
    // their own name style and decoration; a masquerade or webhook wears none
    style: m.masquerade || m.webhook ? undefined : userStyleOf(m.author),
    avatar: m.avatarURL,
    authorId: m.webhook ? undefined : m.authorId,
    bot: !!m.author?.bot || !!m.webhook,
    // a bot under another name says it is a bot first; else the member's role icon (web Message info)
    maskedBot: !!m.masquerade && !!m.author?.bot,
    roleIcon: m.iconRole?.icon
      ? { url: m.iconRole.icon.previewUrl, name: m.iconRole.name }
      : undefined,
    officialBot: !!m.author?.officialBot,
    // the small marks after the name (web Message info), first that applies
    via:
      m.masquerade && !m.webhook && !m.author?.bot && m.authorId !== BRIDGE_USER
        ? (m.member?.nickname ?? m.author?.displayName ?? m.author?.username) ||
          undefined
        : undefined,
    bridged: !!m.masquerade && m.authorId === BRIDGE_USER,
    official: !!m.author?.official,
    privileged: !!m.author?.privileged,
    webhook: !!m.webhook,
    silent: !!m.isSuppressed,
    // only moderators who could lift it see that someone is timed out
    timedOutUntil:
      m.member?.timeout &&
      m.member.timeout.getTime() > Date.now() &&
      m.member.server?.member?.hasPermission(m.member.server, "TimeoutMembers")
        ? m.member.timeout.getTime()
        : undefined,
    newAccount: !!m.authorId && Date.now() - (ulidTime(m.authorId) ?? 0) < DAY,
    newMember:
      !!m.member?.joinedAt && Date.now() - m.member.joinedAt.getTime() < DAY,
    verifiedBot: !!m.author?.verifiedBot,
    pronouns:
      m.masquerade || m.webhook
        ? undefined
        : (m.member?.pronouns ?? m.author?.pronouns) || undefined,
    at: m.createdAt.getTime(),
    edited: !!m.editedAt,
    content: m.content ?? "",
    hideContent: hidesContent(m.content, m.embeds),
    // a forwarded copy: drawn in the Forwarded frame (web ForwardedFrame)
    forwarded: forwardOrigin(m.forwarded),
    channelId: m.channelId,
    system: !!m.systemMessage,
    replies: m.replyIds ?? [],
    // which replied messages this one pings the author of (web: the "@" before their name)
    replyMentions: Object.fromEntries(
      (m.replyIds ?? []).map((r) => [
        r,
        !!m.mentionIds?.includes(client.messages.get(r)?.authorId ?? ""),
      ]),
    ),
    mentioned: m.mentioned,
    // voice notes and audio files are drawn by MessageExtras
    // a bot's answer: "<name> used /command" above it (web InteractionHeader)
    interaction: m.interaction?.name
      ? {
          user: m.interaction.user,
          name: m.interaction.name,
          botId: m.authorId,
        }
      : undefined,
    // files a component block already shows in place are left out (web placedAttachments)
    files: (m.attachments ?? [])
      .filter(
        (a) =>
          !isAudioAttachment(a) && !placedAttachments(m.components).has(a.id),
      )
      .map((a) => {
        const type = a.metadata?.type;
        return {
          id: a.id,
          // an animated picture from its final address (web messagePictureUrl)
          url:
            (type === "Image"
              ? messagePictureUrl(a as PictureFile)
              : a.createFileURL?.()) ?? a.originalUrl,
          name: a.filename,
          kind: (type === "Image"
            ? "image"
            : type === "Video"
              ? "video"
              : type === "Audio"
                ? "audio"
                : "file") as Attachment["kind"],
          width: (a.metadata as { width?: number })?.width,
          height: (a.metadata as { height?: number })?.height,
          size: a.humanReadableSize,
          bytes: a.size,
          // text first: a .txt from a bot or another app may be a plain File (web Attachment)
          textUrl:
            a.metadata &&
            isTextAttachment({
              metadata: a.metadata,
              contentType: a.contentType,
              filename: a.filename,
            })
              ? textFileUrl(a.originalUrl, a.filename)
              : undefined,
        };
      }),
  }));
  if (!message || !f) {
    // deleted: its last look fades out (Appearance → Animations), else nothing
    const last = keptRow(id) as ReactNode;
    return last ? <MessageMotion id={id}>{last}</MessageMotion> : null;
  }
  if (f.system) {
    return (
      <MessageMotion id={id}>
        <SystemLine
          message={message}
          selfId={selfId}
          serverId={serverId}
          onJump={onJump}
        />
      </MessageMotion>
    );
  }

  const edited = f.edited ? t`(edited)` : undefined;
  const authorId = f.authorId;
  // with the tap: a tablet opens the small card beside it
  const profile = authorId
    ? (e?: GestureResponderEvent) =>
        openProfile(authorId, serverId, tapPoint(e), f.channelId)
    : undefined;
  const userMenu = authorId
    ? () => openUserMenu(authorId, serverId, f.channelId)
    : undefined;
  // "Show name styles" off: names in the role colour or the text colour, the plain font, no effect (web nameView plain)
  const nameLook = nameStyles ? f.style : undefined;
  const ink = authorInk(f.role, nameLook, palette.fg, palette.dark);
  // web compact mode: every message as a follow-up (no avatar, no gap), the time and name on its line before the words
  const compact = compactMode;
  const flat = tail || compact;
  const name = (
    <InkName
      under={ink.under}
      gradient={ink.colours}
      autoDir
      variant="label"
      weight="medium"
      color={ink.color}
      numberOfLines={1}
      onPress={selecting ? undefined : profile}
      onLongPress={selecting ? undefined : userMenu}
      style={[
        { flexShrink: 1 },
        nameFontStyle(nameLook?.name_font),
        ink.effect,
      ]}
    >
      {f.name}
    </InkName>
  );
  const mark =
    f.roleIcon && !f.maskedBot ? (
      // the member's role icon after the name (web Message info: a 16 px rounded square)
      <Image
        testID={`message-role-icon-${id}`}
        source={{ uri: f.roleIcon.url }}
        accessibilityLabel={f.roleIcon.name}
        accessibilityIgnoresInvertColors
        cachePolicy="memory-disk"
        key={f.roleIcon.url}
        recyclingKey={f.roleIcon.url}
        style={{ width: 16, height: 16, borderRadius: radius.xs }}
      />
    ) : f.maskedBot ? (
      <BotLabel official={f.officialBot} verified={f.verifiedBot} />
    ) : f.via ? (
      <AText
        testID={`message-via-${id}`}
        variant="caption"
        weight="medium"
        color={palette.muted}
        numberOfLines={1}
        accessibilityLabel={t`Sent by ${f.via}`}
        style={{ flexShrink: 1, maxWidth: 160 }}
      >
        {t`via ${f.via}`}
      </AText>
    ) : f.bridged ? (
      <MarkIcon
        name="link"
        label={t`Message was sent on another platform`}
        color={palette.muted}
      />
    ) : f.official ? (
      <OfficialLabel />
    ) : f.privileged ? (
      <MarkIcon
        name="warning"
        label={t`Official Communication`}
        color={palette.muted}
      />
    ) : f.bot && !f.webhook ? (
      <BotLabel official={f.officialBot} verified={f.verifiedBot} />
    ) : f.webhook ? (
      <MarkIcon name="webhooks-logo" label={t`Webhook`} color={palette.muted} />
    ) : f.silent ? (
      <MarkIcon name="bell-slash" label={t`Silent`} color={palette.muted} />
    ) : f.timedOutUntil ? (
      <MarkIcon
        name="timer"
        label={t`Timed Out until ${new Date(f.timedOutUntil).toLocaleString(i18n.locale)}`}
        color={palette.danger}
      />
    ) : f.newAccount ? (
      <MarkIcon
        name="leaf"
        label={t`New to Zrzur`}
        color={palette.accentText}
      />
    ) : f.newMember ? (
      <MarkIcon
        name="leaf"
        label={t`New to the server`}
        color={palette.accentText}
      />
    ) : null;
  return (
    <MessageMotion id={id}>
      <SwipeToReply
        enabled={!!onReply && !selecting}
        onReply={() => onReply?.(message)}
      >
        <PressableRow
          testID={`message-${id}`}
          // long press: the row lifts with a medium tap, then the message sheet opens
          highlight={palette.navHover}
          onPress={selecting ? () => onSelect?.(id) : undefined}
          onLongPress={
            selecting
              ? undefined
              : () => {
                  clearPressedFile();
                  onLongPress(message);
                }
          }
          delayLongPress={MENU_DELAY}
          accessibilityState={selecting ? { selected: !!selected } : undefined}
          style={{
            paddingVertical: flat ? 1 : 2,
            marginTop: flat ? 0 : 16,
            borderStartWidth: 2,
            borderStartColor: selected
              ? palette.accent
              : f.mentioned
                ? palette.mentionBar
                : "transparent",
            backgroundColor:
              selected || f.mentioned ? palette.mentionBg : "transparent",
            flexDirection: "row",
          }}
        >
          {highlighted ? <JumpFlash /> : null}
          {selecting ? (
            <View
              style={{
                width: 32,
                alignItems: "center",
                paddingTop: tail ? 2 : 8,
              }}
            >
              <View
                testID={`message-select-${id}`}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: radius.full,
                  borderWidth: 2,
                  borderColor: selected ? palette.accent : palette.muted,
                  backgroundColor: selected ? palette.accent : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {selected ? (
                  <Icon name="check" size="sm" color={palette.onAccent} />
                ) : null}
              </View>
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            {f.replies.map((r) => (
              <ReplyPreview
                key={r}
                id={r}
                mention={!!f.replyMentions[r]}
                onJump={selecting ? undefined : onJump}
              />
            ))}
            {f.interaction ? (
              <InteractionHeader
                userId={f.interaction.user}
                name={f.interaction.name}
                botId={f.interaction.botId}
                serverId={serverId}
                selecting={selecting}
              />
            ) : null}
            <View style={{ flexDirection: "row" }}>
              {compact ? (
                // web CompactInfo: 12 px in, the time, the name and its mark, a pencil when edited; the words follow
                <View
                  testID={`message-compact-info-${id}`}
                  style={{
                    flexShrink: 0,
                    maxWidth: "50%",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingStart: 12,
                    paddingEnd: 8,
                    minHeight: 24,
                  }}
                >
                  <AText variant="caption" color={palette.muted}>
                    {clock(new Date(f.at), i18n.locale)}
                  </AText>
                  {name}
                  {mark}
                  {edited ? (
                    <View accessible accessibilityLabel={edited}>
                      <Icon
                        name="pencil-simple"
                        size="md"
                        color={palette.muted}
                      />
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={{ width: 48, alignItems: "flex-start" }}>
                  {tail && edited ? (
                    // a following message shows "(edited)" in the gutter (web Container: 11 px, centred, 24 px line)
                    <AText
                      variant="micro"
                      color={palette.muted}
                      numberOfLines={1}
                      style={{ width: 48, lineHeight: 24, textAlign: "center" }}
                    >
                      {edited}
                    </AText>
                  ) : null}
                  {!tail ? (
                    <Pressable
                      testID={`message-avatar-${id}`}
                      accessibilityRole="button"
                      accessibilityLabel={f.name}
                      onPress={selecting ? () => onSelect?.(id) : profile}
                      onLongPress={selecting ? undefined : userMenu}
                      delayLongPress={300}
                      disabled={!profile && !selecting}
                      // a 44 px tap box around the 36 px avatar; the picture stays where the web draws it
                      style={{ width: 44, height: 44, margin: -4, padding: 4 }}
                    >
                      <Decorated
                        size={36}
                        art={
                          f.style
                            ? decorationUrl(f.style, cdn, false)
                            : undefined
                        }
                      >
                        <Avatar url={f.avatar} name={f.name} size={36} />
                      </Decorated>
                    </Pressable>
                  ) : null}
                </View>
              )}
              <View style={{ flex: 1, paddingEnd: 4 }}>
                {!flat ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      minHeight: 20,
                      flexWrap: "wrap",
                    }}
                  >
                    {name}
                    {mark}
                    {f.pronouns ? (
                      <AText
                        autoDir
                        variant="caption"
                        color={palette.muted}
                        numberOfLines={1}
                        style={{ flexShrink: 1 }}
                      >
                        {`${f.pronouns} ·`}
                      </AText>
                    ) : null}
                    <AText variant="caption" color={palette.muted}>
                      {messageTime(i18n, new Date(f.at))}
                    </AText>
                    {edited ? (
                      <AText variant="caption" color={palette.muted}>
                        {edited}
                      </AText>
                    ) : null}
                  </View>
                ) : null}
                <ForwardedFrame origin={f.forwarded} serverId={serverId}>
                  {f.content && !f.hideContent ? (
                    <MessageContent content={f.content} serverId={serverId} />
                  ) : null}
                  {f.files.length ? (
                    <Attachments
                      files={f.files}
                      message={message}
                      source={{ messageId: id, authorId: f.authorId, serverId }}
                      onHold={
                        selecting
                          ? undefined
                          : (fileId) => {
                              // the sheet's file rows act on the file that was held (web: the right-clicked file)
                              markPressedFile(id, fileId);
                              onLongPress(message);
                            }
                      }
                    />
                  ) : null}
                  <MessageExtras
                    message={message}
                    onOpenLink={openLink}
                    onOpenImage={openImage}
                    onLongPress={
                      selecting ? undefined : () => onLongPress(message)
                    }
                  />
                </ForwardedFrame>
                {/* a bot's buttons and menus under its cards, as on the web (Message.tsx: text,
                  files, embeds, poll, then MessageComponents); they were drawn above the cards */}
                <MessageBlocks
                  message={message}
                  serverId={serverId}
                  selfId={selfId}
                />
                <Reactions
                  message={message}
                  selfId={selfId}
                  serverId={serverId}
                  onAdd={selecting ? undefined : onAddReaction}
                />
                {f.channelId ? (
                  <ThreadChip channelId={f.channelId} messageId={id} />
                ) : null}
              </View>
            </View>
          </View>
        </PressableRow>
      </SwipeToReply>
    </MessageMotion>
  );
});

/**
 * Appearance → Animations, "New and deleted messages" (web Messages:
 * motion.play on arrival and before removal): a message from someone else
 * plays the opening as it arrives at the bottom, a deleted one the closing
 * before its row goes (chat/useHistory marks both).
 */
function MessageMotion({ id, children }: { id: string; children: ReactNode }) {
  // only while the animation editor is in effect does a row hold animation state
  // (the editor rarely changes; when it does, rows remount once)
  const { inEffect } = useMotionStatus();
  return inEffect ? (
    <MovingMessage id={id}>{children}</MovingMessage>
  ) : (
    <>{children}</>
  );
}

function MovingMessage({ id, children }: { id: string; children: ReactNode }) {
  const style = useRowMotion("messages", id);
  // its look, in case it is deleted (the store forgets it at once)
  useEffect(() => keepRow("messages", id, children));
  return <Animated.View style={style}>{children}</Animated.View>;
}
