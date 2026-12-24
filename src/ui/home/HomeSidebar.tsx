import { useLingui } from "@lingui/react/macro";
import { FlashList } from "@shopify/flash-list";
import { type Href, usePathname } from "expo-router";
import { memo, type ReactNode, useCallback, useMemo, useState } from "react";
import { splitShield } from "@/ui/shield/logic";
import { MessageRequestsGroup } from "@/ui/shield/MessageRequestsGroup";
import { useRequestIds, useSpamIds } from "@/ui/shield/store";
import { View } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useChannel, useConversationIds, useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Avatar } from "@/ui/Avatar";
import { ChannelMenu } from "@/ui/app/ChannelMenu";
import { conversationName, OfficialLabel } from "@/ui/app/ConversationList";
import { openFromMenu } from "@/ui/app/openFromMenu";
import { startDesigns } from "@/ui/designs/hooks";
import { Decorated, StyledName } from "@/ui/designs/parts";
import { decorationUrl, userStyleOf } from "@/ui/designs/style";
import { useCdn } from "@/ui/invite/media";
import { Icon, type IconName } from "@/ui/Icon";
import { MENU_DELAY } from "@/ui/kit/ContextMenu";
import { keyboardScrollProps } from "@/ui/kit/keyboard";
import { HoverPress, PressableRow } from "@/ui/kit/Press";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { AText } from "@/ui/kit/Text";
import { statusLine } from "@/ui/profile/logic";
import { eventsEnabled } from "@/ui/server/home";
import { routeChannelId } from "@/ui/server/routeChannel";
import { customStatusEmoji, StatusText } from "@/ui/profile/StatusText";
import { ON_PHONE } from "@/ui/phoneScope";

/**
 * The web's tablet and desktop sizes (MenuButton size "normal"): a 34 px row
 * (--z-row-height) whose touch reaches 44 px above and under it
 * (touchHitArea); nav rows sit 13 px apart (the list's 4 px gaps round a
 * 5 px spacer), conversations every 48 px (VirtualContainer itemSize).
 */
const ROW = 34;
const ROW_TOUCH = { top: 5, bottom: 5 } as const;
const NAV_GAP = 13;
const ENTRY_SLOT = 48;

type RowState = "normal" | "muted" | "active" | "selected";

/** One sidebar row (web MenuButton): margin 0 8, padding 0 8, chip corners, the accent mark when chosen */
function MenuRow({
  state = "normal",
  icon,
  children,
  end,
  onPress,
  onLongPress,
  label,
  testID,
}: {
  state?: RowState;
  icon: ReactNode | ((hovered: boolean) => ReactNode);
  children: (color: string) => ReactNode;
  end?: ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
  label: string;
  testID?: string;
}) {
  const { palette } = useTheme();
  const selected = state === "selected";
  return (
    <PressableRow
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      highlight={palette.navSelected}
      hitSlop={ROW_TOUCH}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={onLongPress ? MENU_DELAY : undefined}
      accessibilityActions={onLongPress ? [{ name: "longpress" }] : undefined}
      onAccessibilityAction={onLongPress ? (e) => e.nativeEvent.actionName === "longpress" && onLongPress() : undefined}
      style={{
        height: ROW,
        marginHorizontal: 8,
        paddingHorizontal: 8,
        borderRadius: radius.sm,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: selected ? palette.navSelected : "transparent",
      }}
    >
      {({ hovered }) => {
        // web attention: normal is the secondary ink (primary under the pointer), muted the muted ink
        const color = selected || state === "active" ? palette.fg : state === "muted" ? palette.muted : hovered ? palette.fg : palette.fg2;
        return (
          <>
            {selected ? <View style={{ position: "absolute", start: 0, top: (ROW - 16) / 2, width: 3, height: 16, borderRadius: radius.full, backgroundColor: palette.accent }} /> : null}
            {typeof icon === "function" ? icon(hovered) : icon}
            <View style={{ flex: 1, minWidth: 0 }}>{children(color)}</View>
            {/* web .hover-hide: the unread mark steps aside under the pointer */}
            {hovered ? null : end}
          </>
        );
      }}
    </PressableRow>
  );
}

