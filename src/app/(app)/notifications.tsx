import { Trans, useLingui } from "@lingui/react/macro";
import type { Message, User } from "@zrzur/sdk/solid";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, type ScrollViewInstance, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { RowGroup } from "@/ui/kit";
import { clock, shortDate } from "@/chat/time";
import { useClient } from "@/client/ClientProvider";
import { mixHex } from "@/client/connection";
import { useSolid } from "@/sdk/bridge";
import { fontFamily } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeProvider";
import { showError } from "@/ui/kit/toast";
import { CenterNote, HeaderButton } from "@/ui/app/parts";
import { PhoneTabs } from "@/ui/app/PhoneTabs";
import { useWide } from "@/ui/app/useWide";
import { YouSheet } from "@/ui/app/YouSheet";
import { useScrollToTop } from "@/ui/kit/scrollToTop";
import { AText } from "@/ui/kit/Text";
import { isolate } from "@/ui/kit/bidi";
import { Button } from "@/ui/kit/Button";
import { Chip } from "@/ui/kit/Chip";
import { haptics } from "@/ui/kit/haptics";
import { PressableRow, PressScale } from "@/ui/kit/Press";
import { usePullRefresh } from "@/ui/kit/PullRefresh";
import { SkeletonRows } from "@/ui/kit/Skeleton";
import { closeSwipeRows, type SwipeAction, swipeA11y, SwipeRow } from "@/ui/kit/SwipeRow";
import { Avatar } from "@/ui/Avatar";
import { Icon, type IconName } from "@/ui/Icon";
import { channelRoute } from "@/ui/forum/channelRoute";
import { dayGroup, placeParts } from "@/ui/inbox/place";
import { openProfile } from "@/ui/profile/store";
import { savedRemindersEnabled, useArrivedReminders } from "@/chat/keep";
import { radius } from "@/theme/tokens";
import { parseMessage, type Inline } from "@/chat/markdown";
import { roleInk } from "@/chat/nameInk";

type Filter = "all" | "mentions" | "friends";

/** A name inside the sentence: isolated, so an Arabic name does not turn an English sentence around (or the reverse) */
function Bold({ v }: { v: string }) {
  const { palette } = useTheme();
  const { i18n } = useLingui();
  return <Text style={{ color: palette.fg, fontFamily: fontFamily(i18n.locale, "bold") }}>{isolate(v)}</Text>;
}

/**
 * A request's answer (web NotificationsPhone Answer): 44 px, 14 px sides,
 * radius 10, 14/600; the field's own dark fill with no hairline, the accent
 * for Accept
 */
/**
 * An answer to a friend request: 36 px, side by side in one row (Accept and
 * Decline share it, Message is an icon), so a request no longer takes half
 * a small phone's screen with three buttons on two rows
 */
function Answer({ label, onPress, primary, icon }: { label: string; onPress: () => void; primary?: boolean; icon?: IconName }) {
  const { palette } = useTheme();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={label}
      scale={0.96}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        minHeight: 36,
        minWidth: 36,
        paddingHorizontal: icon ? 0 : 12,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        flex: icon ? 0 : 1,
        backgroundColor: primary ? (pressed ? palette.accentPressed : palette.accent) : pressed ? palette.navSelected : palette.field,
      })}
    >
      {icon ? (
        <Icon name={icon} size="menu" color={palette.fg} />
      ) : (
        <AText variant="label" weight="semibold" color={primary ? palette.onAccent : palette.fg} numberOfLines={1}>
          {label}
        </AText>
      )}
    </PressScale>
  );
}

/** A mention in a preview: the web's pill (mentions.tsx), at the quote's 14/20 size */
function Pill({ label, children }: { label: string; children?: React.ReactNode }) {
  const { palette } = useTheme();
  const { i18n } = useLingui();
  return (
    <View
      style={{
        height: 20,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingStart: children ? 2 : 6,
        paddingEnd: 6,
        borderRadius: radius.card,
        backgroundColor: palette.mentionPill,
        // an inline box sits on the baseline by its bottom: lift it onto the words' middle
        transform: [{ translateY: 4 }],
      }}
    >
      {children}
      <Text numberOfLines={1} style={{ fontFamily: fontFamily(i18n.locale, "semibold"), fontSize: 14, lineHeight: 18, color: palette.mentionText }}>
        {isolate(label)}
      </Text>
    </View>
  );
}

/**
 * The mentioning message's words as the chat draws them, two lines at most
 * (web NotificationsPhone Quote: renderSimpleMarkdown): people, roles and
 * channels as pills, everything else as its plain words.
 */
