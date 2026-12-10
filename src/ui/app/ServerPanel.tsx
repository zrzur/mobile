import { useLingui } from "@lingui/react/macro";
import {
  FlashList,
  type FlashListRef,
  type ViewToken,
} from "@shopify/flash-list";
import type { Channel } from "@zrzur/sdk/solid";
import { Image } from "expo-image";
import { usePathname } from "expo-router";
import {
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";
import { Pressable, View } from "react-native";
import Animated from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { EmptyState } from "@/ui/kit/States";
import { useChannel, useFields, useSelfId, useServer } from "@/client/hooks";
import { canJoinVoice, type RoomChannel } from "@/voice/roomAccess";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { useClient } from "@/client/ClientProvider";
import { channelRoute } from "@/ui/forum/channelRoute";
import { CategoryMenu, CreateChannelSheet } from "@/ui/server/CreateSheets";
import { PinnedRows } from "@/ui/server/PinnedRows";
import { ServerBadges } from "@/ui/server/ServerBadges";
import { routeChannelId } from "@/ui/server/routeChannel";
import { ServerStats } from "@/ui/server/ServerStats";
import { ViewAsBanner } from "@/ui/server/ViewAsBanner";
import { UnreadCalloutPill } from "@/ui/server/UnreadCallout";
import {
  calloutFor,
  jumpTarget,
  type UnreadRow,
  type Visible,
  visibleRange,
} from "@/ui/server/calloutLogic";
import { Button } from "@/ui/kit/Button";

import { AText } from "@/ui/kit/Text";
import { Turn } from "@/ui/kit/Turn";
import { isRTL } from "../kit/direction";
import { Icon, type IconName } from "../Icon";
import { ChannelMenu } from "./ChannelMenu";
import { MENU_DELAY } from "../kit/ContextMenu";
import { haptics } from "../kit/haptics";
import { HoverPress, PressableRow } from "../kit/Press";
import { useReduceMotion } from "../kit/motion";
import { clearMark, markEnter, markExit, useRowMotion } from "../kit/useMotion";
import { usePullRefresh } from "../kit/PullRefresh";
import { useScrollToTop } from "../kit/scrollToTop";
import { SkeletonRows } from "../kit/Skeleton";
import { foldSearch } from "./ConversationList";
import { useLastOpened, lastOpened } from "./lastServer";
import { SearchField, ToolButton } from "./parts";
import { openFromMenu } from "./openFromMenu";
import { useWide } from "./useWide";
import { VoiceOccupancy, VoicePeople } from "./VoiceRoom";
import { alpha } from "@/ui/lobby/lobbyLogic";
import { keyboardScrollProps } from "@/ui/kit/keyboard";
import { radius } from "@/theme/tokens";
import { channelGlyph } from "@/ui/channelGlyph";
import { isPrivateCategory, isPrivateChannel } from "@/ui/settings/overrides";
import {
  attachRoomMarks,
  fetchRoomMarks,
  noteRoomChannels,
  useRoomMark,
} from "./roomMarks";

/** The glyph for a channel row (web: SidebarIcon, channelGlyph) */
export function channelIcon(c: Channel, rulesId?: string): IconName {
  return channelGlyph(c, rulesId);
}

/** A channel's mention count on its row: a 16 px circle, a digit, then a plus for 10 and more (web MenuButton Unreads) */
function MentionCount({ count }: { count: number }) {
  const { palette } = useTheme();
  const { t } = useLingui();
  return (
    <View
      accessibilityLabel={t`${count} unread`}
      style={{
        minWidth: 16,
        height: 16,
        borderRadius: radius.full,
        paddingHorizontal: 3,
        backgroundColor: palette.mentionBadge,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {count < 10 ? (
        <AText
          variant="tiny"
          weight="bold"
          color={palette.onAccent}
          maxFontSizeMultiplier={1.2}
        >
          {String(count)}
        </AText>
      ) : (
        <Icon name="plus" size="xxs" color={palette.onAccent} />
      )}
    </View>
  );
}

/** A small tool on a channel row (web ChannelEntry data-channel-tools: 24 px, 16 px icon) */
function RowTool({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <HoverPress
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={{
        width: 26,
        height: 26,
        borderRadius: radius.xs,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {({ hovered }) => (
        <Icon
          name={icon}
          size="md"
          color={hovered ? palette.fg : palette.iconMuted}
        />
      )}
    </HoverPress>
  );
}

const ChannelRow = memo(function ChannelRow({
  id,
  serverId,
  rulesId,
  selected,
  onMenu,
}: {
  id: string;
  serverId: string;
  rulesId?: string;
  selected?: boolean;
  onMenu?: (id: string) => void;
}) {
  const { palette } = useTheme();
  const { t } = useLingui();
  const channel = useChannel(id);
  const room = useRoomMark(id);
  const selfId = useSelfId();
  const fields = useFields(
    channel,
    (c) => ({
      name: c.name,
      icon: channelIcon(c, rulesId),
      custom: c.iconURL,
      unread: c.unread && !c.muted,
      muted: c.muted,
      mentions: c.mentions?.size ?? 0,
      voice: c.isVoice,
      forum: c.isForum,
      thread: c.isThread,
      // visible but closed to you: read-only text, or a voice room you can't join (web ServerSidebar)
      // a temporary room its owner locked counts too (web canJoinVoice)
      locked: c.isVoice
        ? !canJoinVoice(c as unknown as RoomChannel, room, selfId)
        : !c.havePermission("SendMessage"),
      // hidden from people with no role: the same small lock as a private category's (web ServerSidebar, 26.4.0)
      hidden:
        !!c.server && isPrivateChannel(c.server.defaultPermissions ?? 0, c),
      // web ChannelEntry tools: invite and settings, on the open channel (touch) or under the pointer
      canInvite: c.havePermission("InviteOthers"),
      canEdit: (
        ["ManageChannel", "ManagePermissions", "ManageWebhooks"] as const
      ).some((perm) => c.havePermission(perm)),
    }),
    [room, selfId],
  );
  const wide = useWide();
  const [pointer, setPointer] = useState(false);
  if (!fields) return null;
  // web ServerSidebar: a room maker (speaker-plus) and a locked room (lock) come before the plain voice marks;
  // the SDK leaves both out of the channel, so they come from the raw data (roomMarks)
  const glyph: IconName =
    fields.voice &&
    (fields.icon === "speaker-high" || fields.icon === "waveform") &&
    room
      ? room.maker
        ? "speaker-plus"
        : room.locked
          ? "lock-simple"
          : fields.icon
      : fields.icon;
  // a channel closed to you reads as muted (web ServerSidebar attention)
  const tools = wide && (fields.canInvite || fields.canEdit);
  const state = selected
    ? "selected"
    : fields.unread
      ? "active"
      : fields.muted || fields.locked
        ? "muted"
        : "normal";
  const text =
    state === "selected" || state === "active"
      ? palette.fg
      : state === "muted"
        ? palette.muted
        : palette.fg2;
  const showTools = !!tools && (selected || pointer);
  return (
    <View>
      {/* the highlight is drawn on the inner pill (delayed, so a scroll never flashes it); a long press lifts the row */}
      <PressableRow
        highlight="transparent"
        hover="transparent"
        onHoverIn={tools ? () => setPointer(true) : undefined}
        onHoverOut={tools ? () => setPointer(false) : undefined}
        testID={`channel-${id}`}
        accessibilityRole="button"
        accessibilityLabel={fields.name}
        accessibilityState={{ selected: !!selected }}
        onPress={() => {
          lastOpened.set(serverId, id);
          openFromMenu(
            fields.voice
              ? { pathname: "/voice/[id]", params: { id } }
              : channelRoute({
                  id,
                  isForum: fields.forum,
                  isThread: fields.thread,
                }),
          );
        }}
        onLongPress={onMenu ? () => onMenu(id) : undefined}
        delayLongPress={MENU_DELAY}
        accessibilityActions={onMenu ? [{ name: "longpress" }] : undefined}
        onAccessibilityAction={
          onMenu
            ? (e) => e.nativeEvent.actionName === "longpress" && onMenu(id)
            : undefined
        }
        // web: 34 px rows on a tablet (--z-row-height), 44 px on a phone
        style={{
          marginHorizontal: 8,
          minHeight: wide ? 34 : 44,
          paddingVertical: wide ? 1 : 4,
        }}
      >
        {({ pressed, hovered }) => (
          <View
            style={{
              minHeight: wide ? 32 : 36,
              borderRadius: radius.md,
              paddingStart: 14,
              // the tools take the end of the row (web paddingInlineEnd 64px)
              paddingEnd: showTools ? 64 : 8,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              // a pointer over the row (iPad trackpad or mouse) tints it as the web's :hover
              backgroundColor: selected
                ? palette.navSelected
                : pressed || hovered
                  ? palette.navHover
                  : "transparent",
            }}
          >
            <View>
              {fields.custom ? (
                <Image
                  source={{ uri: fields.custom }}
                  key={fields.custom}
                  recyclingKey={fields.custom}
                  style={{ width: 20, height: 20, borderRadius: radius.xs }}
                  cachePolicy="memory-disk"
                />
              ) : (
                <Icon
                  name={glyph}
                  size="lg"
                  color={selected ? palette.iconHover : palette.iconMuted}
                />
              )}
              {fields.locked || fields.hidden ? (
                // web lockBadge: a small lock cut out of the row on the icon's bottom corner
                <View
                  testID={`channel-${id}-lock`}
                  accessibilityRole="image"
                  accessibilityLabel={
                    fields.locked
                      ? fields.voice
                        ? t`You can't join this voice channel`
                        : t`You can read this channel but not send messages`
                      : t`Private channel`
                  }
                  style={{
                    position: "absolute",
                    bottom: -3,
                    end: -4,
                    width: 13,
                    height: 13,
                    borderRadius: radius.full,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: selected
                      ? palette.navSelected
                      : palette.frame,
                  }}
                >
                  <Icon name="lock-simple" size="xxs" color={palette.muted} />
                </View>
              ) : null}
            </View>
            <AText
              autoDir
              variant="bodyTight"
              weight={selected ? "semibold" : "medium"}
              color={text}
              numberOfLines={1}
              style={{ flex: 1 }}
            >
              {fields.name}
            </AText>
            {fields.voice && !showTools ? (
              <VoiceOccupancy channel={channel} />
            ) : null}
            {!selected && fields.mentions > 0 ? (
              <MentionCount count={fields.mentions} />
            ) : !selected && fields.unread ? (
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: radius.full,
                  backgroundColor: palette.unread,
                }}
              />
            ) : null}
          </View>
        )}
      </PressableRow>
      {showTools ? (
        // beside the row, not inside it: a button never holds another
        <View
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            end: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 2,
          }}
        >
          {fields.canInvite ? (
            <RowTool
              icon="user-plus"
              label={t`Create invite`}
              onPress={() =>
                openFromMenu({
                  pathname: "/invite/[serverId]",
                  params: { serverId },
                })
              }
            />
          ) : null}
          {fields.canEdit ? (
            <RowTool
              icon="gear-six"
              label={t`Open channel settings`}
              onPress={() =>
                openFromMenu({
                  pathname: "/channel-settings/[id]",
                  params: { id },
                })
              }
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

/** A channel row, and who is in it when it is a voice channel (web: VoiceChannelPreview under the row) */
function ChannelItem(props: {
  id: string;
  serverId: string;
  rulesId?: string;
  selected?: boolean;
  onMenu?: (id: string) => void;
}) {
  const channel = useChannel(props.id);
  const voice = useFields(channel, (c) => c.isVoice);
  return (
    <>
      <ChannelRow {...props} />
      {voice ? <VoicePeople channel={channel} /> : null}
    </>
  );
}

/**
 * The row to mark as open: the channel the current route shows when it is in
 * this server (a thread marks its parent), so a channel opened from a link or
 * a notification is marked too; else the one opened last from this list.
 */
function useSelectedChannel(serverId: string): string | undefined {
  const client = useClient();
  const pathname = usePathname();
  const tapped = useLastOpened(serverId);
  const routeId = routeChannelId(pathname);
  const fromRoute = useSolid(
    useCallback(() => {
      if (!routeId) return undefined;
      const channel = client.channels.get(routeId);
      if (!channel) return undefined;
      const row = channel.isThread
        ? (channel.parent ??
          (channel.parentId
            ? client.channels.get(channel.parentId)
            : undefined))
        : channel;
      return row && row.serverId === serverId ? row.id : undefined;
    }, [client, routeId, serverId]),
  );
  return fromRoute ?? tapped;
}

type Row =
  | {
      kind: "category";
      id: string;
      title: string;
      open: boolean;
      private?: boolean;
    }
  | { kind: "channel"; id: string };

/** A row counts as on screen once half of it shows (the callout) */
const VIEWABILITY = { itemVisiblePercentThreshold: 50 };

/** Open/closed categories, kept for the session */
const closedSections = new Set<string>();

/**
 * The banner's fade into the list (web Header image): the frame colour at
 * 15% down to 45%, 70% at 78%, solid at the bottom.
 */
function BannerFade({ colour }: { colour: string }) {
  // drawn at the box's measured size: a percentage size left the right and
  // bottom edges of the picture unfaded on Android, a second banner behind the first
  const [size, setSize] = useState<{ w: number; h: number }>();
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setSize((prev) =>
          prev && prev.w === w && prev.h === h ? prev : { w, h },
        );
      }}
    >
      {size ? (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <LinearGradient id="server-banner-fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colour} stopOpacity={0.15} />
              <Stop offset="0.45" stopColor={colour} stopOpacity={0.15} />
              <Stop offset="0.78" stopColor={colour} stopOpacity={0.7} />
              <Stop offset="1" stopColor={colour} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width={size.w}
            height={size.h}
            fill="url(#server-banner-fade)"
          />
        </Svg>
      ) : null}
    </View>
  );
}

/** A channel row's key for the animation editor's marks */
const channelRowKey = (id: string) => `channel-row:${id}`;

/** The channels a category row shows (the default category splits into text and voice) */
function categoryChannels(sections: string, rowId: string): string[] {
  const parsed = JSON.parse(sections) as {
    id: string;
    channels: { id: string; voice: boolean }[];
  }[];
  if (rowId === "default-text" || rowId === "default-voice") {
    const voice = rowId === "default-voice";
    return (parsed.find((c) => c.id === "default")?.channels ?? [])
      .filter((c) => c.voice === voice)
      .map((c) => c.id);
  }
  return (parsed.find((c) => c.id === rowId)?.channels ?? []).map((c) => c.id);
}

/** A channel row as its category opens or closes (Appearance → Animations, web channelList) */
function ChannelRowMotion({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const style = useRowMotion("channelList", channelRowKey(id));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** The server's channel list on the menu side (web: ServerSidebar + ServerPhoneTools) */
export function ServerPanel({
  serverId,
  onServerMenu,
  onInvite,
}: {
  serverId: string;
  onServerMenu: () => void;
  onInvite: () => void;
}) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const server = useServer(serverId);
  const [query, setQuery] = useState("");
  // bumped when a category opens or closes (the set lives outside React)
  const [version, setVersion] = useState(0);
  // the channel or category whose long-press menu is open (one at a time)
  const [menuFor, setMenuFor] = useState<string>();
  const [category, setCategory] = useState<string>();
  // categories whose rows are playing their closing
  const closing = useRef(new Set<string>());
  const client = useClient();
  // the open channel's row stays marked (web): from the route, else the one tapped last
  const openedChannel = useSelectedChannel(serverId);
  const list = useRef<FlashListRef<Row>>(null);
  useScrollToTop("servers", list);
  // pull to refresh: ask the server for its channels again
  const pull = usePullRefresh(async () => {
    const before = client.channels.size;
    const data = (await client.api.get(
      `/servers/${serverId as ""}` as never,
      { include_channels: true } as never,
    )) as { channels?: unknown[] };
    for (const c of data.channels ?? [])
      if (c && typeof c === "object")
        client.channels.getOrCreate((c as { _id: string })._id, c as never);
    noteRoomChannels(data.channels ?? []);
    return client.channels.size !== before;
  });

  const head = useFields(server, (s) => ({
    name: s.name,
    flags: Number(s.flags ?? 0),
    banner: s.bannerURL,
    rules: (s as unknown as { rulesChannelId?: string }).rulesChannelId,
    canInvite: s.channels.some(
      (c) => !c.isVoice && c.havePermission("InviteOthers"),
    ),
    canCreate: s.havePermission("ManageChannel"),
  }));
  const [creating, setCreating] = useState(false);
  // the wide layout: the panel already sits 8 px under the top, so the header is the web's 56 px
  const wide = useWide();

  const sections = useSolid(
    useCallback(() => {
      if (!server) return "[]";
      // web ServerSidebar isPrivate: a category people with no role cannot see wears a small lock
      const everyone = BigInt(server.defaultPermissions ?? 0);
      const stored = new Map(
        (server.categories ?? []).map((c) => [
          c.id,
          c as { default_permissions?: { a: number; d: number } | null },
        ]),
      );
      return JSON.stringify(
        server.orderedChannels.map((cat) => {
          const raw = stored.get(cat.id);
          return {
            id: cat.id,
            title: cat.title,
            private: !!raw && isPrivateCategory(everyone, raw),
            channels: cat.channels
              .filter(Boolean)
              .map((c) => ({ id: c.id, name: c.name, voice: c.isVoice })),
          };
        }),
      );
    }, [server]),
  );

  const rows = useMemo<Row[]>(() => {
    const q = foldSearch(query.trim());
    const out: Row[] = [];
    const parsed = JSON.parse(sections) as {
      id: string;
      title: string;
      private: boolean;
      channels: { id: string; name: string; voice: boolean }[];
    }[];
    const push = (
      id: string,
      title: string,
      list: { id: string; name: string }[],
      hidden = false,
    ) => {
      const visible = q
        ? list.filter((c) => foldSearch(c.name).includes(q))
        : list;
      if (!visible.length) return;
      const open = q ? true : !closedSections.has(`${serverId}:${id}`);
      out.push({ kind: "category", id, title, open, private: hidden });
      if (open)
        for (const c of visible) out.push({ kind: "channel", id: c.id });
    };
    for (const cat of parsed) {
      if (cat.id === "default") {
        // channels outside a category sit at the top with no heading, text then voice, and
        // can't be closed (web ServerSidebar, owner 2026-12-06: a "Text channels" title there was wrong)
        const loose = [
          ...cat.channels.filter((c) => !c.voice),
          ...cat.channels.filter((c) => c.voice),
        ];
        for (const c of q
          ? loose.filter((c) => foldSearch(c.name).includes(q))
          : loose)
          out.push({ kind: "channel", id: c.id });
      } else {
        push(cat.id, cat.title, cat.channels, cat.private);
      }
    }
    return out;
    // `version`: a category was opened or closed (closedSections changed)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections, query, serverId, t, version]);

  // room makers and locked rooms: the raw data of this server's voice channels, followed from here on
  useEffect(() => {
    attachRoomMarks(client);
    const parsed = JSON.parse(sections) as {
      channels: { id: string; voice: boolean }[];
    }[];
    fetchRoomMarks(
      client,
      parsed.flatMap((cat) =>
        cat.channels.filter((c) => c.voice).map((c) => c.id),
      ),
    );
  }, [client, sections]);

  // unread and mentioned channels by row, for the callout (web: data-unread rows)
  const unreadKey = useSolid(
    useCallback(() => {
      if (!server) return "";
      const out: string[] = [];
      for (const c of server.channels)
        if (c.unread && !c.muted) out.push(`${c.id}:${c.mentions?.size ?? 0}`);
      return out.join(",");
    }, [server]),
  );
  const unreadRows = useMemo<UnreadRow[]>(() => {
    const byId = new Map(
      unreadKey
        ? unreadKey.split(",").map((pair) => {
            const [id, n] = pair.split(":");
            return [id, Number(n)] as const;
          })
        : [],
    );
    const out: UnreadRow[] = [];
    rows.forEach((row, index) => {
      // the open channel is read as you look at it
      if (
        row.kind === "channel" &&
        byId.has(row.id) &&
        row.id !== openedChannel
      )
        out.push({ index, mentions: byId.get(row.id) ?? 0 });
    });
    return out;
  }, [rows, unreadKey, openedChannel]);
  const [visible, setVisible] = useState<Visible>();
  const onViewable = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<Row>[] }) => {
      const next = visibleRange(viewableItems);
      setVisible((prev) =>
        prev?.first === next?.first && prev?.last === next?.last ? prev : next,
      );
    },
    [],
  );
  const callout = calloutFor(unreadRows, visible);
  const reduce = useReduceMotion();
  const jump = () => {
    const index = jumpTarget(unreadRows, visible, callout);
    if (index !== undefined)
      list.current?.scrollToIndex({
        index,
        animated: !reduce,
        viewPosition: 0.5,
      });
  };

  // the server is still loading: rows shaped like channels
  if (!head)
    return (
      <SkeletonRows
        count={10}
        avatar={20}
        lines={1}
        gap={4}
        testID="channel-list-loading"
      />
    );

  const header = (
    <View>
      <Pressable
        testID="server-header"
        accessibilityRole="button"
        accessibilityLabel={t`Server menu`}
        onPress={onServerMenu}
        // a banner melts into the list; only the plain header keeps its hairline
        style={
          head.banner
            ? undefined
            : { borderBottomWidth: 1, borderBottomColor: palette.borderSubtle }
        }
      >
        {head.banner ? (
          <View
            style={{
              aspectRatio: 16 / 9,
              overflow: "hidden",
              justifyContent: "flex-end",
              paddingHorizontal: 8,
              paddingBottom: 8,
              backgroundColor: palette.frame,
            }}
          >
            <Image
              source={{ uri: head.banner }}
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
              }}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
            <BannerFade colour={palette.frame} />
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                minHeight: 44,
                paddingHorizontal: 8,
              }}
            >
              <ServerBadges flags={head.flags} />
              <AText
                autoDir
                variant="bodyTight"
                weight="semibold"
                color={palette.onOverlay}
                numberOfLines={1}
                style={{
                  flex: 1,
                  textShadowColor: palette.overlayTextShadow,
                  textShadowRadius: 3,
                  textShadowOffset: { width: 0, height: 1 },
                }}
              >
                {head.name}
              </AText>
              <Icon
                name="caret-down"
                size="menu"
                color={alpha(palette.onOverlay, 0.9)}
              />
            </View>
          </View>
        ) : wide ? (
          <View
            style={{
              height: 56,
              paddingHorizontal: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            <ServerBadges flags={head.flags} />
            <AText
              autoDir
              variant="bodyTight"
              weight="semibold"
              color={palette.header}
              numberOfLines={1}
              style={{ flex: 1 }}
            >
              {head.name}
            </AText>
            <View
              style={{
                width: 44,
                height: 44,
                marginEnd: -8,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="caret-down" size="menu" color={palette.iconNeutral} />
            </View>
          </View>
        ) : (
          // a phone (Discord's phone app): the name large, a chevron right after it (the server menu)
          <View
            style={{
              height: 64,
              paddingTop: 8,
              paddingHorizontal: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            <ServerBadges flags={head.flags} />
            <AText
              autoDir
              variant="title"
              weight="bold"
              color={palette.header}
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {head.name}
            </AText>
            <Icon name="caret-right" size="md" color={palette.iconNeutral} />
          </View>
        )}
      </Pressable>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          // web: 8 + 36 + 8; the 44 px tap boxes overhang the 36 px drawing by 4
          paddingVertical: 4,
          paddingHorizontal: 16,
          borderBottomWidth: 1,
          borderBottomColor: palette.borderSubtle,
        }}
      >
        {/* web ServerPhoneTools: the compact field and the invite tool (the
            member list is in the channel header menu and in Server info) */}
        <SearchField
          compact
          value={query}
          onChange={setQuery}
          placeholder={t`Search channels`}
          testID="search-channels"
        />
        {head.canInvite ? (
          <ToolButton
            icon="user-plus"
            label={t`Create invite`}
            onPress={onInvite}
          />
        ) : null}
      </View>
      <ViewAsBanner serverId={serverId} />
      <ServerStats serverId={serverId} />
      <PinnedRows serverId={serverId} />
    </View>
  );

  // a server without a channel you can see (web: ServerHome empty state)
  const empty =
    !query.trim() && !rows.length ? (
      <EmptyState
        testID="server-no-channels"
        icon="chats-circle"
        title={t`This server has no channels yet`}
        text={
          head.canCreate
            ? t`Create a channel so members have a place to talk.`
            : t`Channels you can see will show up here once they are added.`
        }
        action={
          head.canCreate ? (
            <Button
              label={t`Create channel`}
              icon="plus"
              onPress={() => setCreating(true)}
              testID="server-create-first-channel"
            />
          ) : undefined
        }
      />
    ) : null;

  return (
    <View style={{ flex: 1 }}>
      <FlashList
        ref={list}
        testID="channel-list"
        data={rows}
        refreshControl={pull.control}
        onScroll={pull.onScroll}
        scrollEventThrottle={16}
        keyExtractor={(row) => `${row.kind}-${row.id}`}
        getItemType={(row) => row.kind}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={{ paddingBottom: 96 }}
        {...keyboardScrollProps}
        extraData={openedChannel}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={VIEWABILITY}
        renderItem={({ item }) =>
          item.kind === "category" ? (
            <PressableRow
              highlight={palette.navHover}
              accessibilityRole="button"
              accessibilityState={{ expanded: item.open }}
              onPress={() => {
                haptics.selection();
                const key = `${serverId}:${item.id}`;
                if (closing.current.has(key)) return;
                // Appearance → Animations, "Channel categories": the rows play their opening or closing
                const ids = query.trim()
                  ? []
                  : categoryChannels(sections, item.id);
                if (closedSections.has(key)) {
                  closedSections.delete(key);
                  for (const id of ids)
                    markEnter("channelList", channelRowKey(id));
                  // a row that never came on screen forgets its mark
                  setTimeout(
                    () => ids.forEach((id) => clearMark(channelRowKey(id))),
                    1000,
                  );
                  setVersion((v) => v + 1);
                  return;
                }
                const delay = Math.max(
                  0,
                  ...ids.map((id) =>
                    markExit("channelList", channelRowKey(id)),
                  ),
                );
                const close = () => {
                  closing.current.delete(key);
                  closedSections.add(key);
                  ids.forEach((id) => clearMark(channelRowKey(id)));
                  setVersion((v) => v + 1);
                };
                if (!delay) return close();
                closing.current.add(key);
                setTimeout(close, delay);
              }}
              onLongPress={() => setCategory(item.id)}
              delayLongPress={MENU_DELAY}
              accessibilityActions={[{ name: "longpress" }]}
              onAccessibilityAction={(e) =>
                e.nativeEvent.actionName === "longpress" && setCategory(item.id)
              }
              style={{
                minHeight: 44,
                paddingStart: 16,
                paddingEnd: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 2,
                paddingTop: 4,
              }}
            >
              {/* the caret is mirrored in RTL (points left), so it turns the other way to point down */}
              <Turn key={item.id} deg={item.open ? (isRTL() ? -90 : 90) : 0}>
                <Icon name="caret-right" size="xs" color={palette.muted} />
              </Turn>
              {item.private ? (
                <View
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={t`Private category`}
                >
                  <Icon name="lock-simple" size="xs" color={palette.muted} />
                </View>
              ) : null}
              <AText
                autoDir
                variant="caption"
                weight="semibold"
                color={palette.muted}
                numberOfLines={1}
              >
                {item.title}
              </AText>
            </PressableRow>
          ) : (
            <ChannelRowMotion id={item.id}>
              <ChannelItem
                id={item.id}
                serverId={serverId}
                rulesId={head.rules}
                selected={item.id === openedChannel}
                onMenu={setMenuFor}
              />
            </ChannelRowMotion>
          )
        }
      />
      {/* phones: above the floating tab bar (56 px, 8 px over the list's end) */}
      <UnreadCalloutPill
        callout={callout}
        onPress={jump}
        bottom={wide ? 8 : 72}
      />
      {menuFor ? (
        <ChannelMenu
          channelId={menuFor}
          visible
          onClose={() => setMenuFor(undefined)}
        />
      ) : null}
      {creating ? (
        <CreateChannelSheet
          serverId={serverId}
          onClose={() => setCreating(false)}
        />
      ) : null}
      {category ? (
        <CategoryMenu
          serverId={serverId}
          categoryId={category.startsWith("default-") ? "default" : category}
          onClose={() => setCategory(undefined)}
        />
      ) : null}
    </View>
  );
}