/** A navigation row: its 20 px icon, the title (web ButtonTitle) */
function NavRow({ icon, title, selected, end, onPress, testID }: { icon: IconName; title: string; selected: boolean; end?: ReactNode; onPress: () => void; testID: string }) {
  const { palette } = useTheme();
  return (
    <MenuRow
      state={selected ? "selected" : "normal"}
      label={title}
      testID={testID}
      onPress={onPress}
      // web --z-nav-icon (the muted icon ink), the hover ink when chosen or under the pointer
      icon={(hovered) => <Icon name={icon} size="lg" color={selected || hovered ? palette.iconHover : palette.iconMuted} />}
    >
      {(color) => (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <AText variant="body" weight={selected ? "semibold" : "medium"} color={color} numberOfLines={1} style={{ flexShrink: 1 }}>
            {title}
          </AText>
          <View style={{ flex: 1 }} />
          {end}
        </View>
      )}
    </MenuRow>
  );
}

/** Pending friend requests on the Friends row (web PendingBadge: label small, 2/6 padding, chip corners) */
function PendingBadge({ count }: { count: number }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  return (
    <View accessible accessibilityLabel={t`Friend requests`} style={{ paddingVertical: 2, paddingHorizontal: 6, borderRadius: radius.sm, backgroundColor: palette.mentionBadge }}>
      <AText variant="caption" weight="semibold" color={palette.onAccent} maxFontSizeMultiplier={1.2}>
        {String(count)}
      </AText>
    </View>
  );
}

/** The unread mark at a row's end (web Unreads): the count in a 14 px circle, else a 6 px dot */
function UnreadMark({ mentions }: { mentions: number }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const count = mentions;
  if (count > 0)
    return (
      <View accessibilityLabel={t`${count} unread`} style={{ width: 14, height: 14, borderRadius: radius.full, backgroundColor: palette.mentionBadge, alignItems: "center", justifyContent: "center" }}>
        {mentions < 10 ? (
          <AText variant="tiny" weight="semibold" color={palette.onAccent} maxFontSizeMultiplier={1}>
            {String(mentions)}
          </AText>
        ) : (
          <Icon name="plus" size="xxs" color={palette.onAccent} />
        )}
      </View>
    );
  return <View accessibilityLabel={t`Unread`} style={{ width: 6, height: 6, borderRadius: radius.full, backgroundColor: palette.unread }} />;
}

