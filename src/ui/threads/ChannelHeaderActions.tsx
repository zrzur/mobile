import { useLingui } from "@lingui/react/macro";
import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { describeError } from "@/auth/errorText";
import { useChannel, useFields, useSelfId } from "@/client/hooks";
import { GroupRow, HeaderButton, RowGroup } from "@/ui/app/parts";
import { Sheet } from "@/ui/kit/Sheet";
import { showAppDialog } from "@/ui/kit/appDialog";
import { HoverPress } from "@/ui/kit/Press";
import { openMemberList } from "@/ui/profile/ProfileSheet";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Icon } from "@/ui/Icon";
import { AText } from "@/ui/kit/Text";
import type { DetailsTab } from "@/ui/search/detailsTabs";

import { StartThreadHost } from "./StartThreadSheet";
import { writeAccess } from "./threadAccess";

/**
 * The actions at the end of a channel's header on a phone (web:
 * ChannelHeader, phone layout): Search, Threads (text channels), and one
 * "More" sheet with pinned messages, members, notifications, the thread's
 * archive and lock, and channel settings. Also hosts the start-thread sheet
 * for this channel, so `startThread(channelId, messageId)` works from the
 * message sheet of the screen it is placed in.
 *
 * `onNotifications`: the bell row of the More sheet (the chat screen opens
 * the channel's notification levels); it runs after the More sheet closed.
 * Members: a server channel opens the member list page, a group its
 * members tab.
 *
 * A direct message has no More sheet, like the web on a phone: its pins
 * and notifications are on the details screen (the name opens it). Only on
 * a very narrow phone (under 360 px) does the video call move into one
 * (`videoCall`), so the name keeps its room.
 */
