import { useLingui } from "@lingui/react/macro";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import type { Channel, User } from "@zrzur/sdk/solid";
import { useFocusEffect, usePathname } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { listTime } from "@/chat/time";
import { useClient } from "@/client/ClientProvider";
import { useChannel, useConversationIds, useFields, useSelfId } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { useNotificationStore } from "@/notifications/hooks";
import { muteActive } from "@/notifications/levels";
import { foldText } from "@/ui/find/fold";
import { FirstScreen, useFirstRun } from "@/ui/home/FirstScreen";
import { Decorated, StyledName } from "@/ui/designs/parts";
import { decorationUrl, userStyleOf } from "@/ui/designs/style";
import { useCdn } from "@/ui/invite/media";
import { Icon } from "@/ui/kit";
import { MessageRequestsGroup } from "@/ui/shield/MessageRequestsGroup";
import { noteDirectMessages, useRequestIds } from "@/ui/shield/store";

import { Avatar } from "../Avatar";
import { AText } from "../kit/Text";
import { MENU_DELAY } from "../kit/ContextMenu";
import { PressableRow, PressScale } from "../kit/Press";
import { usePullRefresh } from "../kit/PullRefresh";
import { useScrollToTop } from "../kit/scrollToTop";
import { SkeletonRows } from "../kit/Skeleton";
import { closeSwipeRows, type SwipeAction, swipeA11y, SwipeRow } from "../kit/SwipeRow";
import { ChannelMenu } from "./ChannelMenu";
import { lastOpened, useLastOpened } from "./lastServer";
import { routeChannelId } from "@/ui/server/routeChannel";
import { SearchField, ToolButton } from "./parts";
import { statusLine } from "@/ui/profile/logic";
import { openFromMenu } from "./openFromMenu";
import { requestPreview } from "./previewQueue";
import { keyboardScrollProps } from "@/ui/kit/keyboard";
import { customStatusEmoji, StatusText } from "@/ui/profile/StatusText";
import { radius } from "@/theme/tokens";
import { haptics } from "@/ui/kit/haptics";

/**
 * Arabic-aware match text (web: arabicFold foldText): case, accents,
 * tashkeel, tatweel, alef and ya forms, ta marbuta, Arabic-Indic digits and
 * invisible marks folded. Kept under this name for the screens that use it.
 */
export const foldSearch = foldText;

/** A conversation's name: the person's for a DM, the group's own otherwise */
export function conversationName(c: Channel) {
  return c.type === "DirectMessage" ? (c.recipient?.displayName ?? c.recipient?.username ?? "") : c.name;
}

const OnlineFriend = memo(function OnlineFriend({ user }: { user: User }) {
  const { palette } = useTheme();
  const fields = useFields(user, (u) => ({ name: u.displayName ?? u.username, url: u.avatarURL, presence: u.presence }));
  if (!fields) return null;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={fields.name}
      scale={0.97}
      onPress={() =>
        void user
          .openDM()
          .then((dm) => openFromMenu({ pathname: "/channel/[id]", params: { id: dm.id } }))
          .catch(() => haptics.error())
      }
      style={({ pressed }) => ({
        // 8 px inside the tile: the name never touches the tile's edge
        width: 76,
        alignItems: "center",
        gap: 6,
        paddingTop: 12,
        paddingHorizontal: 6,
        paddingBottom: 8,
        borderRadius: radius.lg,
        backgroundColor: pressed ? palette.navSelected : palette.field,
      })}
    >
      <Avatar url={fields.url} name={fields.name} size={44} presence={fields.presence as never} />
      <AText autoDir variant="caption" color={palette.fg2} numberOfLines={1}>
        {fields.name}
      </AText>
    </PressScale>
  );
});

/**
 * Marks an official account next to its name (web OfficialLabel, BadgeTag):
 * 20 px, the surface fill and border, 12/600
 */
export function OfficialLabel() {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={t`Official`}
      style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 20, paddingHorizontal: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: palette.tonalBorder, backgroundColor: palette.tonal, flexShrink: 0 }}
    >
      <Icon name="shield-check" size="xs" color={palette.fg} />
      <AText variant="caption" weight="semibold" color={palette.fg} maxFontSizeMultiplier={1.2}>
        {t`Official`}
      </AText>
    </View>
  );
}

