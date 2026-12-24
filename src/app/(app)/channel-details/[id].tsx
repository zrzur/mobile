import { useLingui } from "@lingui/react/macro";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactElement, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, type ScrollViewInstance, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Loading } from "@/ui/kit";
import { useChannel, useFields } from "@/client/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { ChannelMenu } from "@/ui/app/ChannelMenu";
import { AText , ParagraphText } from "@/ui/kit/Text";
import { Icon } from "@/ui/Icon";
import { isRTL } from "@/ui/kit/direction";
import { PressableRow } from "@/ui/kit/Press";
import { IconButton } from "@/ui/kit/IconButton";
import { type DetailsTab, centredScrollX, detailsTabs, pickTab, stripOffset } from "@/ui/search/detailsTabs";
import { FindsList } from "@/ui/search/FindsList";
import { PinsList } from "@/ui/search/PinsList";
import { GroupMemberList, MemberList } from "@/ui/profile/MemberList";
import { ThreadsList } from "@/ui/threads/ThreadsList";
import { radius } from "@/theme/tokens";

/**
 * The way in to message search, drawn as the app's search field (SearchField:
 * 44 px, the field frame, the magnifier at the start); a tap opens the search page.
 */
function SearchEntry({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  const { palette } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="search" accessibilityLabel={label} onPress={onPress}>
      {({ pressed }) => (
        <View
          style={{
            minHeight: 44,
            paddingHorizontal: 12,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            borderRadius: radius.lg,
            backgroundColor: palette.input,
            borderWidth: 1,
            borderColor: pressed ? palette.fieldBorderHover : palette.fieldBorder,
          }}
        >
          <Icon name="magnifying-glass" size="menu" color={palette.muted} />
          <AText variant="body" color={palette.muted} numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            {label}
          </AText>
        </View>
      )}
    </Pressable>
  );
}

/**
 * The invite row (web ChannelDetailsPhone `Group` + `Row`): a box of one row
 * (the desktop's box: radius 16, the box fill, a 1 px card edge), 52 px,
 * 22 px icon, 16/500 words, a caret at the end.
 */
function InviteRow({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <View style={{ borderRadius: radius.box, borderWidth: 1, borderColor: palette.cardBorder, overflow: "hidden", backgroundColor: palette.field }}>
      <PressableRow
        testID={testID}
        accessibilityRole="button"
        highlight={palette.navSelected}
        delay={0}
        onPress={onPress}
        style={{ minHeight: 52, paddingVertical: 8, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 14 }}
      >
        <Icon name="user-plus" size="xl" color={palette.iconNeutral} />
        <AText variant="bodyLarge" weight="medium" color={palette.fg} numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
          {label}
        </AText>
        <Icon name="caret-right" size="md" color={palette.iconMuted} />
      </PressableRow>
    </View>
  );
}

/**
 * Members (web ChannelDetailsPhone `members`): the invite row, then the
 * member list in one filled box; the head and the tabs scroll with it.
 */
function MembersTab({ channelId, header }: { channelId: string; header: ReactElement }) {
  const { t } = useLingui();
  const channel = useChannel(channelId);
  const info = useFields(channel, (c) => ({
    group: c.type === "Group",
    serverId: c.serverId,
    invite: !!c.server && c.havePermission("InviteOthers"),
    addToGroup: c.type === "Group" && c.havePermission("InviteOthers"),
  }));
  // 16 px in from the sides (the page's side padding), 12 px between the invite row and the list
  const top = (
    <View>
      {header}
      <View style={{ paddingTop: 12, paddingHorizontal: 16, paddingBottom: info?.invite || info?.addToGroup ? 12 : 0 }}>
        {info?.invite && info.serverId ? (
          <InviteRow testID="details-invite" label={t`Invite members`} onPress={() => router.push({ pathname: "/invite/[serverId]", params: { serverId: info.serverId! } })} />
        ) : info?.addToGroup ? (
          // a group has no invite link: its people are added from your friends
          <InviteRow testID="details-add-to-group" label={t`Add friends to group`} onPress={() => router.push({ pathname: "/new-group", params: { group: channelId } })} />
        ) : null}
      </View>
    </View>
  );
  return (
    <View testID="details-members" style={{ flex: 1 }}>
      {info?.group ? <GroupMemberList channelId={channelId} header={top} boxed /> : info?.serverId ? <MemberList serverId={info.serverId} channelId={channelId} header={top} boxed /> : top}
    </View>
  );
}

