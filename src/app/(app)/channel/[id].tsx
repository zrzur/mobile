import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { settleReaction } from "@/chat/reactions/settle";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import type { Message } from "@zrzur/sdk/solid";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, I18nManager, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, Keyframe } from "react-native-reanimated";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { hiddenCallLine } from "@/chat/callMessage";
import { BlockedRow } from "@/chat/BlockedRow";
import { IgnoredRow } from "@/chat/IgnoredRow";
import { DeleteRecentSheet } from "@/chat/DeleteRecentSheet";
import { ComposerInfo, type ComposerMode, dismissComposerPanel } from "@/chat/Composer";
import { countNewer } from "@/chat/history";
import { InteractionModalHost, InteractionRow, useInteractionEntries, useInteractions } from "@/chat/interactions";
import { chatKeyboardDismissMode, useChatPin } from "@/chat/keyboardPin";
import { JUMP_FLASH_MS, MessageRow } from "@/chat/MessageRow";
import { LiftedColumn } from "@/chat/LiftedColumn";
import { OutboxRow } from "@/chat/outbox/OutboxRow";
import { extraRows, type ExtraRow } from "@/chat/outbox/rows";
import { visibleEntries } from "@/chat/outbox/rules";
import { useOutbox, useOutboxFlush } from "@/chat/outbox/store";
import { afterSheet, MessageSheet } from "@/chat/MessageSheet";
import { showToast } from "@/ui/kit/toast";
import { RemindSheet } from "@/chat/RemindSheet";
import { RichComposer } from "@/chat/RichComposer";
import { BotStartBar, BotStopped, useBotStopped } from "@/ui/botdm/BotStart";
import { markStarted } from "@/ui/botdm/botLinks";
import { buildRows, type ChatRow, type MessageMeta } from "@/chat/rows";
import { useIgnoredFolding } from "@/client/ignored";
import { BULK_DELETE_MAX, pickAll, splitByAge, toggleSelected, ulidTime } from "@/chat/selection";
import { intlLocale, longDate } from "@/chat/time";
import { prefetchLatest, useHistory } from "@/chat/useHistory";
import { useClient } from "@/client/ClientProvider";
import { createVisibleRows, RowIdProvider, useAppActive, VisibleRowsProvider } from "@/media/hooks";
import { useChannel, useFields, useSelfId } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { HeaderButton, ScreenHeader } from "@/ui/app/parts";
import { hasMemberList, MemberColumn, memberColumn, useMemberColumn } from "@/ui/app/memberColumn";
import { useLayoutKind } from "@/ui/app/useWide";
import { ChannelMenu } from "@/ui/app/ChannelMenu";
import { channelIcon } from "@/ui/app/ServerPanel";
import { AText } from "@/ui/kit/Text";
import { Avatar, presenceColour } from "@/ui/Avatar";
import { useMentionsBadge } from "@/ui/app/PhoneTabs";
import { EmojiPicker, entryReaction } from "@/ui/emoji/EmojiPicker";
import { Icon } from "@/ui/Icon";
import { Button, Divider, IconButton } from "@/ui/kit";
import { AgeGate } from "@/ui/onboarding/AgeGate";
import { EncryptedChatNote } from "@/chat/EncryptedLine";
import { useEncryptedChat } from "@/chat/encryptedChats";
import { RulesGate, useMustAcceptRules } from "@/ui/onboarding/RulesGate";
import { ConfirmDialog } from "@/ui/settings/parts";
import { ChannelHeaderActions } from "@/ui/threads/ChannelHeaderActions";
import { TicketBar } from "@/ui/server/tickets/TicketBar";
import { OfficialBanner } from "@/ui/threads/OfficialBanner";
import { MessageRequestBar } from "@/ui/shield/MessageRequestBar";
import { useIsRequest } from "@/ui/shield/store";
import { startCall } from "@/voice";
import { radius } from "@/theme/tokens";
import { JumpToPresent } from "@/chat/JumpToPresent";
import { FlockDots } from "@/chat/FlockDots";
import { withAlpha } from "@/chat/rich/parts";
import { useNow } from "@/ui/events/useNow";
import { FADE_MS, MOTION_MS, useReduceMotion } from "@/ui/kit/motion";
import { useAppear } from "@/ui/kit/appear";
import { relativeTime } from "@/ui/settings/user/sessions-logic";
import { PaneWidthProvider, usePaneWidth } from "@/ui/kit/usePaneWidth";

/**
 * "New" divider where the reader left off (web: MessageDivider unread): the
 * accent line draws itself out from the word (250 ms; the web takes 360) and
 * the word fades in after 80 ms. Reduce motion: drawn at once.
 */
