import { useLingui } from "@lingui/react/macro";
import type { Server, User } from "@zrzur/sdk/solid";
import { type Href, router } from "expo-router";
import { memo, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";

import { useClient } from "@/client/ClientProvider";
import { useChannel, useConversationIds, useFields, useServer } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/tokens";
import { Avatar } from "@/ui/Avatar";
import { conversationName } from "@/ui/app/ConversationList";
import { lastOpened } from "@/ui/app/lastServer";
import { openFromMenu } from "@/ui/app/openFromMenu";
import { ScreenHeader } from "@/ui/app/parts";
import { communityApi, type CommunityCreator, type CommunityItem, creatorName } from "@/ui/designs/api";
import { startDesigns, wearOf } from "@/ui/designs/hooks";
import { Decorated, WornAvatar } from "@/ui/designs/parts";
import { decorationUrl, userStyleOf } from "@/ui/designs/style";
import { channelRoute } from "@/ui/forum/channelRoute";
import { useCdn } from "@/ui/invite/media";
import { Icon, type IconName } from "@/ui/Icon";
import { Button } from "@/ui/kit/Button";
import { openExternal } from "@/ui/kit/openLink";
import { PressScale } from "@/ui/kit/Press";
import { AText } from "@/ui/kit/Text";
import { Gradient, useProfileInkFor } from "@/ui/profile/parts";
import { serverHomeRoute } from "@/ui/server/home";
import { useRailEntries } from "@/ui/server/RailFolders";
import { developerPortalUrl } from "@/ui/settings/user/buildInfo";

import { useFirstRun, useGreeting } from "./FirstScreen";
import { autoFill } from "./grid";

/** web Content: 808 px at most, 24 px round it (32 under), 32 px between the sections */
const MAX = 808;
const PAD = 24;
/** web: the ways in take three columns above 900 px, one below */
const WAYS_WIDE = 901;

/** Where a server opens on a tablet (as the rail does): its lobby, else the channel opened there last, else its default */
function openServer(server: Server | undefined) {
  if (!server) return;
  router.replace({ pathname: "/server/[id]", params: { id: server.id } });
  const lobby = serverHomeRoute(server);
  if (lobby) return router.push(lobby);
  const last = lastOpened.get(server.id);
  const channel = (last ? server.channels.find((c) => c.id === last) : undefined) ?? server.defaultChannel;
  if (!channel || channel.serverId !== server.id) return;
  router.push(channel.isVoice ? { pathname: "/voice/[id]", params: { id: channel.id } } : channelRoute({ id: channel.id, isForum: channel.isForum, isThread: channel.isThread }));
}

/** A section heading, 15/24 600, with an optional link at its end (web SectionHead, LinkButton) */
function Section({ title, link, children, testID }: { title: string; link?: { label: string; onPress: () => void }; children: ReactNode; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View testID={testID} style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 24 }}>
        <AText variant="bodyLoose" weight="semibold" color={palette.fg} accessibilityRole="header">
          {title}
        </AText>
        {link ? (
          <PressScale accessibilityRole="link" accessibilityLabel={link.label} onPress={link.onPress} hitSlop={10} scale={0.97} style={{ minHeight: 24, justifyContent: "center" }}>
            {({ hovered }) => (
              <AText variant="small" weight="semibold" color={palette.accentText} style={hovered ? { textDecorationLine: "underline" } : undefined}>
                {link.label}
              </AText>
            )}
          </PressScale>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Your welcome, in your own profile colours (web Hero, Who) */
function Hero({ firstRun, friendsOnline }: { firstRun: boolean; friendsOnline: boolean }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const cdn = useCdn();
  const self = useSolid(useCallback(() => (client.ready() ? client.user : undefined), [client]));
  const me = useFields(self, (u) => ({
    name: u.displayName ?? u.username,
    avatar: u.animatedAvatarURL ?? u.avatarURL,
    presence: u.presence as string | undefined,
    theme: u.style?.theme,
    style: userStyleOf(u),
  }));
  const ink = useProfileInkFor(me?.theme);
  const greeting = useGreeting(me?.name ?? "");
  const themed = ink.themed && !!ink.top && !!ink.bottom;
  const text = themed ? ink.ink : palette.fg;
  return (
    <View
      testID="home-hero"
      style={{
        padding: 24,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: palette.fieldBorder,
        overflow: "hidden",
        // web --z-card-lift: a soft lift on the dark themes, none on the light ones
        shadowColor: palette.shadow,
        shadowOpacity: palette.dark ? 0.3 : 0,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 8 },
      }}
    >
      {themed ? <Gradient from={ink.top!} to={ink.bottom!} /> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, minWidth: 0 }}>
        <Decorated size={64} art={me?.style ? decorationUrl(me.style, cdn) : undefined} still={me?.style ? decorationUrl(me.style, cdn, false) : undefined}>
          <Avatar url={me?.avatar} name={me?.name} size={64} presence={(me?.presence ?? "Invisible") as never} ring={themed ? ink.top : undefined} />
        </Decorated>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AText autoDir variant="headline" weight="bold" color={text} accessibilityRole="header">
            {greeting}
          </AText>
          {/* full ink, not the secondary tint (web: anything less fell under 4.5:1 on a light profile colour) */}
          <AText variant="label" color={text} style={{ marginTop: 4 }}>
            {firstRun ? t`Your people are one step away.` : friendsOnline ? t`Some of your friends are online.` : t`Welcome back to Zrzur.`}
          </AText>
        </View>
      </View>
    </View>
  );
}

/** One way to start (web Way): icon, what it is, one line; the caret only in one column */
function Way({ icon, title, line, onPress, caret, testID }: { icon: IconName; title: string; line: string; onPress: () => void; caret: boolean; testID: string }) {
  const { palette } = useTheme();
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${line}`}
      scale={0.98}
      onPress={onPress}
      style={({ pressed, hovered }) => ({
        flex: caret ? undefined : 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 64,
        padding: 12,
        borderWidth: 1,
        borderRadius: radius.lg,
        borderColor: hovered ? palette.borderStrong : palette.borderSoft,
        backgroundColor: pressed ? palette.navSelected : hovered ? palette.field : "transparent",
      })}
    >
      <View style={{ width: 24, alignItems: "center" }}>
        <Icon name={icon} size="lg" color={palette.iconNeutral} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <AText variant="bodyTight" weight="semibold" color={palette.fg}>
          {title}
        </AText>
        <AText variant="smallLoose" color={palette.fg2}>
          {line}
        </AText>
      </View>
      {caret ? <Icon name="caret-right" size="md" color={palette.iconNeutral} /> : null}
    </PressScale>
  );
}

/** First run: one filled action, then the other ways in (web Start, Ways) */
function Start() {
  const { t } = useLingui();
  const { width } = useWindowDimensions();
  const three = width >= WAYS_WIDE;
  return (
    <View testID="home-first-run" style={{ alignItems: "flex-start", gap: 16 }}>
      <Button testID="home-create-server" icon="plus" label={t`Create your server`} onPress={() => router.push("/add-server")} />
      <View style={{ alignSelf: "stretch", flexDirection: three ? "row" : "column", gap: three ? 12 : 8 }}>
        <Way testID="home-join-invite" caret={!three} icon="link" title={t`Join with an invite`} line={t`A friend sent you a link? Paste it here.`} onPress={() => router.push("/add-server")} />
        <Way testID="home-find-community" caret={!three} icon="compass" title={t`Find a community`} line={t`Browse servers by what you enjoy.`} onPress={() => openFromMenu("/discover")} />
        <Way testID="home-add-friend" caret={!three} icon="user-plus" title={t`Add a friend`} line={t`Send a request by username.`} onPress={() => router.push("/friends?add=1")} />
      </View>
    </View>
  );
}

/** A conversation with something new (web WaitingRow): 48 px, 32 px avatar, the name, the mention count */
const WaitingRow = memo(function WaitingRow({ id, width }: { id: string; width: number }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const channel = useChannel(id);
  const fields = useFields(channel, (c) => ({
    name: conversationName(c),
    icon: c.animatedIconURL ?? c.iconURL ?? c.recipient?.animatedAvatarURL,
    mentions: c.mentions?.size ?? 0,
  }));
  if (!fields) return null;
  const count = fields.mentions;
  return (
    <PressScale
      testID={`home-waiting-${id}`}
      accessibilityRole="button"
      accessibilityLabel={fields.mentions ? `${fields.name}, ${t`${count} unread`}` : fields.name}
      scale={0.98}
      onPress={() => openFromMenu({ pathname: "/channel/[id]", params: { id } })}
      style={({ pressed, hovered }) => ({
        width,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 48,
        paddingStart: 8,
        paddingEnd: 12,
        borderRadius: radius.md,
        backgroundColor: pressed ? palette.navSelected : hovered ? palette.navHover : "transparent",
      })}
    >
      <Avatar url={fields.icon} name={fields.name} size={32} />
      <AText autoDir variant="body" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flex: 1 }}>
        {fields.name}
      </AText>
      {fields.mentions ? (
        <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radius.full, backgroundColor: palette.mentionBadge, alignItems: "center", justifyContent: "center" }}>
          <AText variant="caption" weight="semibold" color={palette.onAccent} maxFontSizeMultiplier={1.2}>
            {String(fields.mentions)}
          </AText>
        </View>
      ) : null}
    </PressScale>
  );
});

/** The face of a server tile or the add tile (web ServerTile): 12/8 padding, 14 px corners, the name under it */
function Tile({ width, label, unread, onPress, face, wrap, testID }: { width: number; label: string; unread?: boolean; onPress: () => void; face: ReactNode; wrap?: boolean; testID: string }) {
  const { palette } = useTheme();
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      scale={0.97}
      onPress={onPress}
      style={({ pressed, hovered }) => ({
        width,
        alignItems: "center",
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 8,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: hovered ? palette.borderSoft : "transparent",
        backgroundColor: pressed ? palette.navSelected : hovered ? palette.field : "transparent",
      })}
    >
      {({ hovered }) => (
        <>
          {face}
          {/* an unread server: a small dot as on the rail, not only bolder text */}
          {unread ? <View style={{ position: "absolute", top: 12, end: width / 2 - 32, width: 8, height: 8, borderRadius: radius.full, backgroundColor: palette.unread }} /> : null}
          <AText
            autoDir={!wrap}
            variant="smallLoose"
            weight={unread ? "semibold" : "medium"}
            color={hovered || unread ? palette.fg : palette.fg2}
            numberOfLines={wrap ? undefined : 1}
            style={{ maxWidth: "100%", textAlign: wrap ? "center" : undefined }}
          >
            {label}
          </AText>
        </>
      )}
    </PressScale>
  );
}

const ServerTile = memo(function ServerTile({ id, width }: { id: string; width: number }) {
  const server = useServer(id);
  const fields = useFields(server, (s) => ({ name: s.name, icon: s.animatedIconURL ?? s.iconURL, unread: !!s.unread }));
  if (!fields) return null;
  return (
    <Tile
      testID={`home-server-${id}`}
      width={width}
      label={fields.name}
      unread={fields.unread}
      onPress={() => openServer(server)}
      face={<Avatar url={fields.icon} name={fields.name} size={48} square />}
    />
  );
});

/** A friend online (web FriendChip): a 44 px pill, the 32 px avatar with its decoration, the name */
const FriendChip = memo(function FriendChip({ user }: { user: User }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const cdn = useCdn();
  const fields = useFields(user, (u) => ({ name: u.displayName ?? u.username, avatar: u.animatedAvatarURL ?? u.avatarURL, presence: u.presence as string | undefined, style: userStyleOf(u) }));
  if (!fields) return null;
  return (
    <PressScale
      testID={`home-friend-${user.id}`}
      accessibilityRole="button"
      accessibilityLabel={t`Message ${fields.name}`}
      scale={0.97}
      onPress={async () => {
        const dm = await user.openDM();
        openFromMenu({ pathname: "/channel/[id]", params: { id: dm.id } });
      }}
      style={({ pressed, hovered }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        maxWidth: 220,
        height: 44,
        paddingStart: 6,
        paddingEnd: 12,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: hovered ? palette.borderStrong : palette.borderSoft,
        backgroundColor: pressed ? palette.navSelected : hovered ? palette.field : "transparent",
      })}
    >
      <Decorated size={32} art={fields.style ? decorationUrl(fields.style, cdn) : undefined} still={fields.style ? decorationUrl(fields.style, cdn, false) : undefined}>
        <Avatar url={fields.avatar} name={fields.name} size={32} presence={(fields.presence ?? "Invisible") as never} />
      </Decorated>
      <AText autoDir variant="small" weight="semibold" color={palette.fg} numberOfLines={1} style={{ flexShrink: 1 }}>
        {fields.name}
      </AText>
    </PressScale>
  );
});

/** A small text link with an icon (web Quiet): 32 px, its touch grown to 44 */
function FooterLink({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID: string }) {
  const { palette } = useTheme();
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      scale={0.97}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={onPress}
      style={({ pressed, hovered }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        height: 32,
        paddingHorizontal: 8,
        borderRadius: radius.md,
        backgroundColor: pressed ? palette.navSelected : hovered ? palette.navHover : "transparent",
      })}
    >
      {({ hovered }) => (
        <>
          <Icon name={icon} size="md" color={hovered ? palette.iconHover : palette.iconNeutral} />
          <AText variant="small" weight="medium" color={hovered ? palette.fg : palette.fg2}>
            {label}
          </AText>
        </>
      )}
    </PressScale>
  );
}

/** Fresh community decorations on your own avatar (web DesignsStrip); hidden while there are none */
function DesignsStrip({ width }: { width: number }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [data, setData] = useState<{ items: CommunityItem[]; creators: Map<string, CommunityCreator> }>();
  useEffect(() => {
    let live = true;
    communityApi
      .list(client, "decorations", { limit: 6 })
      .then((page) => live && setData({ items: page.items ?? [], creators: new Map((page.creators ?? []).map((c) => [c._id, c])) }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [client]);
  if (!data?.items.length) return null;
  const { size } = autoFill(width, 112, 8);
  const open = (href: Href) => {
    startDesigns(client);
    router.push(href);
  };
  return (
    <Section testID="home-designs" title={t`New from creators`} link={{ label: t`All designs`, onPress: () => open("/designs") }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {data.items.map((item) => (
          <PressScale
            key={item._id}
            testID={`home-design-${item._id}`}
            accessibilityRole="button"
            accessibilityLabel={item.name}
            scale={0.97}
            onPress={() => open("/designs/decorations")}
            style={({ pressed, hovered }) => ({
              width: size,
              alignItems: "center",
              gap: 4,
              padding: 12,
              borderWidth: 1,
              borderRadius: radius.lg,
              borderColor: hovered ? palette.borderStrong : palette.borderSubtle,
              backgroundColor: pressed ? palette.navSelected : palette.field,
            })}
          >
            {/* decoration art is 1.5x the avatar: room for all of it */}
            <View style={{ margin: 12 }}>
              <WornAvatar size={48} style={wearOf(item)} />
            </View>
            <AText autoDir variant="small" weight="semibold" color={palette.fg} numberOfLines={1} style={{ maxWidth: "100%" }}>
              {item.name}
            </AText>
            <AText autoDir variant="caption" color={palette.muted} numberOfLines={1} style={{ maxWidth: "100%" }}>
              {creatorName(data.creators.get(item.creator_id))}
            </AText>
          </PressScale>
        ))}
      </View>
    </Section>
  );
}

/** Friends online, by name, first twelve (web onlineFriends) */
function useOnlineFriends() {
  const client = useClient();
  const ids = useSolid(
    useCallback(
      () =>
        client.users
          .filter((u) => u.relationship === "Friend" && u.online)
          .sort((a, b) => (a.displayName ?? a.username).localeCompare(b.displayName ?? b.username))
          .slice(0, 12)
          .map((u) => u.id)
          .join(","),
      [client],
    ),
  );
  return useMemo(() => (ids ? ids.split(",").map((id) => client.users.get(id)!).filter(Boolean) : []), [ids, client]);
}

/** Conversations with something new, newest first, four at most (web waiting) */
function useWaiting() {
  const client = useClient();
  const ids = useConversationIds();
  const key = useSolid(useCallback(() => ids.filter((id) => client.channels.get(id)?.unread).slice(0, 4).join(","), [client, ids]));
  return useMemo(() => (key ? key.split(",") : []), [key]);
}

/**
 * Home on a tablet (web Home.tsx): the "Home" header, then your greeting in
 * your profile colours, the ways to start (no server yet) or what is
 * waiting, your servers and the friends online, the quiet links, and the
 * newest community designs.
 */
export function HomePage() {
  const { t } = useLingui();
  const { palette } = useTheme();
  const client = useClient();
  const [paneWidth, setPaneWidth] = useState(0);
  const inner = Math.max(0, Math.min(paneWidth, MAX) - PAD * 2);
  const firstRun = useFirstRun();
  const friends = useOnlineFriends();
  const waiting = useWaiting();
  const entries = useRailEntries();
  const servers = useMemo(() => entries.flatMap((e) => (e.type === "server" ? [e.id] : e.servers)).slice(0, 12), [entries]);
  const grid = autoFill(inner, 104, 8);
  const waitingWidth = autoFill(inner, 240, 12).size;
  const app = (client.configuration as { app?: string } | undefined)?.app;

  return (
    <View testID="home-page" style={{ flex: 1, backgroundColor: palette.frame }}>
      <ScreenHeader>
        <Icon name="house" size="xl" color={palette.iconNeutral} />
        <AText variant="bodyTight" weight="semibold" color={palette.header} style={{ flex: 1 }} accessibilityRole="header">
          {t`Home`}
        </AText>
      </ScreenHeader>
      <ScrollView onLayout={(e) => setPaneWidth(e.nativeEvent.layout.width)} contentContainerStyle={{ alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: MAX, paddingTop: PAD, paddingHorizontal: PAD, paddingBottom: 32, gap: 32 }}>
          <Hero firstRun={firstRun} friendsOnline={friends.length > 0} />

          {firstRun ? <Start /> : null}

          {waiting.length ? (
            <Section testID="home-waiting" title={t`Waiting for you`}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 4, columnGap: 12 }}>
                {waiting.map((id) => (
                  <WaitingRow key={id} id={id} width={waitingWidth} />
                ))}
              </View>
            </Section>
          ) : null}

          {!firstRun ? (
            <Section testID="home-servers" title={t`Your servers`}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {servers.map((id) => (
                  <ServerTile key={id} id={id} width={grid.size} />
                ))}
                <Tile
                  testID="home-add-server"
                  width={grid.size}
                  label={t`Add a server`}
                  wrap
                  onPress={() => router.push("/add-server")}
                  face={
                    <View style={{ width: 48, height: 48, borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", borderColor: palette.borderStrong, alignItems: "center", justifyContent: "center" }}>
                      <Icon name="plus" size="lg" color={palette.iconNeutral} />
                    </View>
                  }
                />
              </View>
            </Section>
          ) : null}

          {friends.length ? (
            <Section testID="home-friends" title={t`Friends online`} link={{ label: t`See all`, onPress: () => openFromMenu("/friends") }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {friends.map((user) => (
                  <FriendChip key={user.id} user={user} />
                ))}
              </View>
            </Section>
          ) : null}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, paddingTop: 16, borderTopWidth: 1, borderTopColor: palette.borderSubtle }}>
            <FooterLink testID="home-feedback" icon="chat-centered-text" label={t`Give feedback`} onPress={() => router.push({ pathname: "/user-settings/[section]", params: { section: "feedback" } })} />
            <FooterLink testID="home-settings" icon="gear-six" label={t`Open settings`} onPress={() => router.push("/settings")} />
            <FooterLink testID="home-developers" icon="code" label={t`Developer Portal`} onPress={() => void openExternal(developerPortalUrl(app))} />
          </View>

          <DesignsStrip width={inner} />
        </View>
      </ScrollView>
    </View>
  );
}
