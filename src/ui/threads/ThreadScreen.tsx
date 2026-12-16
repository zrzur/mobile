import { useLingui } from "@lingui/react/macro";
import { settleReaction } from "@/chat/reactions/settle";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import type { Message } from "@zrzur/sdk/solid";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { Divider } from "@/ui/kit";
import { hiddenCallLine } from "@/chat/callMessage";
import { ChatToast } from "@/chat/ChatOverlays";
import { BlockedRow } from "@/chat/BlockedRow";
import { IgnoredRow } from "@/chat/IgnoredRow";
import { ComposerInfo, type ComposerMode, dismissComposerPanel } from "@/chat/Composer";
import { countNewer } from "@/chat/history";
import { InteractionModalHost, InteractionRow, useInteractionEntries, useInteractions } from "@/chat/interactions";
import { JUMP_FLASH_MS, MessageRow } from "@/chat/MessageRow";
import { OutboxRow } from "@/chat/outbox/OutboxRow";
import { type ExtraRow, extraRows } from "@/chat/outbox/rows";
import { visibleEntries } from "@/chat/outbox/rules";
import { useOutbox, useOutboxFlush } from "@/chat/outbox/store";
import { chatKeyboardDismissMode, useChatPin } from "@/chat/keyboardPin";
import { afterSheet, MessageSheet } from "@/chat/MessageSheet";
import { showToast } from "@/chat/overlays";
import { RichComposer } from "@/chat/RichComposer";
import { buildRows, type ChatRow, type MessageMeta } from "@/chat/rows";
import { useIgnoredFolding } from "@/client/ignored";
import { longDate } from "@/chat/time";
import { useClient } from "@/client/ClientProvider";
import { useHistory } from "@/chat/useHistory";
import { useChannel, useFields, useSelfId } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { ScreenHeader } from "@/ui/app/parts";
import { AText } from "@/ui/kit/Text";
import { EmojiPicker, entryReaction } from "@/ui/emoji/EmojiPicker";
import { TextButton } from "@/ui/search/parts";
import { Icon } from "@/ui/Icon";
import { ChannelHeaderActions } from "@/ui/threads/ChannelHeaderActions";

import { writeAccess } from "./threadAccess";
import { radius } from "@/theme/tokens";
import { JumpToPresent } from "@/chat/JumpToPresent";
import { PaneWidthProvider, usePaneWidth } from "@/ui/kit/usePaneWidth";

/** The quiet line under the messages of an archived, locked or read-only thread (web: ThreadNotice) */
function ThreadNotice({ children }: { children: string }) {
  const { palette } = useTheme();
  return (
    <View testID="thread-notice" accessibilityRole="text" style={{ flexDirection: "row", alignItems: "center", gap: 8, margin: 12, padding: 12, borderRadius: radius.lg, backgroundColor: palette.field }}>
      <Icon name="chat-circle" size="lg" color={palette.fg2} />
      <AText variant="label" color={palette.fg2} style={{ flex: 1 }}>
        {children}
      </AText>
    </View>
  );
}

/**
 * A thread or forum post as its own chat screen (web: TextChannel for a
 * thread): the messages, a composer when one may write, and the notices for
 * archived, locked and switched-off threads.
 */
type ListRow = ChatRow | ExtraRow<ReturnType<typeof useInteractionEntries>[number]>;