/**
 * Phones: everything about a channel on one screen (web: ChannelDetailsPhone):
 *
 * [back]       [search] [notifications] [settings]
 * # name
 * Text channel · Server
 * the channel's description
 * Members · Media · Pins · Threads · Links · Files
 *
 * `tab` opens a tab directly (the header's Threads, the More sheet's pins
 * and members).
 */
export default function ChannelDetails() {
  const { id, tab: wanted } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { t } = useLingui();
  const { palette } = useTheme();
  const channel = useChannel(id);
  const head = useFields(channel, (c) => ({
    type: c.type,
    // a group or DM can hold a call, but only a server channel is a voice channel
    isVoice: c.isVoice && c.type === "TextChannel",
    isThread: c.isThread,
    isForum: c.isForum,
    name: c.type === "DirectMessage" ? (c.recipient?.displayName ?? c.recipient?.username ?? "") : c.type === "SavedMessages" ? "" : (c.name ?? ""),
    description: c.description ?? "",
    server: c.server?.name,
    // web canOpenSettings: a group, or a server's channel, to someone who manages it
    canSettings: (c.type === "Group" || !!c.serverId) && c.orPermission("ManageChannel", "ManagePermissions"),
  }));
  const tabs = head ? detailsTabs(head) : [];
  const [chosen, setChosen] = useState<DetailsTab | undefined>(undefined);
  const [bell, setBell] = useState(false);
  const tab = tabs.length ? pickTab(tabs, chosen ?? wanted) : undefined;
  const tabsRef = useRef<ScrollViewInstance>(null);
  const tabX = useRef<Record<string, { x: number; width: number }>>({});
  const strip = useRef({ width: 0, content: 0 });
  // the tabs scroll with the page and mount again with each tab's list: keep where the strip was
  const stripX = useRef<number | null>(null);
  const showStrip = (animated: boolean) => {
    if (stripX.current === null || !strip.current.width) return;
    tabsRef.current?.scrollTo({ x: stripOffset(stripX.current, strip.current.width, strip.current.content, Platform.OS === "web" && isRTL()), animated });
  };

  const labels: Record<DetailsTab, string> = {
    members: t`Members`,
    media: t`Media`,
    pins: t`Pins`,
    threads: t`Threads`,
    links: t`Links`,
    files: t`Files`,
  };
  const what = !head
    ? ""
    : head.isVoice
      ? t`Voice channel`
      : head.type === "Group"
        ? t`Group`
        : head.type === "DirectMessage"
          ? t`Direct message`
          : head.type === "SavedMessages"
            ? t`Only you can see your notes.`
            : t`Text channel`;
  const kind = head?.server ? [what, head.server] : [what];
  const name = head?.type === "SavedMessages" ? t`Saved notes` : (head?.name ?? "");

  const header = (
    <View>
      {/* the way in to message search: the phone header's Search opens this page */}
      <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 10 }}>
        <SearchEntry testID="details-search" label={t`Search messages`} onPress={() => router.push({ pathname: "/search/[id]", params: { id } })} />
      </View>
      {/* web Head: 4 px under the top bar, 18 px in, 14 px above the tabs */}
      <View style={{ paddingTop: 4, paddingHorizontal: 18, paddingBottom: 14, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
          {/* the kind's own mark: notes, a person, a group, a voice room or a text channel */}
          <Icon
            name={head?.isVoice ? "speaker-high" : head?.type === "SavedMessages" ? "notebook" : head?.type === "DirectMessage" ? "at" : head?.type === "Group" ? "users" : "hash"}
            size="xl"
            color={palette.muted}
          />
          <AText autoDir variant="title" weight="bold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }} accessibilityRole="header" testID="details-name">
            {name}
          </AText>
        </View>
        {/* web Kind: each part on its own, a dot between, wrapping as a whole */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 6 }}>
          {kind.map((part, index) => (
            <View key={index} style={{ flexDirection: "row", columnGap: 6 }}>
              {index > 0 ? (
                <AText variant="smallLoose" color={palette.muted} aria-hidden>
                  {"·"}
                </AText>
              ) : null}
              <AText autoDir variant="smallLoose" color={palette.muted}>
                {part}
              </AText>
            </View>
          ))}
        </View>
        {head?.description ? (
          <ParagraphText variant="labelLoose" color={palette.fg2} containerStyle={{ marginTop: 4 }} testID="details-description">
            {head.description}
          </ParagraphText>
        ) : null}
      </View>
      {/* web Tabs: 4 px apart, each 10 px across; the chosen one in the primary ink with the accent bar over the line.
          The row keeps 16 px at both ends inside one view (an end padding on a horizontal
          content container is not kept on Android, so the last tab met the screen edge). */}
      <ScrollView
        ref={tabsRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        accessibilityLabel={t`Channel details`}
        onLayout={(e) => {
          strip.current.width = e.nativeEvent.layout.width;
          showStrip(false);
        }}
        onContentSizeChange={(w) => {
          strip.current.content = w;
          showStrip(false);
        }}
        style={{ flexGrow: 0, borderBottomWidth: 1, borderBottomColor: palette.borderSubtle }}
      >
        <View style={{ flexDirection: "row", paddingHorizontal: 16, gap: 4 }}>
          {tabs.map((item) => {
            const on = item === tab;
            return (
              <Pressable
                key={item}
                testID={`details-tab-${item}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onLayout={(e) => {
                  tabX.current[item] = { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width };
                }}
                onPress={() => {
                  setChosen(item);
                  const at = tabX.current[item];
                  if (!at) return;
                  stripX.current = centredScrollX(at.x, at.width, strip.current.width, strip.current.content);
                  showStrip(true);
                }}
                style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: "center" }}
              >
                <AText variant="bodyTight" weight={on ? "semibold" : "medium"} color={on ? palette.fg : palette.muted} numberOfLines={1}>
                  {labels[item]}
                </AText>
                {on ? <View style={{ position: "absolute", start: 10, end: 10, bottom: -1, height: 2, borderRadius: radius.bar, backgroundColor: palette.accent }} /> : null}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      {/* web Top: no title on a phone, 56 px under an 8 px gap, 6 px in, no line under it */}
      <View style={{ minHeight: 64, paddingTop: 8, paddingHorizontal: 6, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: palette.frame }}>
        <IconButton size="xl" color={palette.fg2} testID="header-back" icon="arrow-left" label={t`Back`} onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))} />
        <View style={{ flex: 1 }} />
        {head && head.type !== "SavedMessages" ? <IconButton size="xl" color={palette.fg2} testID="details-notifications" icon="bell" label={t`Notifications`} onPress={() => setBell(true)} /> : null}
        {head?.canSettings ? (
          <IconButton size="xl" color={palette.fg2} testID="channel-details-settings" icon="gear-six" label={t`Channel settings`} onPress={() => router.push({ pathname: "/channel-settings/[id]", params: { id } })} />
        ) : null}
      </View>
      {!head || !tab ? (
        <View style={{ margin: 16 }}>
          <Loading />
        </View>
      ) : tab === "members" ? (
        <MembersTab key="members" channelId={id} header={header} />
      ) : tab === "pins" ? (
        <PinsList key="pins" channelId={id} header={header} />
      ) : tab === "threads" ? (
        <ThreadsList key="threads" channelId={id} header={header} />
      ) : (
        <FindsList key={tab} channelId={id} kind={tab} header={header} />
      )}
      {bell ? <ChannelMenu channelId={id} visible startPage="level" onClose={() => setBell(false)} /> : null}
    </SafeAreaView>
  );
}