/** One conversation (web HomeSidebar Entry): 32 px avatar, the name and the status line under it */
const Entry = memo(function Entry({ id, active, onMenu }: { id: string; active: boolean; onMenu: (id: string) => void }) {
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const cdn = useCdn();
  const channel = useChannel(id);
  const fields = useFields(
    channel,
    (c) => {
      const user = c.recipient;
      const presence = (p: string) => (p === "Online" ? t`Online` : p === "Busy" ? t`Busy` : p === "Focus" ? t`Focus` : p === "Idle" ? t`Idle` : t`Offline`);
      return {
        dm: c.type === "DirectMessage",
        name: conversationName(c),
        icon: c.iconURL,
        presence: user?.presence,
        official: c.type === "DirectMessage" && !!user?.official,
        style: c.type === "DirectMessage" && user ? userStyleOf(user) : undefined,
        // web Entry: the custom status, else the presence in words
        status: user ? statusLine(user.statusEmoji, user.statusMessage(presence)) : "",
        statusCustom: user ? customStatusEmoji(user.statusEmoji) : undefined,
        members: c.recipientIds?.size ?? 0,
        unread: !!c.unread,
        muted: !!c.muted,
        mentions: c.mentions?.size ?? 0,
      };
    },
    [i18n.locale],
  );
  if (!fields) return null;
  const state: RowState = active ? "selected" : fields.muted ? "muted" : fields.unread ? "active" : "normal";
  const ring = active ? palette.navSelected : undefined;
  return (
    <View style={{ height: ENTRY_SLOT, paddingTop: 3 }}>
      <MenuRow
        state={state}
        label={fields.name}
        testID={`conversation-${id}`}
        onPress={() => openFromMenu({ pathname: "/channel/[id]", params: { id } })}
        onLongPress={() => onMenu(id)}
        icon={
          <View style={{ opacity: fields.muted && !active ? 0.3 : 1 }}>
            {fields.dm ? (
              <Decorated size={32} art={fields.style ? decorationUrl(fields.style, cdn, false) : undefined}>
                <Avatar url={fields.icon} name={fields.name} size={32} presence={fields.official ? undefined : ((fields.presence ?? "Invisible") as never)} ring={ring} />
              </Decorated>
            ) : (
              <Avatar url={fields.icon} name={fields.name} size={32} square />
            )}
          </View>
        }
        end={!active && fields.unread ? <UnreadMark mentions={fields.mentions} /> : undefined}
      >
        {(color) => (
          <View style={{ justifyContent: "center" }}>
            {fields.dm ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 }}>
                <View style={{ flexShrink: 1, minWidth: 0 }}>
                  <StyledName text={fields.name} style={fields.style} variant="bodyTight" weight={active ? "semibold" : "medium"} color={color} dark={palette.dark} />
                </View>
                {fields.official ? <OfficialLabel /> : null}
              </View>
            ) : (
              <AText autoDir variant="bodyTight" weight={active ? "semibold" : "medium"} color={color} numberOfLines={1}>
                {fields.name}
              </AText>
            )}
            {fields.dm ? (
              fields.status || fields.statusCustom ? (
                <StatusText custom={fields.statusCustom} autoDir autoAlign variant="caption" color={color} numberOfLines={1}>
                  {fields.status}
                </StatusText>
              ) : null
            ) : (
              <AText variant="caption" color={color} numberOfLines={1}>
                {fields.members === 1 ? t`${fields.members} member` : t`${fields.members} members`}
              </AText>
            )}
          </View>
        )}
      </MenuRow>
    </View>
  );
});

/**
 * The Home list on a tablet (web HomeSidebar, wide): the "Conversations"
 * title, rows for Home, Friends, My events, Designs, Saved notes and Creator
 * Studio, then "Direct messages" with its + and the conversations, compact.
 */