export function ThreadScreen({ id, jump }: { id: string; jump?: string }) {
  // media and cards size from this pane (an iPad shows the channel list beside it)
  const pane = usePaneWidth();
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const selfId = useSelfId();
  const channel = useChannel(id);
  const head = useFields(channel, (c) => ({
    name: c.name ?? "",
    parentName: c.parent?.name ?? "",
    parentId: c.parentId,
    serverId: c.serverId || undefined,
    forum: !!c.parent?.isForum,
    archived: !!c.thread?.archived,
    locked: !!c.thread?.locked,
    moderator: c.havePermission("ManageMessages"),
    access: writeAccess(c),
  }));
  // the page around a searched or pinned message (loaded when it is not), older and
  // newer pages on demand, and what the closed gateway missed after a reconnect
  const history = useHistory(channel, jump);
  const { ids, loading, atStart, atEnd, error, loadOlder, loadNewer, present } = history;
  const [mode, setMode] = useState<ComposerMode>(null);
  const [sheet, setSheet] = useState<Message | null>(null);
  const [away, setAway] = useState(false);
  const [seen, setSeen] = useState<string>();
  const [highlight, setHighlight] = useState<string>();
  const list = useRef<FlashListRef<ListRow>>(null);
  const pinned = useRef(true);
  // the newest message stays on the box frame by frame while the keyboard or the "+" panel moves it
  const pin = useChatPin(list, useSafeAreaInsets().bottom);
  useOutboxFlush();
  useInteractions(client);
  const outbox = useOutbox(id);
  const interactions = useInteractionEntries(id);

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
    const built: ListRow[] = buildRows(metas, atStart, undefined, folding.shown);
    if (!atEnd) return built;
    const last = metas[metas.length - 1];
    return [...built, ...extraRows(visibleEntries(outbox, new Set(ids)), interactions, last ? { authorId: last.authorId, at: last.createdAt } : undefined, selfId)];
  }, [folding, ids, atStart, atEnd, client, outbox, interactions, selfId]);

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
  useEffect(() => {
    if (channel && lastId && !away && atEnd) void channel.ack(lastId).catch(() => {});
  }, [channel, lastId, away, atEnd]);

  // a search result or a pin: the history loads the page around it; scroll there and mark it
  const landed = history.landed;
  const jumped = useRef<string | null>(null);
  useEffect(() => {
    const target = landed;
    if (!target || jumped.current === target) return;
    const index = rows.findIndex((row) => row.kind === "message" && row.id === target);
    if (index < 0) return;
    jumped.current = target;
    requestAnimationFrame(() => list.current?.scrollToIndex({ index, animated: false, viewPosition: 0.5 }));
  }, [landed, rows]);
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
  const toPresent = useCallback(async () => {
    if (!atEnd) await present();
    pinned.current = true;
    pin.setPinned(true);
    requestAnimationFrame(() => list.current?.scrollToEnd({ animated: true }));
  }, [atEnd, present, pin]);
  const unseen = away ? countNewer(ids, seen) : 0;

  const onLongPress = useCallback((m: Message) => setSheet(m), []);
  const onReply = useCallback((m: Message) => setMode({ kind: "reply", message: m, mention: true }), []);
  const [reactTo, setReactTo] = useState<Message | null>(null);
  // Up in an empty box (a hardware keyboard): edit your last message, as on the web
  const editLast = useCallback(() => {
    for (let i = ids.length - 1; i >= 0; i--) {
      const m = client.messages.get(ids[i]);
      if (!m || m.authorId !== selfId || m.systemMessage || !m.content) continue;
      setMode({ kind: "edit", message: m });
      return;
    }
  }, [ids, client, selfId]);

  const canWrite = !!head && head.access === "allowed" && (!head.locked || head.moderator);
  let notice: string | null = null;
  if (head) {
    if (head.locked && !head.moderator) notice = t`This thread is locked. Only moderators can write.`;
    else if (head.access === "switched-off") notice = head.forum ? t`Forums are off in this server. This post can only be read.` : t`Threads are off in this server. This thread can only be read.`;
    else if (head.access === "no-permission") notice = t`You can't write in this thread.`;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]} onLayout={pane.onLayout}>
        <PaneWidthProvider width={pane.width}>
      {/* no keyboard-avoiding view: the composer keeps the keyboard's space itself, frame by frame */}
      <View style={{ flex: 1 }}>
        <ScreenHeader back>
          <Pressable
            testID="thread-title"
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/channel-details/[id]", params: { id } })}
            style={{ flex: 1, minHeight: 44, justifyContent: "center" }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name={head?.locked ? "lock-simple" : "chat-circle"} size="menu" color={palette.iconMuted} />
              <AText autoDir variant="bodyLargeTight" weight="semibold" color={palette.header} numberOfLines={1} style={{ flexShrink: 1 }}>
                {head?.name ?? ""}
              </AText>
            </View>
            {head?.parentName ? (
              <AText autoDir variant="caption" color={palette.muted} numberOfLines={1}>
                {`${head.forum ? "" : "#"}${head.parentName}`}
              </AText>
            ) : null}
          </Pressable>
          <ChannelHeaderActions channelId={id} />
        </ScreenHeader>

        <View style={{ flex: 1 }}>
          {loading && ids.length === 0 ? (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              <ActivityIndicator color={palette.accent} />
            </View>
          ) : error && ids.length === 0 ? (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
              <AText variant="label" color={palette.muted}>
                {t`Couldn't load messages.`}
              </AText>
              <TextButton label={t`Try again`} onPress={() => history.reload()} />
            </View>
          ) : (
            <FlashList
              ref={list}
              testID="thread-message-list"
              data={rows}
              extraData={highlight}
              keyExtractor={(row) => (row.kind === "message" ? row.id : row.kind === "date" || row.kind === "outbox" || row.kind === "interaction" || row.kind === "blocked" || row.kind === "ignored" ? row.key : row.kind)}
              getItemType={(row) => (row.kind === "message" ? (row.tail ? "tail" : "head") : row.kind)}
              maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: atEnd ? 0.2 : undefined }}
              onStartReached={loadOlder}
              onStartReachedThreshold={0.5}
              onEndReached={atEnd ? undefined : loadNewer}
              onEndReachedThreshold={0.5}
              onLoad={pin.settleAtEnd}
              onLayout={(e) => {
                pin.onListHeight(e.nativeEvent.layout.height);
                pin.attach();
                // the list's height changed (the box grew, a notice came): keep the newest in view
                if (pinned.current && atEnd) list.current?.scrollToEnd({ animated: false });
              }}
              onContentSizeChange={pin.onContentSizeChange}
              onScrollBeginDrag={() => {
                dismissComposerPanel();
                pin.onScrollBeginDrag();
              }}
              onScrollEndDrag={pin.onScrollEndDrag}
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
                    <View style={{ paddingVertical: 24, gap: 8 }}>
                      <Icon name="chat-circle" size="hero" color={palette.iconMuted} />
                      <AText variant="title" weight="bold" color={palette.header}>
                        {head?.name ?? ""}
                      </AText>
                    </View>
                  );
                }
                if (item.kind === "date") {
                  return (
                    <View style={{ marginTop: 16, marginHorizontal: 16, marginBottom: 8 }}>
                      <Divider label={longDate(new Date(item.at), i18n.locale)} />
                    </View>
                  );
                }
                if (item.kind === "blocked") return <BlockedRow count={item.count} />;
                if (item.kind === "ignored") return <IgnoredRow count={item.count} ids={item.ids} shown={item.shown} />;
                if (item.kind === "outbox") return channel ? <OutboxRow entry={item.entry} channel={channel} tail={item.tail} /> : null;
                if (item.kind === "interaction") return <InteractionRow entry={item.entry} serverId={head?.serverId} />;
                if (item.kind !== "message") return null;
                return (
                  <MessageRow
                    id={item.id}
                    tail={item.tail}
                    selfId={selfId}
                    serverId={head?.serverId}
                    onLongPress={onLongPress}
                    onReply={canWrite ? onReply : undefined}
                    onAddReaction={canWrite ? setReactTo : undefined}
                    highlighted={highlight === item.id}
                  />
                );
              }}
            />
          )}
          {away || !atEnd ? <JumpToPresent unseen={unseen} onPress={() => void toPresent()} testID="thread-jump-to-present" /> : null}
          <ChatToast />
        </View>

        <ComposerInfo channel={channel} onToast={showToast} />
        {head?.archived && !head.locked && head.access === "allowed" ? <ThreadNotice>{t`This thread is archived. A new message reopens it.`}</ThreadNotice> : null}
        {channel && canWrite ? (
          <RichComposer
            key={mode?.kind === "edit" ? `edit-${mode.message.id}` : "compose"}
            channel={channel}
            placeholder={t`Message ${head ? head.name : ""}`}
            mode={mode}
            onClearMode={() => setMode(null)}
            onEditLast={editLast}
            pin={pin}
            onSent={() => void toPresent()}
          />
        ) : notice ? (
          <ThreadNotice>{notice}</ThreadNotice>
        ) : null}
      </View>

      <MessageSheet
        message={sheet}
        selfId={selfId}
        onClose={() => setSheet(null)}
        onReply={(m) => setMode({ kind: "reply", message: m, mention: true })}
        onEdit={(m) => setMode({ kind: "edit", message: m })}
        onReactMore={(m) => afterSheet(() => setReactTo(m))}
        onToast={showToast}
      />
      <InteractionModalHost channelId={id} />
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
      </PaneWidthProvider>
    </SafeAreaView>
  );
}