function UnreadDivider() {
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  return (
    <View testID="unread-divider" style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16, marginHorizontal: 16, marginBottom: 8 }}>
      <Animated.View
        // grows from its end, next to the word (mirrored in Arabic by the row itself)
        entering={reduce ? undefined : lineGrow}
        style={{ flex: 1, height: 1, backgroundColor: palette.accent, transformOrigin: I18nManager.isRTL ? "left" : "right" }}
      />
      <Animated.View entering={reduce ? undefined : FadeIn.delay(80).duration(200)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <FlockDots color={palette.accentText} />
        <AText variant="caption" weight="semibold" color={palette.accentText}>
          <Trans>New</Trans>
        </AText>
      </Animated.View>
    </View>
  );
}

/** web zLineGrow: scaleX 0 → 1, cubic-bezier(.2,0,0,1) (250 ms here, 360 on the web) */
const lineGrow = new Keyframe({
  0: { transform: [{ scaleX: 0 }] },
  100: { transform: [{ scaleX: 1 }], easing: Easing.bezier(0.2, 0, 0, 1) },
}).duration(250);

/** web zDropIn: down from above its own height, 220 ms */
const dropIn = new Keyframe({
  0: { transform: [{ translateY: -44 }], opacity: 0 },
  100: { transform: [{ translateY: 0 }], opacity: 1 },
}).duration(220);

/**
 * The strip under the header that leads to the first unread message (web:
 * bars/NewMessages): "New messages since <how long ago>", a divider, then
 * "Jump to the beginning" with an up arrow; it drops in (220 ms).
 */
function NewMessagesBar({ lastId, onJump, onDismiss }: { lastId: string; onJump: () => void; onDismiss: () => void }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  // "5 minutes ago" keeps up while the bar shows
  const now = useNow();
  const at = ulidTime(lastId);
  const ago = Number.isFinite(at) ? relativeTime(at, now, intlLocale(i18n.locale)) : undefined;
  const line = withAlpha(palette.onAccent, 0.35);
  return (
    <Animated.View
      entering={reduce ? FadeIn.duration(FADE_MS) : dropIn}
      exiting={FadeOut.duration(reduce ? FADE_MS : MOTION_MS.exit)}
      testID="new-messages-bar"
      style={{ position: "absolute", top: 0, start: 0, end: 0, flexDirection: "row", alignItems: "stretch", backgroundColor: palette.accent, zIndex: 2, elevation: 2 }}
    >
      <Pressable
        testID="new-messages-jump"
        accessibilityRole="button"
        onPress={onJump}
        style={({ pressed }) => ({ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingStart: 14, paddingEnd: 12, opacity: pressed ? 0.85 : 1 })}
      >
        <AText variant="small" weight="semibold" color={palette.onAccent} numberOfLines={1} style={{ flex: 1 }}>
          {ago ? t`New messages since ${String(ago)}` : t`New`}
        </AText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingStart: 12, borderStartWidth: 1, borderStartColor: line, alignSelf: "center" }}>
          <AText variant="small" weight="semibold" color={palette.onAccent} numberOfLines={1}>
            {t`Jump to the beginning`}
          </AText>
          <Icon name="caret-up" size="md" color={palette.onAccent} />
        </View>
      </Pressable>
      <IconButton testID="new-messages-dismiss" icon="x" size="md" color={palette.onAccent} label={t`Dismiss`} onPress={onDismiss} />
    </Animated.View>
  );
}

/** Selection mode bar in place of the message box (web: MessageSelectionBar) */
function SelectionBar({ count, full, onAll, onRecent, onCancel, onDelete }: { count: number; full: boolean; onAll: () => void; onRecent: () => void; onCancel: () => void; onDelete: () => void }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  return (
    <View testID="selection-bar" style={{ margin: 12, marginTop: 0, padding: 8, borderRadius: radius.lg, backgroundColor: palette.field, gap: 4 }}>
      {/* count on its own line; long words (de, ru) wrap the buttons instead of pushing Delete off the screen */}
      <AText variant="label" weight="semibold" color={palette.fg} style={{ paddingStart: 4, paddingTop: 4 }} accessibilityLiveRegion="polite">
        <Plural value={count} one="# selected" other="# selected" />
      </AText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 4 }}>
        <Button testID="selection-all" variant="ghost" label={t`Select all`} onPress={onAll} />
        <Button testID="selection-recent" variant="ghost" label={t`Delete recent…`} onPress={onRecent} />
        <Button testID="selection-cancel" variant="ghost" label={t`Cancel`} onPress={onCancel} />
        <Button testID="selection-delete" variant="danger" label={t`Delete`} onPress={onDelete} disabled={count === 0} />
      </View>
      {full ? (
        <AText variant="caption" color={palette.muted} style={{ paddingStart: 4 }}>
          <Trans>Up to {BULK_DELETE_MAX} messages at a time.</Trans>
        </AText>
      ) : null}
    </View>
  );
}