export function ChannelHeaderActions({
  channelId,
  onNotifications,
  videoCall,
  wide,
  members,
  searchField,
}: {
  channelId: string;
  onNotifications?: () => void;
  videoCall?: () => void;
  /** a tablet: every action is its own icon, as the web's wider header (settings, threads, pins, members, search); no More sheet */
  wide?: boolean;
  /** the member list button, placed before Search */
  members?: ReactNode;
  /** a desktop-wide window: Search is a field, not an icon (web SearchBox, 200 × 32) */
  searchField?: boolean;
}) {
  const { t } = useLingui();
  const selfId = useSelfId();
  const channel = useChannel(channelId);
  const f = useFields(
    channel,
    (c) => ({
      type: c.type,
      serverId: c.serverId || undefined,
      isThread: c.isThread,
      isForum: c.isForum,
      isVoice: c.isVoice,
      archived: !!c.thread?.archived,
      locked: !!c.thread?.locked,
      moderator: c.havePermission("ManageMessages"),
      owner: c.thread?.ownerId === selfId,
      writable: c.isThread ? writeAccess(c) === "allowed" : false,
      settings: (c.type === "Group" || !!c.serverId) && c.orPermission("ManageChannel", "ManagePermissions"),
    }),
    [selfId],
  );
  const [more, setMore] = useState(false);
  if (!f) return null;

  const canListThreads = f.type === "TextChannel" && !f.isVoice && !f.isThread && !f.isForum;
  const hasMembers = f.type !== "SavedMessages" && f.type !== "DirectMessage";
  /** anyone who can manage messages, or the owner of a thread still open */
  const canManageThread = f.isThread && (f.moderator || (f.owner && f.writable));
  const canLock = f.isThread && f.moderator;

  const details = (tab: DetailsTab) => router.push({ pathname: "/channel-details/[id]", params: { id: channelId, tab } });
  const fromMore = (fn: () => void) => () => {
    setMore(false);
    fn();
  };
  const edit = (data: { archived?: boolean; locked?: boolean }) => {
    setMore(false);
    channel?.editThread(data).catch((err) => showAppDialog({ title: t`It didn't work`, text: describeError(err), confirm: t`OK`, cancel: false, danger: false, onConfirm: () => {} }));
  };

  const dm = f.type === "DirectMessage";
  const rows: { key: string; node: (first: boolean) => ReactNode }[] = [];
  if (videoCall) rows.push({ key: "video", node: (first) => <GroupRow first={first} testID="header-more-video-call" icon="video-camera" label={t`Start a video call`} onPress={fromMore(videoCall)} /> });
  if (!dm) rows.push({ key: "pins", node: (first) => <GroupRow first={first} testID="header-more-pins" icon="push-pin" label={t`Pinned messages`} chevron onPress={fromMore(() => details("pins"))} /> });
  if (hasMembers) rows.push({ key: "members", node: (first) => <GroupRow first={first} testID="header-more-members" icon="users" label={t`Member list`} chevron onPress={fromMore(() => (f.serverId ? openMemberList(f.serverId, channelId) : details("members")))} /> });
  if (onNotifications && !dm) rows.push({ key: "bell", node: (first) => <GroupRow first={first} testID="header-more-notifications" icon="bell" label={t`Notifications`} chevron onPress={fromMore(onNotifications)} /> });
  if (canManageThread)
    rows.push({ key: "archive", node: (first) => <GroupRow first={first} testID="header-more-archive" icon="archive" label={f.archived ? t`Reopen thread` : t`Archive thread`} onPress={() => edit({ archived: !f.archived })} /> });
  if (canLock)
    rows.push({ key: "lock", node: (first) => <GroupRow first={first} testID="header-more-lock" icon="lock-simple" label={f.locked ? t`Unlock thread` : t`Lock thread`} onPress={() => edit({ locked: !f.locked })} /> });
  if (f.settings)
    rows.push({
      key: "settings",
      node: (first) => <GroupRow first={first} testID="header-more-settings" icon="gear-six" label={t`Channel settings`} chevron onPress={fromMore(() => router.push({ pathname: "/channel-settings/[id]", params: { id: channelId } }))} />,
    });

  const search = () => router.push({ pathname: "/search/[id]", params: { id: channelId } });
  if (wide) {
    const settings = () => router.push({ pathname: "/channel-settings/[id]", params: { id: channelId } });
    return (
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {f.settings ? <HeaderButton testID="header-settings" icon="gear-six" label={t`Channel settings`} onPress={settings} /> : null}
        {canManageThread ? (
          <HeaderButton testID="header-archive" icon="archive" label={f.archived ? t`Reopen thread` : t`Archive thread`} onPress={() => edit({ archived: !f.archived })} />
        ) : null}
        {canLock ? <HeaderButton testID="header-lock" icon="lock-simple" label={f.locked ? t`Unlock thread` : t`Lock thread`} onPress={() => edit({ locked: !f.locked })} /> : null}
        {canListThreads ? <HeaderButton testID="header-threads" icon="chat-circle" label={t`Threads`} onPress={() => details("threads")} /> : null}
        {!dm ? <HeaderButton testID="header-pins" icon="push-pin" label={t`Pinned messages`} onPress={() => details("pins")} /> : null}
        {members}
        {searchField ? (
          <SearchBox label={t`Search`} onPress={search} />
        ) : (
          <HeaderButton testID="header-search" icon="magnifying-glass" label={t`Search messages`} onPress={search} />
        )}
        {canListThreads ? <StartThreadHost channelId={channelId} /> : null}
      </View>
    );
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {members}
      {/* phones (owner, 2026-12-01): only Search and More. Search opens the channel's
          page: message search on top, then members, media, pins, threads, links, files */}
      <HeaderButton testID="header-search" icon="magnifying-glass" label={t`Search`} onPress={() => router.push({ pathname: "/channel-details/[id]", params: { id: channelId } })} />
      {rows.length ? (
        <>
          <HeaderButton testID="header-more" icon="dots-three" label={t`More`} onPress={() => setMore(true)} />
          <Sheet visible={more} onClose={() => setMore(false)} testID="header-more-sheet">
            <RowGroup>{rows.map((row, i) => <View key={row.key}>{row.node(i === 0)}</View>)}</RowGroup>
          </Sheet>
        </>
      ) : null}
      {canListThreads ? <StartThreadHost channelId={channelId} /> : null}
    </View>
  );
}

/**
 * A field that opens the search page (web SearchBox): 200 px in a desktop-wide
 * header; `full` fills its row, 40 px high (the channel page on a phone)
 */
export function SearchBox({ label, onPress, full, testID = "header-search" }: { label: string; onPress: () => void; full?: boolean; testID?: string }) {
  const { palette } = useTheme();
  return (
    <HoverPress
      testID={testID}
      accessibilityRole="search"
      accessibilityLabel={label}
      onPress={onPress}
      // 44 px to tap, the 32 px field drawn inside
      style={{ minHeight: 44, justifyContent: "center", marginStart: full ? 0 : 4 }}
    >
      {({ hovered }) => (
        <View
          style={{
            width: full ? "100%" : 200,
            height: full ? 40 : 32,
            paddingHorizontal: full ? 12 : 10,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: hovered ? palette.borderStrong : palette.borderSubtle,
            backgroundColor: palette.field,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <AText variant="label" color={palette.muted} numberOfLines={1} style={{ flex: 1 }}>
            {label}
          </AText>
          <Icon name="magnifying-glass" size="md" color={palette.iconMuted} />
        </View>
      )}
    </HoverPress>
  );
}
