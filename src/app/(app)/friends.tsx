import { useLingui } from "@lingui/react/macro";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import type { User } from "@zrzur/sdk/solid";
import { router, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";

import { describeError } from "@/auth/errorText";
import { useClient } from "@/client/ClientProvider";
import { useFields } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { showError } from "@/ui/kit/toast";
import { usePullRefresh } from "@/ui/kit/PullRefresh";
import { CountBadge, ScreenHeader, SearchField } from "@/ui/app/parts";
import { PhoneTabs } from "@/ui/app/PhoneTabs";
import { useWide } from "@/ui/app/useWide";
import { YouSheet } from "@/ui/app/YouSheet";
import { useScrollToTop } from "@/ui/kit/scrollToTop";
import { Sheet } from "@/ui/kit/Sheet";
import { TextField } from "@/ui/auth/parts";
import { AText } from "@/ui/kit/Text";
import { Icon } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { IconButton } from "@/ui/kit/IconButton";
import { EmptyState, NoteBox } from "@/ui/kit/States";

import { type FriendPerson, type FriendTab, errorType, friendGroups, isUserId, statusLine } from "@/ui/profile/logic";
import { type Mood, MOODS } from "@/ui/profile/moods";
import { ProfileAvatar } from "@/ui/profile/parts";
import { openProfile, openUserMenu } from "@/ui/profile/store";
import { StepButton } from "@/ui/profile/StepPanel";
import { HEX, contrast } from "@/ui/profile/theme";
import { nameFontStyle } from "@/ui/settings/user/profile-look";
import { KeyboardSafeScreen, keyboardScrollProps } from "@/ui/kit/keyboard";
import { customStatusEmoji, StatusText } from "@/ui/profile/StatusText";
import { radius } from "@/theme/tokens";
import { useSpamFriendsKey } from "@/ui/shield/store";

type Kind = "friend" | "incoming" | "outgoing" | "blocked";
type Row =
  | { type: "heading"; key: string; title: string; count: number; first: boolean }
  | { type: "person"; key: string; id: string; kind: Kind; first: boolean; last: boolean }
  | { type: "spam"; key: string; count: number; open: boolean };

/**
 * One person with the actions of their kind (web Friends Person, phone): a
 * 62 px row in a filled group, a hairline after the avatar. The row opens the
 * profile; its actions sit beside it, never inside its button.
 */
const Person = memo(function Person({ user, kind, first, last }: { user: User; kind: Kind; first: boolean; last: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const [down, setDown] = useState(false);
  const [busy, setBusy] = useState(false);
  const f = useFields(user, (u) => ({
    name: u.displayName,
    avatar: u.animatedAvatarURL,
    presence: u.presence as string,
    online: u.online,
    status: statusLine(u.statusEmoji, u.status?.text),
    statusCustom: customStatusEmoji(u.statusEmoji),
    decoration: u.style?.decoration,
    font: u.style?.name_font,
    colour: u.style?.name_colour?.[0],
  }));
  if (!f) return null;
  const status =
    kind === "incoming"
      ? t`Incoming friend request`
      : kind === "outgoing"
        ? t`Outgoing friend request`
        : kind === "blocked"
          ? t`Blocked`
          : f.status ||
            // a status of an emoji only shows the emoji alone
            (f.statusCustom ? "" : f.online ? (f.presence === "Busy" ? t`Do not disturb` : f.presence === "Idle" ? t`Idle` : f.presence === "Focus" ? t`Focus` : t`Online`) : t`Offline`);
  const message = async () => {
    const dm = await user.openDM();
    router.push({ pathname: "/channel/[id]", params: { id: dm.id } });
  };
  // one answer at a time: a double tap sends nothing twice; a failure says why
  const run = (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    void action()
      .catch(showError)
      .finally(() => setBusy(false));
  };
  // a picked name colour only where it reads on the group
  const nameColour = f.colour && HEX.test(f.colour) && HEX.test(palette.field) && contrast(f.colour, palette.field) >= 4.5 ? f.colour : palette.fg;
  return (
    <View
      style={{
        marginHorizontal: 16,
        flexDirection: "row",
        alignItems: "center",
        height: 62,
        // web Friends row: 14 px in; the end keeps 8 so the 44 px buttons overhang their 36 px faces
        paddingStart: 14,
        paddingEnd: 8,
        gap: 12,
        backgroundColor: down ? palette.navSelected : palette.field,
        borderTopStartRadius: first ? radius.lg : 0,
        borderTopEndRadius: first ? radius.lg : 0,
        borderBottomStartRadius: last ? radius.lg : 0,
        borderBottomEndRadius: last ? radius.lg : 0,
      }}
    >
      {first ? null : <View pointerEvents="none" style={{ position: "absolute", top: 0, start: 62, end: 14, height: 1, backgroundColor: palette.divider }} />}
      <Pressable
        testID="friend-row"
        accessibilityRole="button"
        accessibilityLabel={f.name}
        accessibilityHint={status}
        onPress={() => openProfile(user.id)}
        onLongPress={() => openUserMenu(user.id)}
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        style={{ flex: 1, minWidth: 0, alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 12 }}
      >
        <ProfileAvatar url={f.avatar} name={f.name} size={36} decoration={f.decoration} presence={kind === "friend" ? f.presence : undefined} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AText autoDir variant="bodyTight" weight="semibold" color={nameColour} numberOfLines={1} style={nameFontStyle(f.font)}>
            {f.name}
          </AText>
          <StatusText custom={kind === "friend" ? f.statusCustom : undefined} autoDir testID="friend-status" variant="small" color={palette.muted} numberOfLines={1}>
            {status}
          </StatusText>
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {kind === "friend" ? <IconButton size="menu" color={palette.iconNeutral} testID="friend-message" icon="chat-circle" label={t`Message`} onPress={() => run(message)} disabled={busy} /> : null}
        {kind === "incoming" ? (
          <>
            <IconButton size="menu" color={palette.iconNeutral} testID="friend-accept" icon="check" label={t`Accept`} disabled={busy} onPress={() => run(() => user.addFriend())} />
            <IconButton size="menu" color={palette.iconNeutral} testID="friend-ignore" icon="x" label={t`Ignore`} disabled={busy} onPress={() => run(() => user.removeFriend())} />
          </>
        ) : null}
        {kind === "outgoing" ? <IconButton size="menu" color={palette.iconNeutral} testID="friend-cancel" icon="x" label={t`Cancel request`} disabled={busy} onPress={() => run(() => user.removeFriend())} /> : null}
        {kind === "blocked" ? <Button testID="friend-unblock" size="sm" variant="tonal" label={t`Unblock`} disabled={busy} onPress={() => run(() => user.unblockUser())} /> : null}
        <IconButton size="menu" color={palette.iconNeutral} testID="friend-more" icon="dots-three-vertical" label={t`More`} onPress={() => openUserMenu(user.id)} />
      </View>
    </View>
  );
});

function PersonById({ id, kind, first, last }: { id: string; kind: Kind; first: boolean; last: boolean }) {
  const client = useClient();
  const user = useSolid(useCallback(() => client.users.get(id), [client, id]));
  return user ? <Person user={user} kind={kind} first={first} last={last} /> : null;
}

/** Add a new friend by username (web AddFriend dialog) */
function AddFriendSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const client = useClient();
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { palette } = useTheme();
  const close = () => {
    setUsername("");
    setError(undefined);
    onClose();
  };
  const send = async () => {
    const name = username.trim();
    if (!name || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await client.api.post("/users/friend" as never, { username: name } as never);
      close();
    } catch (err) {
      setError(errorType(err) === "OfficialAccount" ? t`This is an official Zrzur account. It can't be added.` : describeError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={close} testID="add-friend-sheet">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name="user-plus" size="lg" color={palette.accentText} />
        <AText variant="subheadingTight" weight="bold" color={palette.header} accessibilityRole="header" style={{ flex: 1 }}>
          {t`Add a new friend`}
        </AText>
      </View>
      <TextField
        label={t`Username`}
        placeholder={t`username`}
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        returnKeyType="send"
        onSubmitEditing={() => void send()}
        testID="friends-username"
      />
      {error ? <NoteBox tone="danger">{error}</NoteBox> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <StepButton testID="friends-close" label={t`Close`} onPress={close} />
        <StepButton testID="friends-send" tone="primary" label={t`Send request`} busy={busy} disabled={!username.trim()} onPress={() => void send()} />
      </View>
    </Sheet>
  );
}

/** Calm empty state (kit EmptyState): the mood, one line of context, one action */
function Empty({ mood, title, description, action, onAction }: { mood: Mood; title: string; description?: string; action?: string; onAction?: () => void }) {
  const { palette } = useTheme();
  const wide = useWide();
  return (
    // a phone on its side is short: the note scrolls and its button ends above the floating tab bar
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingBottom: wide ? 0 : 72 }}>
      <EmptyState
        testID="friends-empty"
        art={
          <View style={{ marginBottom: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <SvgXml xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path fill="${palette.header}" fill-rule="evenodd" d="${MOODS[mood]}"/></svg>`} width={64} height={64} />
          </View>
        }
        title={title}
        text={description}
        action={action && onAction ? <Button testID="friends-empty-action" size="sm" variant="tonal" label={action} onPress={onAction} /> : undefined}
      />
    </ScrollView>
  );
}

/** Friends: online, all, pending (incoming, outgoing), blocked; search; add by username */
export default function Friends() {
  const { add, profile } = useLocalSearchParams<{ add?: string; profile?: string }>();
  const { t } = useLingui();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const client = useClient();
  const [tab, setTab] = useState<FriendTab>("online");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(add === "1");
  const [linkError, setLinkError] = useState(false);
  // a phone: Friends is a tab (its bar stays, no back arrow); a tablet opens it in the page pane
  const wide = useWide();
  const [you, setYou] = useState(false);
  const list = useRef<FlashListRef<Row>>(null);
  useScrollToTop("friends", list);

  // `/friends?profile=<id>`, the link of a friend-request notification
  useEffect(() => {
    if (!profile) return;
    const id = profile.trim();
    router.setParams({ profile: undefined });
    const known = isUserId(id) ? client.users.get(id) : undefined;
    const found = known ? Promise.resolve(known) : isUserId(id) ? client.users.fetch(id) : Promise.reject(new Error("not an id"));
    found.then((u) => openProfile(u.id)).catch(() => setLinkError(true));
  }, [profile, client]);

  const snapshot = useSolid(
    useCallback(
      () =>
        JSON.stringify(
          client.users
            .filter((u) => u.relationship !== "None" && u.relationship !== "User")
            .map((u): FriendPerson => ({ id: u.id, name: u.displayName, username: u.username, relationship: u.relationship, online: u.online })),
        ),
      [client],
    ),
  );
  const everyone = useMemo(() => JSON.parse(snapshot) as FriendPerson[], [snapshot]);
  // friend requests in the Spam folder (proposal 0026): shown on request, never counted
  const spamKey = useSpamFriendsKey();
  const [showSpam, setShowSpam] = useState(false);
  const [people, spamPeople] = useMemo(() => {
    const spam = new Set(spamKey ? spamKey.split(",") : []);
    const isSpam = (p: FriendPerson) => p.relationship === "Incoming" && spam.has(p.id);
    return [everyone.filter((p) => !isSpam(p)), everyone.filter(isSpam)];
  }, [everyone, spamKey]);
  const pending = people.filter((p) => p.relationship === "Incoming").length;
  const groups = friendGroups(people, tab, query);
  const spamIds = friendGroups(spamPeople, "pending", query).find((g) => g.kind === "incoming")?.ids ?? [];
  const titles: Record<Kind, string> = {
    friend: tab === "online" ? t`Online` : t`All friends`,
    incoming: t`Incoming`,
    outgoing: t`Outgoing`,
    blocked: t`Blocked`,
  };
  const rows: Row[] = [];
  for (const g of groups) {
    if (!g.ids.length) continue;
    rows.push({ type: "heading", key: `h:${g.kind}`, title: titles[g.kind], count: g.ids.length, first: rows.length === 0 });
    g.ids.forEach((id, i) => rows.push({ type: "person", key: `${g.kind}:${id}`, id, kind: g.kind, first: i === 0, last: i === g.ids.length - 1 }));
  }
  if (tab === "pending" && spamIds.length) {
    rows.push({ type: "spam", key: "spam", count: spamIds.length, open: showSpam });
    if (showSpam)
      spamIds.forEach((id, i) => rows.push({ type: "person", key: `spam:${id}`, id, kind: "incoming", first: i === 0, last: i === spamIds.length - 1 }));
  }
  // pull to refresh: the people listed here again (names, pictures, status)
  const pull = usePullRefresh(async () => {
    const ids = rows.filter((r): r is Extract<Row, { type: "person" }> => r.type === "person").slice(0, 100).map((r) => r.id);
    await Promise.all(ids.map((id) => client.api.get(`/users/${id as ""}` as never).then((data) => client.users.getOrCreate(id, data as never), () => undefined)));
  });
  const searching = !!query.trim();
  const openAdd = () => setAdding(true);
  const empty =
    tab === "online" ? (
      <Empty mood={searching ? "look-down" : "sleepy"} title={searching ? t`No one matches that search` : t`No friends online right now`} description={searching ? undefined : t`When your friends come online, they show up here.`} action={searching ? undefined : t`Add a friend`} onAction={openAdd} />
    ) : tab === "all" ? (
      <Empty mood={searching ? "look-down" : "relaxed"} title={searching ? t`No one matches that search` : t`Your friends list is empty`} description={searching ? undefined : t`Add people by their username to chat, call and play together.`} action={searching ? undefined : t`Add friend`} onAction={openAdd} />
    ) : tab === "pending" ? (
      <Empty mood="look-up" title={t`No pending requests`} description={t`Friend requests you send or receive wait here.`} />
    ) : (
      <Empty mood="focused" title={t`You haven't blocked anyone`} description={t`Blocked people can't message you or send requests.`} />
    );

  const tabs: [FriendTab, string][] = [
    ["online", t`Online`],
    ["all", t`All`],
    ["pending", t`Pending`],
    ["blocked", t`Blocked`],
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      {wide ? (
        <ScreenHeader back>
          <AText variant="bodyLargeTight" weight="semibold" color={palette.header} style={{ flex: 1 }} accessibilityRole="header">
            {t`Friends`}
          </AText>
          {/* the action in words, not an icon in a coloured square */}
          <Button label={t`Add friend`} icon="user-plus" variant="tonal" size="sm" onPress={openAdd} testID="friends-add" />
        </ScreenHeader>
      ) : (
        // a tab's title, as Notifications and Messages
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, paddingEnd: 16, paddingStart: 16 }}>
          <AText variant="titleTight" weight="bold" color={palette.header} accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
            {t`Friends`}
          </AText>
          <Button label={t`Add friend`} icon="user-plus" variant="tonal" size="sm" onPress={openAdd} testID="friends-add" />
        </View>
      )}
      {/* phones: the filters and the search take their own rows under the title */}
      <View style={{ gap: 8, paddingTop: 8, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: palette.borderSubtle }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          accessibilityRole="tablist"
          accessibilityLabel={t`Friends filter`}
          contentContainerStyle={{ gap: 4, paddingHorizontal: 16 }}
        >
          {tabs.map(([value, label]) => (
            <Chip key={value} tab testID={`friends-tab-${value}`} label={label} selected={tab === value} end={value === "pending" && pending ? <CountBadge count={pending} /> : null} onPress={() => setTab(value)} />
          ))}
        </ScrollView>
        <View style={{ flexDirection: "row", marginHorizontal: 16 }}>
          <SearchField value={query} onChange={setQuery} placeholder={t`Search`} testID="friends-search" />
        </View>
      </View>
      {linkError ? (
        <View style={{ marginHorizontal: 16, marginTop: 12 }}>
          <NoteBox tone="danger">{t`This profile could not be opened. The account may no longer exist.`}</NoteBox>
        </View>
      ) : null}
      {/* the list and the empty state end above the keyboard */}
      <KeyboardSafeScreen inset={insets.bottom}>
      {rows.length ? (
        <FlashList<Row>
          ref={list}
          data={rows}
          refreshControl={pull.control}
          onScroll={pull.onScroll}
          scrollEventThrottle={16}
          {...keyboardScrollProps}
          keyExtractor={(r) => r.key}
          getItemType={(r) => r.type}
          renderItem={({ item }) =>
            item.type === "spam" ? (
              <View style={{ paddingTop: 20, paddingBottom: 8, paddingHorizontal: 16, alignItems: "flex-start" }}>
                <Button
                  label={item.open ? t`Hide spam requests` : t`Show spam requests (${item.count})`}
                  icon="warning-octagon"
                  variant="ghost"
                  size="sm"
                  onPress={() => setShowSpam((value) => !value)}
                  testID="friends-spam-toggle"
                />
                {item.open ? (
                  <AText variant="caption" color={palette.fg2} style={{ marginTop: 4, marginHorizontal: 4 }}>
                    {t`Requests from accounts that look like mass senders. They don't notify you. Accept one to move it to your conversations.`}
                  </AText>
                ) : null}
              </View>
            ) : item.type === "heading" ? (
              <View style={{ paddingTop: item.first ? 16 : 24, paddingBottom: 8, paddingHorizontal: 20 }}>
                <AText variant="caption" weight="semibold" color={palette.muted} accessibilityRole="header">
                  {`${item.title} — ${item.count}`}
                </AText>
              </View>
            ) : (
              <PersonById id={item.id} kind={item.kind} first={item.first} last={item.last} />
            )
          }
          // a phone: the last row ends above the floating tab bar
          contentContainerStyle={{ paddingBottom: wide ? 24 : 96 }}
        />
      ) : (
        empty
      )}
      </KeyboardSafeScreen>
      <AddFriendSheet visible={adding} onClose={() => setAdding(false)} />
      {wide ? null : <PhoneTabs current="friends" onYou={() => setYou(true)} />}
      {wide ? null : <YouSheet visible={you} onClose={() => setYou(false)} />}
    </SafeAreaView>
  );
}
