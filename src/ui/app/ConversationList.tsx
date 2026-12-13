import { useLingui } from "@lingui/react/macro";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import type { Channel } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { useFocusEffect, usePathname } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { View } from "react-native";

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
import { PressableRow } from "../kit/Press";
import { usePullRefresh } from "../kit/PullRefresh";
import { useScrollToTop } from "../kit/scrollToTop";
import { SkeletonRows } from "../kit/Skeleton";
import { closeSwipeRows, type SwipeAction, swipeA11y, SwipeRow } from "../kit/SwipeRow";
import { ChannelMenu } from "./ChannelMenu";
import { lastOpened, useLastOpened } from "./lastServer";
import { routeChannelId } from "@/ui/server/routeChannel";
import { SearchField, ToolButton } from "./parts";
import { Button } from "../kit/Button";
import { statusLine } from "@/ui/profile/logic";
import { openFromMenu } from "./openFromMenu";
import { requestPreview } from "./previewQueue";
import { keyboardScrollProps } from "@/ui/kit/keyboard";
import { customStatusEmoji, StatusText } from "@/ui/profile/StatusText";
import { radius } from "@/theme/tokens";
import { type Activity, activityStore, attachActivities, ownPicture, shownActivities } from "@/ui/profile/activity";

import { type ConversationEntry, type ConversationGroup, groupConversations } from "./conversationGroups";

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

/** Keeps a component in step with everyone's activities (gateway events) */
function useActivityVersion() {
  const client = useClient();
  useEffect(() => attachActivities(client), [client]);
  return useSyncExternalStore(activityStore.subscribe, activityStore.version, activityStore.version);
}

/** The main thing a person is doing now, only while they are seen online (as the profile shows it) */
export function leadActivity(person: { id: string; online?: boolean; presence?: string } | undefined): Activity | undefined {
  if (!person || !person.online || person.presence === "Invisible") return undefined;
  return shownActivities(activityStore.get(person.id))[0];
}

/** A DM's person, as leadActivity reads them */
function personOf(c: Channel | undefined) {
  const u = c?.type === "DirectMessage" ? c.recipient : undefined;
  return u ? { id: u.id, online: !!u.online, presence: u.status?.presence as string | undefined } : undefined;
}

/** "Playing", "Listening" … (the profile's words) */
function useActivityKind() {
  const { t } = useLingui();
  return (activity: Activity) => {
    switch (activity.type) {
      case "Listening":
        return t({ message: "Listening", context: "activity" });
      case "Watching":
        return t({ message: "Watching", context: "activity" });
      case "Streaming":
        return t({ message: "Streaming", context: "activity" });
      case "Competing":
        return t({ message: "Competing", context: "activity" });
      case "Using":
        return t({ message: "Using", context: "activity" });
      default:
        return t({ message: "Playing", context: "activity" });
    }
  };
}

/** The game's picture at the row's end (only from Zrzur's own servers, as on the profile) */
function ActivityPicture({ activity }: { activity: Activity }) {
  const client = useClient();
  const [failed, setFailed] = useState<string>();
  const features = client.configuration?.features as { january?: { enabled?: boolean; url?: string }; autumn?: { url?: string } } | undefined;
  const hosts = [features?.january?.enabled ? features.january.url : undefined, features?.autumn?.url];
  const src = ownPicture(activity.large_image, hosts) ?? ownPicture(activity.small_image, hosts);
  if (!src || failed === src) return null;
  return (
    <Image
      testID="conversation-activity-art"
      source={{ uri: src }}
      contentFit="cover"
      accessibilityIgnoresInvertColors
      onError={() => setFailed(src)}
      style={{ width: 40, height: 40, borderRadius: radius.sm, flexShrink: 0 }}
    />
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
  // what the person is doing now (a DM only): merged into their row, not a card of its own
  useActivityVersion();
  const kind = useActivityKind();
  const person = useFields(channel, (c) => ({ who: personOf(c) }));
  const activity = leadActivity(person?.who);
  if (!fields) return null;
  const doing = activity ? `${kind(activity)} ${activity.name}` : "";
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
  const time = listTime(i18n, new Date(fields.time), new Date(today));
  // a screen reader hears the whole row, not the name alone: the badges inside
  // a button are not read on their own
  const count = fields.mentions;
  const spoken = [
    fields.name,
    doing,
    count > 0 ? t`${count} unread` : fields.unread ? t`Unread` : "",
    secondLine,
    time,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    // keyed by id: a recycled list cell never comes back with its buttons open
    <SwipeRow key={id} start={leading} end={trailing} fullStart={!!markRead}>
    <PressableRow
      testID={`conversation-${id}`}
      accessibilityRole="button"
      accessibilityLabel={spoken}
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
            {time}
          </AText>
        </View>
        {/* nothing on the second line (no message, no status): the activity takes its place */}
        {secondLine || fields.unread || !activity ? (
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
        ) : null}
        {activity ? (
          // the game under the name, the picture at the row's end (web: activity on the friend, not a card)
          <View testID={`conversation-activity-${id}`} style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 18 }}>
            <Icon name="game-controller" size="sm" color={palette.accentText} />
            <AText autoDir variant="caption" weight="semibold" color={palette.accentText} numberOfLines={1} style={{ flexShrink: 1 }}>
              {doing}
            </AText>
          </View>
        ) : null}
      </View>
      {activity ? <ActivityPicture activity={activity} /> : null}
    </PressableRow>
    </SwipeRow>
  );
});