function MentionQuote({ content, serverId }: { content: string; serverId?: string }) {
  const { palette } = useTheme();
  const { i18n } = useLingui();
  const client = useClient();
  const blocks = useMemo(() => parseMessage(content), [content]);
  const inline = (pieces: Inline[], key: string): React.ReactNode[] =>
    pieces.map((p, i) => {
      const k = `${key}-${i}`;
      switch (p.t) {
        case "text":
          return p.v;
        case "code":
          return p.v;
        case "bold":
          return (
            <Text key={k} style={{ fontFamily: fontFamily(i18n.locale, "bold") }}>
              {inline(p.c, k)}
            </Text>
          );
        case "italic":
          return (
            <Text key={k} style={{ fontStyle: "italic" }}>
              {inline(p.c, k)}
            </Text>
          );
        case "underline":
        case "strike":
        case "spoiler":
          return <Text key={k}>{inline(p.c, k)}</Text>;
        case "user": {
          const user = client.users.get(p.id);
          const member = serverId ? client.serverMembers.getByKey({ server: serverId, user: p.id }) : undefined;
          const name = member?.nickname ?? user?.displayName ?? user?.username ?? "…";
          return (
            <Pill key={k} label={name}>
              <Avatar url={member?.avatarURL ?? user?.avatarURL} name={name} size={16} />
            </Pill>
          );
        }
        case "role": {
          const role = serverId ? client.servers.get(serverId)?.roles.get(p.id) : undefined;
          return (
            <Pill key={k} label={role?.name ?? "…"}>
              <View style={{ width: 14, height: 14, margin: 1, borderRadius: radius.full, backgroundColor: roleInk(role?.colour) ?? palette.borderStrong }} />
            </Pill>
          );
        }
        case "channel": {
          const channel = client.channels.get(p.id);
          return (
            <Pill key={k} label={channel?.name ?? "…"}>
              <Icon name={channel?.isVoice ? "speaker-high" : "hash"} size="sm" color={palette.mentionText} />
            </Pill>
          );
        }
        case "everyone":
        case "here":
          return (
            <Pill key={k} label={p.t}>
              <Icon name="at" size="sm" color={palette.mentionText} />
            </Pill>
          );
        case "command":
          return <Pill key={k} label={`/${p.name}`} />;
        case "emoji":
          return `:${client.emojis.get(p.id)?.name ?? p.id}:`;
        case "link":
          return p.label ?? p.url;
        case "time":
          return shortDate(new Date(p.seconds * 1000), i18n.locale);
      }
    });
  const nodes = blocks.flatMap((b, i) => {
    const words = b.t === "codeblock" ? [b.v] : inline(b.c, `b${i}`);
    return i === 0 ? words : [" ", ...words];
  });
  return (
    <AText autoDir variant="label" color={palette.muted} numberOfLines={2}>
      {nodes}
    </AText>
  );
}