/** A conversation's mention count: 20 px, 6 px sides, 11/700 (web HomeSidebarPhone Unread) */
function ConversationCount({ count }: { count: number }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  return (
    <View
      accessibilityLabel={t`${count} unread`}
      style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radius.full, backgroundColor: palette.mentionBadge, alignItems: "center", justifyContent: "center" }}
    >
      <AText variant="micro" weight="bold" color={palette.onAccent} maxFontSizeMultiplier={1.2}>
        {count > 99 ? "99+" : String(count)}
      </AText>
    </View>
  );
}

const ConversationRow = memo(function ConversationRow({ id, selfId, active, onMenu }: { id: string; selfId?: string; active?: boolean; onMenu: (id: string, page?: "mute" | "close") => void }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const channel = useChannel(id);
  const store = useNotificationStore();
  const cdn = useCdn();
  // only this row's mute, and the day for the time label: the store's
  // minute tick re-renders a row when one of them changes, not every row
  // every minute
  const muted = useSolid(useCallback(() => muteActive(store.options().channel_mutes[id], store.now()), [store, id]));
  const today = useSolid(
    useCallback(() => {
      const d = new Date(store.now());
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }, [store]),
  );
  const fields = useFields(channel, (c) => {
    const last = c.lastMessage;
    const plain = last?.contentPlain?.trim();
    const text = plain || (last?.attachments?.length ? t`Sent an attachment` : "");
    const user = c.recipient;
    return {
      dm: c.type === "DirectMessage",
      closable: c.type === "DirectMessage" || c.type === "Group",
      name: conversationName(c),
      icon: c.type === "DirectMessage" ? user?.avatarURL : c.iconURL,
      presence: user?.presence,
      // official accounts are the system, not people: no online dot (web HomeSidebarPhone)
      official: c.type === "DirectMessage" && !!user?.official,
      style: c.type === "DirectMessage" && user ? userStyleOf(user) : undefined,
      // web Entry: the custom status (emoji and text) while they are online, "Focus" in focus mode; nothing else
      status: user ? statusLine(user.statusEmoji, user.statusMessage((p) => (p === "Focus" ? t`Focus` : p))) : "",
      statusCustom: user ? customStatusEmoji(user.statusEmoji) : undefined,
      members: c.recipientIds?.size ?? 0,
      preview: text ? (last?.authorId === selfId ? t`You: ${text}` : text) : "",
      time: (c.lastMessageAt ?? c.createdAt).getTime(),
      unread: c.unread,
      mentions: c.mentions?.size ?? 0,
    };
  }, [selfId, i18n.locale]);
  // a row on screen with a last message the store does not have: ask for it (once)
  const client = useClient();
  const live = useSolid(client.ready);
  const needsPreview = !!fields && !fields.preview && !!channel?.lastMessageId;
  useEffect(() => {
    if (live && needsPreview && channel) requestPreview(channel as never);
  }, [live, needsPreview, channel]);
  if (!fields) return null;
  // web Entry: the last message, else a person's status line (no "Online" / "Offline" words), else a group's size
  const secondLine =
    fields.preview ||
    (fields.dm
      ? fields.status
      : fields.members === 1
        ? t`${fields.members} member`
        : t`${fields.members} members`);
  const strong = fields.unread;
  // swipe actions: the same work as the conversation's menu (ChannelMenu)
  const markRead: SwipeAction | undefined =
    fields.unread || fields.mentions > 0
      ? { key: "read", label: t`Mark as read`, icon: "check-circle", color: palette.accent, ink: palette.onAccent, onPress: () => void channel?.ack(), testID: `conversation-swipe-read-${id}` }
      : undefined;
  const closeAction: SwipeAction[] = fields.closable
    ? [
        {
          key: "close",
          label: fields.dm ? t`Close` : t`Leave`,
          icon: fields.dm ? "x-circle" : "sign-out",
          color: palette.dangerFill,
          ink: palette.onAccent,
          onPress: () => onMenu(id, "close"),
          testID: `conversation-swipe-close-${id}`,
        },
      ]
    : [];
  const trailing: SwipeAction[] = [
    ...closeAction,
    muted
      ? { key: "unmute", label: t`Unmute`, icon: "bell", color: palette.tonal, ink: palette.fg, onPress: () => store.setChannelMute(id, null), testID: `conversation-swipe-unmute-${id}` }
      : { key: "mute", label: t`Mute`, icon: "bell-slash", color: palette.tonal, ink: palette.fg, onPress: () => onMenu(id, "mute"), testID: `conversation-swipe-mute-${id}` },
  ];
  const leading = markRead ? [markRead] : [];
  return (
    // keyed by id: a recycled list cell never comes back with its buttons open
    <SwipeRow key={id} start={leading} end={trailing} fullStart={!!markRead}>
    <PressableRow
      testID={`conversation-${id}`}
      accessibilityRole="button"
      accessibilityLabel={fields.name}
      highlight={palette.field}
      accessibilityState={{ selected: !!active }}
      onPress={() => {
        lastOpened.set("home", id);
        openFromMenu({ pathname: "/channel/[id]", params: { id } });
      }}
      // web ChannelContextMenu: a long press lifts the row and opens the conversation's menu
      onLongPress={() => onMenu(id)}
      delayLongPress={MENU_DELAY}
      {...swipeA11y([...leading, ...trailing], [{ name: "longpress" }], (name) => name === "longpress" && onMenu(id))}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 62,
        marginHorizontal: 8,
        paddingVertical: 9,
        paddingHorizontal: 8,
        borderRadius: radius.lg,
        // the conversation opened last stays marked (web data-active: the raised fill)
        backgroundColor: active ? palette.field : "transparent",
      }}
    >
      {fields.dm ? (
        // the person's avatar decoration round the picture (web AvatarDecoration)
        <Decorated size={44} art={fields.style ? decorationUrl(fields.style, cdn, false) : undefined}>
          <Avatar url={fields.icon} name={fields.name} size={44} presence={fields.official ? undefined : ((fields.presence ?? "Invisible") as never)} ring={active ? palette.field : undefined} />
        </Decorated>
      ) : (
        <Avatar url={fields.icon} name={fields.name} size={44} square />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {fields.dm ? (
            // the name in the person's own font and colour (web nameStyle)
            <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View style={{ flexShrink: 1, minWidth: 0 }}>
                {/* web Name: 16/600 unless their font sets a weight */}
                <StyledName text={fields.name} style={fields.style} variant="bodyLarge" weight="semibold" color={palette.fg} dark={palette.dark} />
              </View>
              {fields.official ? <OfficialLabel /> : null}
            </View>
          ) : (
            <AText autoDir variant="bodyLarge" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
              {fields.name}
            </AText>
          )}
          <AText variant="caption" color={palette.muted}>
            {listTime(i18n, new Date(fields.time), new Date(today))}
          </AText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 20 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <StatusText custom={!fields.preview && fields.dm ? fields.statusCustom : undefined} autoDir autoAlign variant="label" color={strong ? palette.fg : palette.muted} numberOfLines={1}>
              {secondLine}
            </StatusText>
          </View>
          {fields.unread ? (
            fields.mentions > 0 ? (
              <ConversationCount count={fields.mentions} />
            ) : (
              <View accessibilityLabel={t`Unread`} style={{ width: 10, height: 10, borderRadius: radius.full, backgroundColor: palette.mentionBadge }} />
            )
          ) : null}
        </View>
      </View>
    </PressableRow>
    </SwipeRow>
  );
});