export function HomeSidebar({ onCreateGroup }: { onCreateGroup: () => void }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const all = useConversationIds();
  // Zrzur Shield, as the phone's Messages list: requests and spam wait in their own groups, never among the conversations
  const requestKey = [...useRequestIds(all)].join(",");
  const spamKey = [...useSpamIds(all)].join(",");
  const { shown: ids, requestIds, spamIds } = useMemo(
    () => splitShield(all, new Set(requestKey ? requestKey.split(",") : []), new Set(spamKey ? spamKey.split(",") : [])),
    [all, requestKey, spamKey],
  );
  const pathname = usePathname();
  const openId = routeChannelId(pathname);
  const [menuFor, setMenuFor] = useState<string>();
  const ready = useSolid(useCallback(() => client.ready(), [client]));
  const events = useSolid(useCallback(() => eventsEnabled(client), [client]));
  const pending = useSolid(useCallback(() => client.users.filter((u) => u.relationship === "Incoming").length, [client]));
  const savedId = useSolid(useCallback(() => client.channels.find((c) => c.type === "SavedMessages")?.id, [client]));
  const go = (href: Href) => openFromMenu(href);
  const inDesigns = pathname.startsWith("/designs");

  const gap = <View style={{ height: NAV_GAP }} />;
  const header = (
    <View style={{ paddingTop: 4 }}>
      <NavRow icon="house" title={t`Home`} selected={pathname === "/home"} onPress={() => go("/home")} testID="home-nav-home" />
      {gap}
      <NavRow icon="users" title={t`Friends`} selected={pathname === "/friends"} onPress={() => go("/friends")} end={pending ? <PendingBadge count={pending} /> : undefined} testID="home-nav-friends" />
      {gap}
      {events ? (
        <>
          <NavRow icon="calendar" title={t`My events`} selected={pathname === "/events"} onPress={() => go("/events")} testID="home-my-events" />
          {gap}
        </>
      ) : null}
      {ON_PHONE.designs ? (
        <>
          <NavRow
            icon="palette"
            title={t`Designs`}
            selected={inDesigns}
            onPress={() => {
              startDesigns(client);
              go("/designs");
            }}
            testID="home-nav-designs"
          />
          {gap}
        </>
      ) : null}
      <NavRow
        icon="notebook"
        title={t`Saved notes`}
        selected={!!savedId && savedId === openId}
        onPress={() => go(savedId ? { pathname: "/channel/[id]", params: { id: savedId } } : "/saved-notes")}
        testID="home-nav-saved"
      />
      {/* no Creator Studio here: making designs is a computer task (owner, 2026-12-02) */}
      {/* web Category: 16 px sides, 16 above (and the list's 4 px gap) and 8 under, 12/600 muted */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8 }}>
        <AText variant="caption" weight="semibold" color={palette.muted} accessibilityRole="header">
          {t`Direct messages`}
        </AText>
        <HoverPress
          testID="conversations-new-group"
          accessibilityRole="button"
          accessibilityLabel={t`Create a new group`}
          onPress={onCreateGroup}
          // a 24 px button, its touch grown to 44
          hitSlop={10}
          style={{ width: 24, height: 24, alignItems: "center", justifyContent: "center", borderRadius: radius.xs }}
        >
          {({ hovered, pressed }) => <Icon name="plus" size="lg" color={hovered || pressed ? palette.fg : palette.muted} />}
        </HoverPress>
      </View>
      <MessageRequestsGroup count={requestIds.length}>
        {requestIds.map((id) => (
          <Entry key={id} id={id} active={id === openId} onMenu={setMenuFor} />
        ))}
      </MessageRequestsGroup>
      <MessageRequestsGroup count={spamIds.length} spam>
        {spamIds.map((id) => (
          <Entry key={id} id={id} active={id === openId} onMenu={setMenuFor} />
        ))}
      </MessageRequestsGroup>
      {ready && ids.length === 0 && requestIds.length === 0 && spamIds.length === 0 ? (
        <AText variant="captionLoose" color={palette.muted} style={{ paddingVertical: 4, paddingHorizontal: 18 }}>
          {t`Your conversations will appear here. Start a group or find a friend to begin.`}
        </AText>
      ) : null}
    </View>
  );

  return (
    <View testID="home-sidebar" style={{ flex: 1 }}>
      {/* web Header: 56 px, 16 px sides, a hairline under it; it stays at the top */}
      <View style={{ height: 56, justifyContent: "center", paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: palette.borderSubtle }}>
        <AText variant="bodyLarge" weight="semibold" color={palette.fg} numberOfLines={1} accessibilityRole="header">
          {t`Conversations`}
        </AText>
      </View>
      <FlashList
        testID="conversation-list"
        data={ids}
        keyExtractor={(id) => id}
        renderItem={({ item }) => <Entry id={item} active={item === openId} onMenu={setMenuFor} />}
        extraData={openId}
        ListHeaderComponent={header}
        ListEmptyComponent={!ready ? <SkeletonRows count={8} testID="conversation-list-loading" /> : null}
        contentContainerStyle={{ paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}
        {...keyboardScrollProps}
      />
      {menuFor ? <ChannelMenu key={menuFor} channelId={menuFor} visible onClose={() => setMenuFor(undefined)} /> : null}
    </View>
  );
}