/** Mentions and friend requests (web: NotificationsPhone) */
export default function Notifications() {
  // a narrow phone: the answers start under the avatar, not under the sentence
  const narrow = useWindowDimensions().width < 380;
  // a phone: one of the four tabs, under the tab bar; a tablet: a page with a close X
  const wide = useWide();
  const [you, setYou] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop("mentions", scroller);
  const { t, i18n } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const arrived = useArrivedReminders();
  // the server's features may come after the page opens (a cold start on this page): followed, so the
  // Reminders and Saved list chips appear as soon as they are known (web: the same switch, read live)
  const lists = useSolid(useCallback(() => client.configured() && savedRemindersEnabled(client), [client]));
  const [filter, setFilter] = useState<Filter>("all");
  const [mentions, setMentions] = useState<Message[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  // previews with names: a person or channel not in memory yet is fetched,
  // so a mention never shows as a raw <@id>
  const [previews, setPreviews] = useState<Record<string, string>>({});
  // rows swiped away (marked read or dismissed) this visit
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const hide = (id: string) => setHidden((h) => new Set(h).add(id));
  const pull = usePullRefresh(
    () =>
      new Promise<boolean>((resolve) => {
        refreshDone.current = resolve;
        setTick((n) => n + 1);
      }),
  );
  const refreshDone = useRef<((changed: boolean) => void) | null>(null);

  useEffect(() => {
    let alive = true;
    client
      .fetchMentions(50)
      .then((list) => {
        if (!alive) return;
        refreshDone.current?.(true);
        refreshDone.current = null;
        setHidden(new Set());
        // a pull that worked after a failed load takes the error row away
        setFailed(false);
        setMentions(list);
        for (const m of list) {
          if (!m.content || !/<[@#]/.test(m.contentPlain)) continue;
          client
            .markdownToTextFetch(m.content)
            .then((text) => alive && setPreviews((p) => ({ ...p, [m.id]: text })))
            .catch(() => {});
        }
      })
      .catch(() => {
        refreshDone.current?.(false);
        refreshDone.current = null;
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [client, tick]);

  const requestIds = useSolid(
    useCallback(() => client.users.filter((u) => u.relationship === "Incoming").map((u) => u.id).join(","), [client]),
  );
  const requests = useMemo(() => (requestIds ? requestIds.split(",").map((id) => client.users.get(id)!).filter(Boolean) : []), [requestIds, client]);

  const groups = useMemo(() => {
    const out: Record<string, Message[]> = { today: [], yesterday: [], earlier: [] };
    for (const m of mentions ?? []) if (!hidden.has(m.id)) out[dayGroup(m.createdAt)].push(m);
    return out;
  }, [mentions, hidden]);

  const chip = (value: Filter, label: string) => <Chip key={value} testID={`notifications-filter-${value}`} radio selected={filter === value} label={label} onPress={() => setFilter(value)} />;

  const title = (label: string) => (
    <AText variant="smallLoose" weight="semibold" color={palette.muted} accessibilityRole="header" style={{ paddingTop: 10, paddingHorizontal: 16, paddingBottom: 4 }}>
      {label}
    </AText>
  );

  const close = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  // the page is closed first: it would cover the profile (the profile has its own Accept)
  const showProfile = (user: User) => {
    close();
    openProfile(user.id);
  };

  const sendMessage = (user: User) =>
    void user
      .openDM()
      .then((dm) => router.replace({ pathname: "/channel/[id]", params: { id: dm.id } }))
      .catch(showError);

  // not opened yet: the accent at 7 % over the group (web NotificationsPhone data-new)
  const wash = mixHex(palette.accent, palette.field, 7);

  const requestRow = (user: User, first: boolean) => (
    <View key={user.id} style={{ paddingBottom: 12, backgroundColor: wash, borderTopWidth: first ? 0 : 1, borderTopColor: palette.divider }}>
      {/* who sent it: one target that opens their profile; "Open profile" is said after the sentence */}
      <PressableRow
        testID="friend-request-profile"
        accessibilityRole="button"
        accessibilityHint={t`Open profile`}
        highlight={palette.navSelected}
        onPress={() => showProfile(user)}
        style={{ flexDirection: "row", gap: 12, alignItems: "center", minHeight: 44, paddingTop: 12, paddingHorizontal: 14 }}
      >
        <Avatar url={user.avatarURL} name={user.displayName ?? user.username} size={44} />
        <AText variant="body" color={palette.fg2} style={{ flex: 1 }}>
          <Trans>
            <Bold v={user.displayName ?? user.username} /> sent you a friend request.
          </Trans>
        </AText>
      </PressableRow>
      <View style={{ flexDirection: "row", gap: 8, paddingStart: narrow ? 14 : 70, paddingEnd: 14, marginTop: 8 }}>
        <Answer primary label={t`Accept`} onPress={() => void user.addFriend().then(() => haptics.success(), showError)} />
        <Answer label={t`Decline`} onPress={() => void user.removeFriend().catch(showError)} />
        <Answer label={t`Send message`} icon="chat-circle" onPress={() => sendMessage(user)} />
      </View>
    </View>
  );

  const mentionRow = (m: Message, first: boolean) => {
    const name = m.username ?? "…";
    // server and channel apart, each keeping its own direction (web: placed)
    const where = placeParts(m.channel ?? undefined, { directMessage: t`Direct message`, savedNotes: t`Saved notes` }).join(" · ");
    const today = dayGroup(m.createdAt) === "today";
    // not opened yet: a light wash of the action colour and a dot
    const isNew = !!m.channel?.mentions?.has(m.id);
    // swipe toward the start: Mark as read (full swipe) and Dismiss
    const actions: SwipeAction[] = [
      {
        key: "read",
        label: t`Mark as read`,
        icon: "check-circle",
        color: palette.accent,
        ink: palette.onAccent,
        testID: `mention-swipe-read-${m.id}`,
        onPress: () => {
          void m.channel?.ack(m).catch(() => {});
          hide(m.id);
        },
      },
      { key: "dismiss", label: t`Dismiss`, icon: "x", color: palette.dangerFill, ink: palette.onAccent, testID: `mention-swipe-dismiss-${m.id}`, onPress: () => hide(m.id) },
    ];
    return (
      <SwipeRow key={m.id} end={actions} fullEnd background={palette.field}>
      <PressableRow
        testID={`mention-${m.id}`}
        accessibilityRole="button"
        highlight={palette.navSelected}
        {...swipeA11y(actions)}
        onPress={() => router.push(channelRoute({ id: m.channelId, isThread: m.channel?.isThread }, m.id))}
        style={{
          paddingVertical: 12,
          paddingHorizontal: 14,
          flexDirection: "row",
          alignItems: "flex-start",
          gap: 12,
          borderTopWidth: first ? 0 : 1,
          borderTopColor: palette.divider,
          backgroundColor: isNew ? wash : palette.field,
        }}
      >
        <Avatar url={m.avatarURL} name={name} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AText variant="body" color={palette.fg2}>
            <Trans>
              <Bold v={name} /> mentioned you in <Bold v={where} />
            </Trans>
          </AText>
          <View style={{ marginTop: 6, borderStartWidth: 3, borderStartColor: palette.borderStrong, paddingStart: 10 }}>
            {/* the names it mentions are fetched first (previews), so a pill never shows a raw id */}
            {previews[m.id] !== undefined || !/<[@#%]/.test(m.contentPlain ?? "") ? (
              <MentionQuote content={m.content ?? ""} serverId={m.channel?.serverId ?? undefined} />
            ) : (
              <AText autoDir variant="label" color={palette.muted} numberOfLines={2}>
                {m.contentPlain}
              </AText>
            )}
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 3 }}>
          <AText variant="caption" color={palette.muted}>
            {today ? clock(m.createdAt, i18n.locale) : shortDate(m.createdAt, i18n.locale)}
          </AText>
          {isNew ? <View accessibilityLabel={t`Unread`} style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: palette.accent }} /> : null}
        </View>
      </PressableRow>
      </SwipeRow>
    );
  };

  const card = (children: React.ReactNode) => (
    <View style={{ marginHorizontal: 12 }}>
      <RowGroup>{children}</RowGroup>
    </View>
  );

  const showFriends = filter !== "mentions" && requests.length > 0;
  const showMentions = filter !== "friends";
  const empty = !showFriends && (!showMentions || (mentions && mentions.length === 0));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.frame }} edges={["top", "left", "right", "bottom"]}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 12, paddingEnd: 8, paddingStart: 16 }}>
        <AText variant="titleTight" weight="bold" color={palette.header} accessibilityRole="header" style={{ flex: 1 }}>
          {t`Notifications`}
        </AText>
        {wide ? <HeaderButton icon="x" label={t`Close`} size={22} onPress={close} testID="notifications-close" /> : <View style={{ height: 44 }} />}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} accessibilityRole="radiogroup" accessibilityLabel={t`Notifications`} contentContainerStyle={{ gap: 8, paddingVertical: 8, paddingHorizontal: 16 }}>
        {chip("all", t`All`)}
        {chip("mentions", t`Mentions`)}
        {chip("friends", t`Friends`)}
        {/* reminders and saved messages have their own lists */}
        {lists ? (
          <>
            <Chip
              testID="notifications-reminders"
              label={arrived.length ? `${t`Reminders`} ${arrived.length}` : t`Reminders`}
              accessibilityLabel={t`Reminders`}
              onPress={() => router.push("/reminders")}
            />
            <Chip testID="notifications-saved" label={t`Saved list`} onPress={() => router.push("/saved")} />
          </>
        ) : null}
      </ScrollView>
      <ScrollView ref={scroller} contentContainerStyle={{ paddingBottom: wide ? 32 : 96 }} refreshControl={pull.control} onScroll={pull.onScroll} scrollEventThrottle={16} onScrollBeginDrag={closeSwipeRows} keyboardDismissMode="interactive">
        {showFriends ? (
          <>
            {title(t`Friend requests`)}
            {card(requests.map((u, i) => requestRow(u, i === 0)))}
          </>
        ) : null}
        {showMentions ? (
          failed ? (
            <View testID="notifications-error" style={{ alignItems: "center" }}>
              <CenterNote icon="warning-circle">{t`Mentions couldn't load. Try again soon.`}</CenterNote>
              <Button
                testID="notifications-retry"
                variant="tonal"
                label={t`Try again`}
                onPress={() => {
                  setFailed(false);
                  setMentions(null);
                  setTick((n) => n + 1);
                }}
              />
            </View>
          ) : !mentions ? (
            <View style={{ paddingTop: 12 }}>
              <SkeletonRows count={6} testID="notifications-loading" />
            </View>
          ) : (
            (["today", "yesterday", "earlier"] as const).map((key) =>
              groups[key].length ? (
                <View key={key}>
                  {title(key === "today" ? t`Today` : key === "yesterday" ? t`Yesterday` : t`Earlier`)}
                  {card(groups[key].map((m, i) => mentionRow(m, i === 0)))}
                </View>
              ) : null,
            )
          )
        ) : null}
        {empty && mentions ? <CenterNote icon="bell">{t`Nothing waits for you. New mentions and friend requests show here.`}</CenterNote> : null}
      </ScrollView>
      <PhoneTabs current="mentions" onYou={() => setYou(true)} />
      <YouSheet visible={you} onClose={() => setYou(false)} />
    </SafeAreaView>
  );
}