/** Friends online now, first twelve */
function useOnlineFriends() {
  const client = useClient();
  const ids = useSolid(
    useCallback(
      () =>
        client.users
          .filter((u) => u.relationship === "Friend" && u.online)
          .slice(0, 12)
          .map((u) => u.id)
          .join(","),
      [client],
    ),
  );
  return useMemo(() => (ids ? ids.split(",").map((id) => client.users.get(id)!).filter(Boolean) : []), [ids, client]);
}

/** The Messages list on the menu side (web: HomeSidebarPhone) */
export function ConversationList({ onAddFriend, onCreateGroup }: { onAddFriend: () => void; onCreateGroup: () => void }) {
  // a row's swipe buttons close when the list is left (they were still open on the way back)
  useFocusEffect(useCallback(() => () => closeSwipeRows(), []));
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const selfId = useSelfId();
  const ids = useConversationIds();
  const online = useOnlineFriends();
  const [query, setQuery] = useState("");
  const [menuFor, setMenuFor] = useState<{ id: string; page?: "mute" | "close" }>();
  const openMenu = useCallback((id: string, page?: "mute" | "close") => setMenuFor({ id, page }), []);
  const list = useRef<FlashListRef<string>>(null);
  // the conversation opened last from this list
  // the conversation on screen (an iPad shows it beside the list), else the one opened last from here
  const pathname = usePathname();
  const lastHome = useLastOpened("home");
  const opened = routeChannelId(pathname) ?? lastHome;
  useScrollToTop("messages", list);
  const ready = useSolid(useCallback(() => client.ready(), [client]));
  const firstRun = useFirstRun();
  // pull to refresh: fetch the conversation list again (a new group or DM shows up)
  const pull = usePullRefresh(async () => {
    const before = client.channels.size;
    const dms = await client.api.get("/users/dms");
    for (const c of dms) client.channels.getOrCreate(c._id, c);
    // the SDK drops the message request marks: Zrzur Shield reads them here
    noteDirectMessages(client, dms as unknown[]);
    return client.channels.size !== before;
  });

  // Zrzur Shield: requests wait in their own group above the conversations
  const requests = useRequestIds(ids);
  const requestKey = [...requests].join(",");
  const matched = useMemo(() => {
    const q = foldSearch(query.trim());
    if (!q) return ids;
    return ids.filter((id) => {
      const c = client.channels.get(id);
      return c ? foldSearch(conversationName(c)).includes(q) : false;
    });
  }, [ids, query, client]);
  const [shown, requestIds] = useMemo(() => {
    const waiting = new Set(requestKey ? requestKey.split(",") : []);
    return [matched.filter((id) => !waiting.has(id)), matched.filter((id) => waiting.has(id))];
  }, [matched, requestKey]);

  const header = (
    <View>
      {/* web HomeSidebarPhone Title: the title alone, 16 px above and at the sides */}
      <AText variant="title" weight="bold" color={palette.header} accessibilityRole="header" style={{ paddingTop: 16, paddingHorizontal: 16 }}>
        {t`Messages`}
      </AText>
      {/* web: 36 px search and tools, 12/16 padding; each keeps a 44 px tap box */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 16 }}>
        <SearchField compact value={query} onChange={setQuery} placeholder={t`Search conversations`} testID="search-conversations" />
        <ToolButton icon="user-plus" label={t`Add friend`} onPress={onAddFriend} testID="conversations-add-friend" />
        <ToolButton icon="plus" label={t`Create a new group`} onPress={onCreateGroup} primary testID="conversations-new-group" />
      </View>
      {!query && firstRun ? <FirstScreen onAddFriend={onAddFriend} /> : null}
      {!query && online.length > 0 ? (
        <>
          <AText variant="smallLoose" weight="semibold" color={palette.muted} style={{ paddingVertical: 6, paddingHorizontal: 16 }}>
            {t`Online now`}
          </AText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingBottom: 10 }}>
            {online.map((user) => (
              <OnlineFriend key={user.id} user={user} />
            ))}
          </ScrollView>
        </>
      ) : null}
      <MessageRequestsGroup count={requestIds.length}>
        {requestIds.map((id) => (
          <ConversationRow key={id} id={id} selfId={selfId} active={id === opened} onMenu={openMenu} />
        ))}
      </MessageRequestsGroup>
      <AText variant="smallLoose" weight="semibold" color={palette.muted} style={{ paddingVertical: 6, paddingHorizontal: 16 }}>
        {t`Conversations`}
      </AText>
      {/* not while the list is still coming: the placeholders below say that */}
      {shown.length === 0 && requestIds.length === 0 && !(firstRun && !query) && (ready || query) ? (
        <AText variant="labelLoose" color={palette.muted} style={{ paddingVertical: 4, paddingHorizontal: 16 }}>
          {query
            ? t`No conversation matches your search.`
            : t`Your conversations will appear here. Start a group or find a friend to begin.`}
        </AText>
      ) : null}
    </View>
  );

  return (
    <>
      <FlashList
        ref={list}
        testID="conversation-list"
        data={shown}
        keyExtractor={(id) => id}
        renderItem={({ item }) => <ConversationRow id={item} selfId={selfId} active={item === opened} onMenu={openMenu} />}
        extraData={opened}
        ListHeaderComponent={header}
        ListEmptyComponent={!ready ? <SkeletonRows count={8} testID="conversation-list-loading" /> : null}
        contentContainerStyle={{ paddingBottom: 96 }}
        {...keyboardScrollProps}
        refreshControl={pull.control}
        onScroll={pull.onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={closeSwipeRows}
      />
      {menuFor ? <ChannelMenu key={`${menuFor.id}:${menuFor.page ?? "main"}`} channelId={menuFor.id} startPage={menuFor.page} visible onClose={() => setMenuFor(undefined)} /> : null}
    </>
  );
}