/** Older conversations folded behind one button (44 px, says what it does and how many) */
function OlderToggle({ count, open, onPress }: { count: number; open: boolean; onPress: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const label = open ? t`Hide older conversations` : t`Show older conversations (${count})`;
  return (
    <PressableRow
      testID="conversations-older"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: open }}
      highlight={palette.field}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, marginHorizontal: 8, marginTop: 8, paddingHorizontal: 8, borderRadius: radius.lg }}
    >
      <Icon name={open ? "caret-up" : "caret-down"} size="md" color={palette.muted} />
      <AText variant="label" weight="semibold" color={palette.fg2}>
        {label}
      </AText>
    </PressableRow>
  );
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
  const [query, setQuery] = useState("");
  const [showOlder, setShowOlder] = useState(false);
  const activityVersion = useActivityVersion();
  const [menuFor, setMenuFor] = useState<{ id: string; page?: "mute" | "close" }>();
  const openMenu = useCallback((id: string, page?: "mute" | "close") => setMenuFor({ id, page }), []);
  const list = useRef<FlashListRef<ConversationEntry>>(null);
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

  // what the groups need from each conversation; read reactively, kept as one
  // string so the list only regroups when a conversation moves between groups
  const factsKey = useSolid(
    useCallback(() => {
      void activityVersion;
      return shown
        .map((id) => {
          const c = client.channels.get(id);
          const unread = !!c?.unread || (c?.mentions?.size ?? 0) > 0;
          const active = !!leadActivity(personOf(c));
          const at = (c?.lastMessageAt ?? c?.createdAt)?.getTime() ?? 0;
          return `${id}|${unread ? 1 : 0}|${active ? 1 : 0}|${at}`;
        })
        .join(",");
    }, [client, shown, activityVersion]),
  );
  // today, to the minute: a conversation slips into "older" after 30 days
  const store = useNotificationStore();
  const now = useSolid(useCallback(() => store.now(), [store]));
  const entries = useMemo<ConversationEntry[]>(() => {
    // a search shows every match in one list: the groups are for browsing
    if (query.trim()) return shown.map((id) => ({ kind: "row", key: id, id }));
    const facts = factsKey
      ? factsKey.split(",").map((part) => {
          const [id, unread, active, at] = part.split("|");
          return { id, unread: unread === "1", active: active === "1", at: Number(at) };
        })
      : [];
    return groupConversations(facts, now, showOlder);
  }, [factsKey, now, showOlder, query, shown]);
  const groupTitle = (group: ConversationGroup) =>
    group === "unread" ? t`Unread` : group === "active" ? t`Active now` : group === "recent" ? t`Past 30 days` : t`Earlier`;

  const header = (
    <View>
      {/* the title, and "Add friend" in words beside it: what the button does, not only an icon */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 12, paddingStart: 16, paddingEnd: 12 }}>
        <AText variant="title" weight="bold" color={palette.header} accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
          {t`Messages`}
        </AText>
        <Button label={t`Add friend`} icon="user-plus" variant="tonal" size="md" onPress={onAddFriend} testID="conversations-add-friend" />
      </View>
      {/* the search first and wide; a new group beside it (44 px tap boxes) */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 16 }}>
        <SearchField value={query} onChange={setQuery} placeholder={t`Search conversations`} testID="search-conversations" />
        <ToolButton icon="plus" label={t`Create a new group`} onPress={onCreateGroup} primary testID="conversations-new-group" />
      </View>
      {!query && firstRun ? <FirstScreen onAddFriend={onAddFriend} /> : null}
      <MessageRequestsGroup count={requestIds.length}>
        {requestIds.map((id) => (
          <ConversationRow key={id} id={id} selfId={selfId} active={id === opened} onMenu={openMenu} />
        ))}
      </MessageRequestsGroup>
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
        data={entries}
        keyExtractor={(entry) => entry.key}
        getItemType={(entry) => entry.kind}
        renderItem={({ item }) =>
          item.kind === "row" ? (
            <ConversationRow id={item.id} selfId={selfId} active={item.id === opened} onMenu={openMenu} />
          ) : item.kind === "label" ? (
            <AText testID={`conversations-group-${item.group}`} variant="smallLoose" weight="semibold" color={palette.muted} accessibilityRole="header" style={{ paddingTop: 12, paddingBottom: 6, paddingHorizontal: 16 }}>
              {groupTitle(item.group)}
            </AText>
          ) : (
            <OlderToggle count={item.count} open={item.open} onPress={() => setShowOlder((v) => !v)} />
          )
        }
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