type ListRow = ChatRow | ExtraRow<ReturnType<typeof useInteractionEntries>[number]>;

/** A channel or conversation (web: TextChannel on a phone) */
export default function ChannelScreen() {
  // media and cards size from this pane (an iPad shows the channel list beside it)
  const pane = usePaneWidth();
  // `message` is the app's jump parameter; `jump` is accepted too (older links)
  const { id, message, jump: jumpParam } = useLocalSearchParams<{ id: string; message?: string; jump?: string }>();
  const linked = message || jumpParam || undefined;
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const selfId = useSelfId();
  const channel = useChannel(id);
  // opened before the gateway's Ready (a notification, a link, the last place): ask for the
  // newest messages now; the list takes the answer once the channel is known
  const [asked] = useState(() => {
    if (!channel && !message && id) prefetchLatest(client, id);
    return true;
  });
  void asked;
  // a bot the person stopped: it can't send messages until it is restarted (web)
  const botStopped = useBotStopped(channel);
  // Zrzur Shield: a conversation someone who isn't a friend started (web MessageRequestBar)
  const messageRequest = useIsRequest(channel);
  const head = useFields(channel, (c) => ({
    type: c.type,
    name: c.type === "DirectMessage" ? (c.recipient?.displayName ?? c.recipient?.username ?? "") : c.type === "SavedMessages" ? "" : c.name,
    icon: channelIcon(c),
    // a voice room's own chat: its speaker, not a "#"
    voice: !!c.isVoice,
    presence: c.recipient?.presence,
    canSend: c.type === "SavedMessages" || c.type === "DirectMessage" || c.type === "Group" || c.havePermission("SendMessage"),
    canManage: c.type === "SavedMessages" || c.havePermission("ManageMessages"),
    canReact: c.type === "SavedMessages" || c.type === "DirectMessage" || c.type === "Group" || c.havePermission("React"),
    serverId: c.serverId,
    official: c.type === "DirectMessage" && !!c.recipient?.official,
    // web ChannelHeader: the description's first line after the name, off phones
    topic: c.description?.split("\n").shift()?.trim() || undefined,
    avatar: c.type === "DirectMessage" ? c.recipient?.avatarURL : undefined,
    serverName: c.server?.name,
  }));
  const history = useHistory(channel, linked);
  const { ids, atStart, atEnd, loading, loadingOlder, error, loadOlder, prepareOlder, loadNewer, jumpTo, present } = history;
  const [mode, setMode] = useState<ComposerMode>(null);
  const [sheet, setSheet] = useState<Message | null>(null);
  const [reactTo, setReactTo] = useState<Message | null>(null);
  const [remind, setRemind] = useState<Message | null>(null);
  const [away, setAway] = useState(false);
  const [seen, setSeen] = useState<string>();
  const [highlight, setHighlight] = useState<string>();
  const [selection, setSelection] = useState<{ ids: Set<string>; full: boolean } | null>(null);
  const [confirmBulk, setConfirmBulk] = useState<number | null>(null);
  const [recentOpen, setRecentOpen] = useState(false);
  const [bell, setBell] = useState(false);
  const list = useRef<FlashListRef<ListRow>>(null);
  // the reader is at the very bottom: the list stays there while the keyboard moves it
  const pinned = useRef(true);
  // …frame by frame, on the UI thread, while the keyboard or the "+" panel moves the box
  const pin = useChatPin(list, useSafeAreaInsets().bottom);
  const scrollTarget = useRef<string | undefined>(undefined);
  // which message rows are on screen: media in rows that left it pauses
  const [visibleRows] = useState(createVisibleRows);
  const appActive = useAppActive();
  useOutboxFlush();
  useInteractions(client);
  const outbox = useOutbox(id);
  const interactions = useInteractionEntries(id);

  // where the reader left off: read once, when the unread state is known
  const unreadNow = useSolid(
    useCallback(() => {
      if (!client.channelUnreads.loaded) return null;
      const c = client.channels.get(id);
      return c?.unread ? (client.channelUnreads.get(id)?.lastMessageId ?? "") : "";
    }, [client, id]),
  );
  const [lastRead, setLastRead] = useState<{ id?: string; known: boolean }>({ known: false });
  if (!lastRead.known && unreadNow !== null) setLastRead({ id: unreadNow || undefined, known: true });

  // who is ignored and which of their runs are open: the rows are built again when it changes
  const folding = useIgnoredFolding();
  const rows = useMemo(() => {
    const metas: MessageMeta[] = [];
    for (const mid of ids) {
      const m = client.messages.get(mid);
      if (!m || hiddenCallLine(m)) continue;
      metas.push({
        id: m.id,
        authorId: m.authorId,
        createdAt: m.createdAt.getTime(),
        masquerade: m.masquerade ? `${m.masquerade.name}|${m.masquerade.avatar}` : undefined,
        system: !!m.systemMessage,
        reply: !!m.replyIds?.length,
        interaction: !!m.interaction,
        blocked: m.author?.relationship === "Blocked",
        ignored: !!m.authorId && folding.people.has(m.authorId),
      });
    }
    const built: ListRow[] = buildRows(metas, atStart, lastRead.id && ids.length && ids[ids.length - 1] > lastRead.id ? lastRead.id : undefined, folding.shown);
    if (!atEnd) return built;
    // messages on their way and the bots' private answers come after the newest
    const last = metas[metas.length - 1];
    const pending = visibleEntries(outbox, new Set(ids));
    return [...built, ...extraRows(pending, interactions, last ? { authorId: last.authorId, at: last.createdAt } : undefined, selfId)];
  }, [folding, ids, atStart, atEnd, client, lastRead.id, outbox, interactions, selfId]);

  // the first frames after opening (the cached page, then the fresh one): the list settles at its
  // true end, so every row on screen is drawn at once (see ChatPin.settleAtEnd)
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  useEffect(() => {
    if (!atEnd || !pinned.current || Date.now() - openedAt.current > 3000) return;
    const frame = requestAnimationFrame(() => pin.settleAtEnd());
    return () => cancelAnimationFrame(frame);
  }, [rows, atEnd, pin]);

  // mark as read while the newest messages are on screen
  const lastId = ids[ids.length - 1];
  // only while the app is in front: a locked screen or the app switcher keeps the socket open, but nobody reads
  useEffect(() => {
    if (channel && lastId && !away && atEnd && appActive) void channel.ack(lastId).catch(() => {});
  }, [channel, lastId, away, atEnd, appActive]);

  // land on the message a link or jump asked for, then let the mark fade
  const landed = history.landed;
  useEffect(() => {
    if (landed) scrollTarget.current = landed;
  }, [landed]);
  useEffect(() => {
    const target = scrollTarget.current;
    if (!target) return;
    const index = rows.findIndex((r) => r.kind === "message" && r.id === target);
    if (index < 0) return;
    scrollTarget.current = undefined;
    requestAnimationFrame(() => list.current?.scrollToIndex({ index, viewPosition: 0.4, animated: false }));
  }, [rows]);
  const [landedShown, setLandedShown] = useState<string>();
  if (landed && landed !== landedShown) {
    setLandedShown(landed);
    setHighlight(landed);
  }
  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => setHighlight(undefined), JUMP_FLASH_MS);
    return () => clearTimeout(timer);
  }, [highlight]);

  // the rows through a ref: `jump` goes to every row, and must not change with each new message
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  });
  const jump = useCallback(
    async (target: string) => {
      const landing = await jumpTo(target);
      if (!landing) return;
      scrollTarget.current = landing;
      setHighlight(landing);
      // already loaded: the rows don't change, so scroll now
      const index = rowsRef.current.findIndex((r) => r.kind === "message" && r.id === landing);
      if (index >= 0) {
        scrollTarget.current = undefined;
        list.current?.scrollToIndex({ index, viewPosition: 0.4, animated: true });
      }
    },
    [jumpTo],
  );

  // Up in an empty box (a hardware keyboard): edit your last message, as on the web
  const editLast = useCallback(() => {
    for (let i = ids.length - 1; i >= 0; i--) {
      const m = client.messages.get(ids[i]);
      if (!m || m.authorId !== selfId || m.systemMessage || !m.content) continue;
      setMode({ kind: "edit", message: m });
      const index = rowsRef.current.findIndex((r) => r.kind === "message" && r.id === m.id);
      if (index >= 0) requestAnimationFrame(() => list.current?.scrollToIndex({ index, viewPosition: 0.8, animated: true }));
      return;
    }
  }, [ids, client, selfId]);

  const toPresent = useCallback(async () => {
    if (!atEnd) await present();
    requestAnimationFrame(() => list.current?.scrollToEnd({ animated: true }));
  }, [atEnd, present]);

  const canSend = !!head?.canSend;
  // end-to-end encrypted (26.5): the phone can neither read nor write there yet
  const encrypted = useEncryptedChat(id);
  const canReact = !!head?.canReact;
  const mustAcceptRules = useMustAcceptRules(head?.serverId || undefined);
  const callable = head?.type === "DirectMessage" || head?.type === "Group";
  // web ChannelHeader: under 360 px the video call moves into the More sheet, so the name keeps its room
  const screen = useWindowDimensions();
  const narrow = screen.width < 360;
  // web TextChannel: the member list is a column beside the chat on a desktop-wide window (its
  // header button turns it off and on, kept), and lies over the chat on demand on a tablet
  const layoutKind = useLayoutKind();
  const columnOn = useMemberColumn();
  const [membersOver, setMembersOver] = useState(false);
  const members = layoutKind !== "phone" && hasMemberList(head?.type);
  const membersShown = members && (layoutKind === "desktop" ? columnOn : membersOver);
  const onLongPress = useCallback((m: Message) => setSheet(m), []);
  const onReply = useCallback((m: Message) => setMode({ kind: "reply", message: m, mention: true }), []);
  const onSelect = useCallback((mid: string) => setSelection((s) => (s ? toggleSelected(s.ids, mid) : s)), []);

  const title = head?.type === "SavedMessages" ? t`Saved notes` : (head?.name ?? "");
  // mentions in other channels, shown on the back arrow (this channel's own are read here)
  const mentionsAll = useMentionsBadge();
  const mentionsHere = useFields(channel, (c) => c.mentions?.size ?? 0) ?? 0;
  const mentionsElsewhere = Math.max(0, mentionsAll - mentionsHere);
  // a small phone: the short word, the long one wrapped to two lines and made the box twice as tall (German, Russian)
  const placeholder = screen.width < 380 ? t`Message` : head?.type === "SavedMessages" ? t`Save to your notes` : t`Message ${head ? head.name : ""}`;
  const unseen = away ? countNewer(ids, seen) : 0;
  const selecting = !!selection;
  // the "New messages" strip over the top of the list (not while jump-to-present shows)
  const showNewBar = !!lastRead.id && !selecting && !(away || !atEnd);
  // bars and buttons over the list come and go by the kit's rules
  const appear = useAppear();

  const extraData = useMemo(() => ({ highlight, selection, selecting }), [highlight, selection, selecting]);
  // the newest row on screen means at the bottom, whatever the last scroll event said: a long
  // message lays out in steps, and the list reaches the end without another scroll event
  const rowCount = useRef(0);
  useEffect(() => {
    rowCount.current = rows.length;
  }, [rows.length]);
  const settleCheck = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const checkAtBottom = useCallback(() => {
    clearTimeout(settleCheck.current);
    settleCheck.current = setTimeout(() => {
      const l = list.current;
      if (!l || !rowCount.current) return;
      const { endIndex } = l.computeVisibleIndices();
      if (endIndex >= rowCount.current - 1) {
        pinned.current = true;
        setAway(false);
      }
    }, 150);
  }, []);
  useEffect(() => () => clearTimeout(settleCheck.current), []);

  const bulk = selection && confirmBulk ? splitByAge([...selection.ids], confirmBulk) : { deletable: [] as string[], tooOld: [] as string[] };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
        <PaneWidthProvider width={pane.width}>
        {/* no keyboard-avoiding view: the composer keeps the keyboard's space itself, frame by frame */}
        <View style={{ flex: 1 }}>
          <ScreenHeader back backBadge={layoutKind === "phone" ? mentionsElsewhere : undefined}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/channel-details/[id]", params: { id } })}
              style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}
            >
              {/* web HeaderIcon: a phone shows the back arrow alone, no type glyph before the name; wider layouts keep it */}
              {head && head.type === "TextChannel" && layoutKind !== "phone" ? <Icon name={head.icon} size="menu" color={palette.iconMuted} /> : null}
              {/* a small phone leaves the name its room: no picture (it cut the name to "sara…") */}
              {layoutKind === "phone" && head?.type === "DirectMessage" && screen.width >= 360 ? (
                <Avatar url={head.avatar} name={title} size={32} presence={(head.presence ?? "Invisible") as never} ring={palette.frame} />
              ) : null}
              {layoutKind === "phone" ? (
                // a phone (Discord's phone app): the name and a chevron (the details are a tap away), the topic or server under it
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                    {head?.voice ? <View style={{ marginEnd: 4 }}><Icon name={head.icon} size="sm" color={palette.iconMuted} /></View> : null}
                    <AText autoDir variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flexShrink: 1 }} testID="chat-title">
                      {head?.type === "TextChannel" && !head.voice ? `# ${title}` : title}
                    </AText>
                    <Icon name="caret-right" size="sm" color={palette.iconMuted} />
                  </View>
                  {head?.topic || head?.serverName ? (
                    <AText autoDir variant="caption" color={palette.muted} numberOfLines={1} testID="chat-subtitle">
                      {head.topic ?? head.serverName}
                    </AText>
                  ) : null}
                </View>
              ) : (
              <AText autoDir variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flexShrink: head?.topic ? 0 : 1, maxWidth: "70%" }} testID="chat-title">
                {title}
              </AText>
              )}
              {head?.topic && layoutKind !== "phone" ? (
                <>
                  {/* web Divider: a 1 × 24 hairline between the name and the topic */}
                  <View aria-hidden style={{ width: 1, height: 24, marginHorizontal: 4, backgroundColor: palette.borderSubtle }} />
                  <AText autoDir variant="label" color={palette.muted} numberOfLines={1} style={{ flex: 1 }}>
                    {head.topic}
                  </AText>
                </>
              ) : null}
              {head?.type === "DirectMessage" && layoutKind !== "phone" ? (
                // web: the presence mark after the name (a ring while offline)
                <View
                  aria-hidden
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: radius.xs,
                    borderWidth: 1.5,
                    borderColor: presenceColour(palette, head.presence ?? "Invisible"),
                    backgroundColor: head.presence && head.presence !== "Invisible" ? presenceColour(palette, head.presence) : "transparent",
                  }}
                />
              ) : null}
            </Pressable>
            {callable && channel ? (
              <>
                <HeaderButton testID="header-call" icon="phone" label={t`Start a call`} onPress={() => startCall(channel)} />
                {narrow ? null : <HeaderButton testID="header-video-call" icon="video-camera" label={t`Start a video call`} onPress={() => startCall(channel, true)} />}
              </>
            ) : null}
            <ChannelHeaderActions
              channelId={id}
              wide={layoutKind !== "phone"}
              searchField={layoutKind === "desktop"}
              members={
                members ? (
                  <HeaderButton
                    testID="header-members"
                    icon="users"
                    label={t`Member list`}
                    active={membersShown}
                    onPress={() => (layoutKind === "desktop" ? memberColumn.toggle() : setMembersOver((v) => !v))}
                  />
                ) : null
              }
              onNotifications={head && head.type !== "SavedMessages" ? () => afterSheet(() => setBell(true)) : undefined}
              videoCall={callable && channel && narrow ? () => afterSheet(() => startCall(channel, true)) : undefined}
            />
          </ScreenHeader>
          {/* the chat and, on a wide screen, the member list beside it (web Content: main + sidebar) */}
          {/* clipped at the header: the chat column is lifted by a transform while the keyboard or the
              "+" panel moves (chat/keyboardPin: the layout changes only at the ends of the move) */}
          <View style={{ flex: 1, flexDirection: "row", overflow: "hidden" }}>
          {/* media and cards size from the chat column, not the window (usePaneWidth) */}
          <LiftedColumn lift={pin.columnLift} rest={pin.lift} onLayout={pane.onLayout}>
          <TicketBar channelId={id} />
          <AgeGate channelId={id}>

          <VisibleRowsProvider rows={visibleRows}>
          {/* clipped at its top edge: a card scrolled up went over the New messages bar */}
          <View style={{ flex: 1, overflow: "hidden" }}>
            {loading && ids.length === 0 ? (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                <ActivityIndicator color={palette.accent} />
              </View>
            ) : error && ids.length === 0 ? (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
                <AText variant="label" color={palette.muted}>
                  {t`Couldn't load messages.`}
                </AText>
                <Pressable accessibilityRole="button" onPress={() => void history.reload()} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12 }}>
                  <AText variant="label" weight="semibold" color={palette.accentText}>
                    {t`Try again`}
                  </AText>
                </Pressable>
              </View>
            ) : (
              <FlashList
                ref={list}
                testID="message-list"
                data={rows}
                extraData={extraData}
                onViewableItemsChanged={({ viewableItems }) =>
                  visibleRows.set(viewableItems.flatMap((v) => (v.item && v.item.kind === "message" ? [v.item.id] : [])))
                }
                keyExtractor={(row) => (row.kind === "message" ? row.id : row.kind === "date" || row.kind === "outbox" || row.kind === "interaction" || row.kind === "blocked" || row.kind === "ignored" ? row.key : row.kind)}
                getItemType={(row) => (row.kind === "message" ? (row.tail ? "tail" : "head") : row.kind)}
                onLoad={() => {
                  if (pin.settleAtEnd()) {
                    // it opened at the newest messages: the first scroll events (from the top, before the
                    // jump) said "far away", and the jump itself sends none, so Jump to present stayed up
                    pinned.current = true;
                    setAway(false);
                  }
                  // the jump to the newest rows reports no visible rows: ask again, or
                  // posters and voice lengths in the rows on screen never start
                  setTimeout(() => list.current?.recomputeViewableItems(), 250);
                }}
                onLayout={(e) => {
                  pin.onListHeight(e.nativeEvent.layout.height);
                  pin.attach();
                  // the list's height changed (the box grew, a bar came): keep the newest in view
                  if (pinned.current && atEnd) list.current?.scrollToEnd({ animated: false });
                }}
                onContentSizeChange={(w, h) => {
                  pin.onContentSizeChange(w, h);
                  if (atEnd) checkAtBottom();
                  if (pinned.current && atEnd) {
                    // the newest row grew (a reaction, a picture, a card): stay at the bottom with it,
                    // as Discord does; it was left half under the composer
                    requestAnimationFrame(() => {
                      // no glide while the channel is still opening
                      list.current?.scrollToEnd({ animated: Date.now() - openedAt.current > 1500 });
                      list.current?.recomputeViewableItems();
                    });
                  }
                }}
                onScrollBeginDrag={() => {
                  dismissComposerPanel();
                  pin.onScrollBeginDrag();
                  prepareOlder();
                }}
                onScrollEndDrag={pin.onScrollEndDrag}
                maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: atEnd ? 0.2 : undefined }}
                // older pages are asked for three screens before the edge (and read ahead), so a
                // scroll up meets messages, not an empty end that fills all at once (Discord)
                onStartReached={loadOlder}
                onStartReachedThreshold={3}
                // rows drawn a screen ahead: a quick fling shows messages, not blank space
                drawDistance={Math.round(screen.height)}
                onEndReached={atEnd ? undefined : loadNewer}
                onEndReachedThreshold={2}
                contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8 }}
                onScroll={(e) => {
                  const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
                  const gap = contentSize.height - contentOffset.y - layoutMeasurement.height;
                  pinned.current = gap < 48;
                  pin.setPinned(gap < 48 && atEnd);
                  const far = gap > 600;
                  if (far !== away) {
                    setAway(far);
                    if (far) setSeen(ids[ids.length - 1]);
                  }
                }}
                scrollEventThrottle={100}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={chatKeyboardDismissMode}
                renderItem={({ item }) => {
                  if (item.kind === "start") {
                    return (
                      // web ConversationStart: margin 32 16 24 (the list pads 12), gap 4, no title for your notes
                      <View style={{ marginTop: 32, marginBottom: 24, marginHorizontal: 4, gap: 4 }}>
                        {head?.type === "SavedMessages" ? null : (
                          // a heading keeps the interface's side (with the Arabic line under it); its letters keep their own direction
                          <AText autoDir autoAlign={false} variant="title" weight="bold" color={palette.header}>
                            {title}
                          </AText>
                        )}
                        <AText variant="bodyLoose" color={palette.fg2}>
                          {head?.type === "SavedMessages" ? t`This is the start of your notes.` : t`This is the start of your conversation.`}
                        </AText>
                      </View>
                    );
                  }
                  if (item.kind === "blocked") return <BlockedRow count={item.count} />;
                  if (item.kind === "ignored") return <IgnoredRow count={item.count} ids={item.ids} shown={item.shown} />;
                  if (item.kind === "unread") return <UnreadDivider />;
                  if (item.kind === "outbox") return channel ? <OutboxRow entry={item.entry} channel={channel} tail={item.tail} /> : null;
                  if (item.kind === "interaction") return <InteractionRow entry={item.entry} serverId={head?.serverId || undefined} />;
                  if (item.kind === "date") {
                    return (
                      <View style={{ marginTop: 16, marginHorizontal: 16, marginBottom: 8 }}>
                        <Divider label={longDate(new Date(item.at), i18n.locale)} />
                      </View>
                    );
                  }
                  return (
                    <RowIdProvider id={item.id}>
                    <MessageRow
                      id={item.id}
                      tail={item.tail}
                      selfId={selfId}
                      serverId={head?.serverId}
                      onLongPress={onLongPress}
                      onReply={canSend ? onReply : undefined}
                      onJump={jump}
                      highlighted={highlight === item.id}
                      selecting={selecting}
                      selected={selection?.ids.has(item.id)}
                      onSelect={onSelect}
                      onAddReaction={canReact ? setReactTo : undefined}
                    />
                    </RowIdProvider>
                  );
                }}
              />
            )}
            {/* over the top of the list, not above it: coming and going it never moves the rows
                (hidden while the jump-to-present button shows, web: main:has([data-jump-to-present])) */}
            {showNewBar ? <NewMessagesBar lastId={lastRead.id!} onJump={() => void jump(lastRead.id!)} onDismiss={() => setLastRead({ known: true })} /> : null}
            {loadingOlder ? (
              // older messages on their way: a small spinner over the top of the list (Discord),
              // not a placeholder inside it that would move the rows when the page lands
              <Animated.View
                entering={appear.entering}
                exiting={appear.exiting}
                testID="history-older"
                pointerEvents="none"
                accessibilityLabel={t`Loading older messages`}
                style={{ position: "absolute", top: showNewBar ? 54 : 10, alignSelf: "center", width: 36, height: 36, borderRadius: radius.full, backgroundColor: palette.field, borderWidth: 1, borderColor: palette.popoverBorder, alignItems: "center", justifyContent: "center" }}
              >
                <ActivityIndicator size="small" color={palette.accent} />
              </Animated.View>
            ) : null}
            {away || !atEnd ? (
              <Animated.View entering={appear.entering} exiting={appear.exiting} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
                <JumpToPresent unseen={unseen} onPress={() => void toPresent()} />
              </Animated.View>
            ) : null}
          </View>
          </VisibleRowsProvider>

          {selection ? (
            <Animated.View entering={appear.entering} exiting={appear.exiting}>
            <SelectionBar
              count={selection.ids.size}
              full={selection.full}
              onAll={() => setSelection(pickAll(ids, Date.now()))}
              onRecent={() => setRecentOpen(true)}
              onCancel={() => setSelection(null)}
              onDelete={() => setConfirmBulk(Date.now())}
            />
            </Animated.View>
          ) : (
            <>
              {channel && messageRequest && !head?.official ? <MessageRequestBar channel={channel} /> : null}
              {head?.official ? null : <ComposerInfo channel={channel} onToast={showToast} />}
              {channel && !messageRequest ? <BotStartBar channel={channel} onStart={() => void toPresent()} /> : null}
              {channel && head?.official ? (
                <OfficialBanner channel={channel} />
              ) : channel && head?.serverId && mustAcceptRules ? (
                <RulesGate serverId={head.serverId} />
              ) : channel && botStopped ? (
                <BotStopped channel={channel} />
              ) : channel && encrypted ? (
                <EncryptedChatNote />
              ) : channel ? (
                <RichComposer
                  key={mode?.kind === "edit" ? `edit-${mode.message.id}` : `compose-${id}`}
                  channel={channel}
                  placeholder={placeholder}
                  mode={mode}
                  onClearMode={() => setMode(null)}
                  onEditLast={editLast}
                  pin={pin}
                  onToggleMention={() => setMode((m) => (m?.kind === "reply" ? { ...m, mention: !m.mention } : m))}
                  onToast={showToast}
                  onSent={() => {
                    markStarted(id);
                    setLastRead({ known: true });
                    pinned.current = true;
                    pin.setPinned(true);
                    void toPresent();
                  }}
                />
              ) : null}
            </>
          )}
          </AgeGate>
          </LiftedColumn>
          {membersShown ? <MemberColumn channelId={id} serverId={head?.serverId || undefined} overlay={layoutKind !== "desktop"} /> : null}
          </View>
        </View>

        <MessageSheet
          message={sheet}
          selfId={selfId}
          onClose={() => setSheet(null)}
          onReply={(m) => canSend && setMode({ kind: "reply", message: m, mention: true })}
          onEdit={(m) => setMode({ kind: "edit", message: m })}
          onReactMore={(m) => afterSheet(() => setReactTo(m))}
          onForward={(m) => router.push({ pathname: "/forward/[messageId]", params: { messageId: m.id, channel: m.channelId } })}
          onRemind={(m) => afterSheet(() => setRemind(m))}
          onMarkUnread={(m) => {
            m.ack(true, false, true);
            setLastRead({ id: m.id, known: true });
          }}
          onSelect={(m) => setSelection({ ids: new Set([m.id]), full: false })}
          onToast={showToast}
        />
        <EmojiPicker
          visible={!!reactTo}
          testID="reaction-picker"
          onClose={() => setReactTo(null)}
          onPick={(entry) => {
            const target = reactTo;
            setReactTo(null);
            if (target) settleReaction(target.react(entryReaction(entry)));
          }}
        />
        {remind ? <RemindSheet message={remind} onClose={() => setRemind(null)} onToast={showToast} /> : null}
        {recentOpen && channel ? (
          <DeleteRecentSheet
            channel={channel}
            onClose={() => setRecentOpen(false)}
            onDone={() => {
              setRecentOpen(false);
              setSelection(null);
            }}
          />
        ) : null}
        {confirmBulk && selection && channel ? (
          <ConfirmDialog
            visible
            title={t`Delete selected messages`}
            confirm={t`Delete`}
            disabled={bulk.deletable.length === 0}
            onClose={() => setConfirmBulk(null)}
            onConfirm={async () => {
              await channel.deleteMessages(bulk.deletable);
              setSelection(null);
            }}
          >
            <AText variant="body" color={palette.fg2}>
              <Plural
                value={bulk.deletable.length}
                one="# message will be deleted for everyone. This cannot be undone."
                other="# messages will be deleted for everyone. This cannot be undone."
              />
            </AText>
            {bulk.tooOld.length ? (
              <AText variant="label" color={palette.muted}>
                <Plural
                  value={bulk.tooOld.length}
                  one="# message is older than 7 days and stays; delete it on its own."
                  other="# messages are older than 7 days and stay; delete them one by one."
                />
              </AText>
            ) : null}
          </ConfirmDialog>
        ) : null}
        {bell ? <ChannelMenu channelId={id} visible startPage="level" onClose={() => setBell(false)} /> : null}
        <InteractionModalHost channelId={id} />
        </PaneWidthProvider>
    </SafeAreaView>
    </GestureHandlerRootView>
  );
}
