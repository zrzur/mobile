import { useLingui } from "@lingui/react/macro";
import type { Channel, Server } from "@zrzur/sdk/solid";
import { type Href, router, usePathname } from "expo-router";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { type HostInstance, View } from "react-native";
import Animated, { useAnimatedRef, useAnimatedScrollHandler } from "react-native-reanimated";

import { openFromMenu } from "./openFromMenu";
import { useWide } from "./useWide";
import { lastOpened } from "./lastServer";

import { useClient } from "@/client/ClientProvider";
import { useChannel, useConversationIds, useFields, useServer } from "@/client/hooks";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { ServerSheet } from "@/ui/server/ServerSheet";
import { buzz } from "@/ui/kit/haptics";
import { PressScale } from "@/ui/kit/Press";
import { AText } from "@/ui/kit/Text";
import Constants from "expo-constants";
import { resolveReleaseChannel } from "@/ui/settings/user/buildInfo";
import { channelRoute } from "@/ui/forum/channelRoute";
import { serverHomeRoute } from "@/ui/server/home";
import { FolderGhost, FolderTile, useRailEntries } from "@/ui/server/RailFolders";
import { RailDraggable, RailDragProvider, RailDropIndicator, RailGhost, useRailA11y, useRailDrag, useRailDragController } from "@/ui/server/RailDrag";
import { applyFold, applyMove, orderingValue, type RailIntent, railItems } from "@/ui/server/railReorder";
import { saveSynced, syncedNow } from "@/ui/server/syncedStore";
import { cleanFolders, type RailEntry } from "@/ui/server/syncedLogic";
import { newUlid } from "@/ui/server/ulid";

import { Avatar } from "../Avatar";
import { Icon } from "../Icon";
import { ChromeScale } from "../kit/fontScale";
import { Logo } from "../Logo";

import { MentionDot, StateBar, UnreadDot, type VoiceMark, VoiceDot } from "./railMarks";
import { radius } from "@/theme/tokens";
import { ON_PHONE } from "@/ui/phoneScope";

/** The release this build belongs to (web CONFIGURATION.RELEASE_CHANNEL; read as Settings reads it) */
const RELEASE_CHANNEL = resolveReleaseChannel(
  ((Constants.expoConfig?.extra ?? {}) as { releaseChannel?: string }).releaseChannel ?? process.env.EXPO_PUBLIC_RELEASE_CHANNEL,
);

/**
 * Where a server opens beside its channels on a tablet (web ServerHome):
 * its lobby, else the channel opened there last, else its default channel.
 */
function wideServerRoute(server: Server | undefined): Href | undefined {
  if (!server) return undefined;
  const lobby = serverHomeRoute(server);
  if (lobby) return lobby;
  const last = lastOpened.get(server.id);
  const channel = (last ? server.channels.find((c) => c.id === last) : undefined) ?? server.defaultChannel;
  if (!channel || channel.serverId !== server.id) return undefined;
  return channel.isVoice ? { pathname: "/voice/[id]", params: { id: channel.id } } : channelRoute({ id: channel.id, isForum: channel.isForum, isThread: channel.isThread });
}

/** Mentions in a server's channels that are not muted */
export function serverMentions(server: Server): number {
  let count = 0;
  for (const channel of server.channels) {
    if (!channel.muted) count += channel.mentions?.size ?? 0;
  }
  return count;
}

const ServerTile = memo(function ServerTile({ id, selected }: { id: string; selected: boolean }) {
  const server = useServer(id);
  const [menu, setMenu] = useState(false);
  const drag = useRailDrag();
  // tablets open a server with a lobby on the lobby, beside its channels
  const wide = useWide();
  const pathname = usePathname();
  const fields = useFields(server, (s) => ({
    name: s.name,
    icon: s.iconURL,
    unread: s.unread,
    mentions: serverMentions(s),
    voice: s.voiceStatus as VoiceMark,
  }));
  const openMenu = useCallback(() => setMenu(true), []);
  const a11y = useRailA11y(id, openMenu);
  const name = fields?.name ?? "";
  const label = useCallback(() => name, [name]);
  if (!fields) return null;
  return (
    <>
      {/* a resting finger lifts the icon to drag it; resting longer, or letting go, opens the menu */}
      <RailDraggable id={id} label={label} onMenu={openMenu}>
        <PressScale
          testID={`rail-server-${id}`}
          haptic={selected ? undefined : "selection"}
          scale={0.94}
          {...a11y}
          accessibilityRole="button"
          accessibilityLabel={fields.name}
          accessibilityState={{ selected }}
          onPress={() => {
            if (drag && !drag.tapAllowed()) return;
            // phone, already on a server: keep the screen (rail, tab bar) and swap only the
            // server, as Discord does; the channel list fades in (server/[id].tsx). Replacing the
            // whole screen rebuilt everything on every tap
            if (!wide && pathname.startsWith("/server/")) router.setParams({ id });
            else router.replace({ pathname: "/server/[id]", params: { id } });
            // tablets open the server's page beside its channels (web ServerHome): the lobby, else
            // the channel open there last, else the default channel
            const home = wide ? wideServerRoute(server) : undefined;
            if (home) router.push(home);
          }}
          style={{ width: 54, height: 48, alignItems: "center", justifyContent: "center" }}
        >
          {({ hovered }) => (
            <>
              <StateBar state={selected ? "selected" : hovered ? "hover" : fields.unread ? "unread" : null} />
              <Avatar url={fields.icon} name={fields.name} size={48} square />
              <MentionDot count={fields.mentions} />
              <VoiceDot status={fields.voice} />
            </>
          )}
        </PressScale>
      </RailDraggable>
      {menu ? <ServerSheet serverId={id} visible onClose={() => setMenu(false)} /> : null}
    </>
  );
});

/** The server icon carried under the finger while dragging */
function ServerGhost({ id }: { id: string }) {
  const server = useServer(id);
  const fields = useFields(server, (s) => ({ name: s.name, icon: s.iconURL }));
  if (!fields) return null;
  return <Avatar url={fields.icon} name={fields.name} size={48} square />;
}

const ConversationTile = memo(function ConversationTile({ id }: { id: string }) {
  const channel = useChannel(id);
  const fields = useFields(channel, (c: Channel) => ({
    name: c.type === "DirectMessage" ? (c.recipient?.displayName ?? c.recipient?.username ?? "") : c.name,
    icon: c.iconURL ?? c.recipient?.avatarURL,
    mentions: c.mentions?.size ?? 0,
    // a person is round on the rail (web), a group keeps the rounded square
    dm: c.type === "DirectMessage",
  }));
  if (!fields) return null;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={fields.name}
      scale={0.94}
      onPress={() => openFromMenu({ pathname: "/channel/[id]", params: { id } })}
      style={{
        width: 54,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {({ hovered }) => (
        <>
          <StateBar state={hovered ? "hover" : "unread"} />
          <Avatar url={fields.icon} name={fields.name} size={48} square={!fields.dm} />
          {fields.mentions > 0 ? <MentionDot count={fields.mentions} /> : <UnreadDot />}
        </>
      )}
    </PressScale>
  );
});

/** Up to nine conversations with something new, above the servers */
function useUnreadConversationIds() {
  const client = useClient();
  const ids = useConversationIds();
  const pick = useCallback(() => ids.filter((id) => client.channels.get(id)?.unread && !client.channels.get(id)?.muted).slice(0, 9), [client, ids]);
  return useFields(ids, pick, [ids.join(",")]) ?? [];
}

/** Write a drop to the synced folders and order, as the web does (folders first) */
function useRailDrop(entries: RailEntry[]) {
  const { t } = useLingui();
  const client = useClient();
  return useCallback(
    (held: string, intent: RailIntent) => {
      const folders = cleanFolders(syncedNow("server-folders"));
      const change =
        intent.type === "fold"
          ? applyFold(entries, folders, intent.target, held, `folder-${newUlid(Date.now(), Math.random)}`, t`New folder`)
          : applyMove(entries, folders, held, intent.before, intent.parent);
      if (!change) return;
      const run = async () => {
        if (JSON.stringify(change.folders) !== JSON.stringify(folders)) await saveSynced(client, "server-folders", { folders: change.folders });
        await saveSynced(client, "ordering", orderingValue(syncedNow("ordering"), change.order));
      };
      // a refused save puts the rail back by itself (syncedStore)
      run().catch(() => buzz("error"));
    },
    [client, entries, t],
  );
}

/** The server rail on the menu side (72 px) */
export function Rail({ selected }: { selected?: string }) {
  const { t } = useLingui();
  const { palette } = useTheme();
  const entries = useRailEntries();
  const unreadConversations = useUnreadConversationIds();
  const items = useMemo(() => railItems(entries), [entries]);
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const content = useRef<HostInstance>(null);
  const onDrop = useRailDrop(entries);
  const drag = useRailDragController({ items, content, scroll, onDrop });
  const { scrollY, frame } = drag;
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });
  const wide = useWide();
  const client = useClient();
  const requests = useSolid(useCallback(() => client.users.filter((u) => u.relationship === "Incoming").length, [client]));
  const ghostEntry = drag.ghost ? entries.find((e) => e.id === drag.ghost) : undefined;
  return (
    <ChromeScale>
      <RailDragProvider value={drag}>
        <View style={{ width: 72, height: "100%", backgroundColor: palette.frame }}>
          <Animated.ScrollView
            ref={scroll}
            testID="rail"
            showsVerticalScrollIndicator={false}
            scrollEnabled={!drag.locked}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onContentSizeChange={(_w, h) => frame.set({ ...frame.get(), content: h })}
          >
            <View ref={content} collapsable={false} style={{ alignItems: "center", gap: 8, paddingTop: 12, paddingBottom: 96 }}>
              <PressScale
                testID="rail-home"
                accessibilityRole="button"
                accessibilityLabel={t`Home`}
                accessibilityState={{ selected: !selected }}
                scale={0.94}
                onPress={() => router.replace("/home")}
                style={{ width: 54, height: 48, alignItems: "center", justifyContent: "center" }}
              >
                {({ hovered }) => (
                  <>
                    <StateBar state={!selected ? "selected" : hovered ? "hover" : null} />
                    <View
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: radius.lg,
                        alignItems: "center",
                        justifyContent: "center",
                        // web: the logo's tile is raised when open or under the pointer
                        backgroundColor: !selected || hovered ? palette.field : "transparent",
                        opacity: !selected || hovered ? 1 : 0.9,
                      }}
                    >
                      <Logo size={44} color={palette.mark} />
                    </View>
                    {/* pending friend requests on the logo; phones count them on the bottom bar (web HomeBadge) */}
                    {wide && requests > 0 ? <MentionDot count={requests} /> : null}
                    {/* a beta release says so, quietly, over the logo's bottom edge (web ReleaseBadge overlay) */}
                    {RELEASE_CHANNEL === "beta" ? (
                    <View
                      pointerEvents="none"
                      accessible
                      accessibilityRole="text"
                      accessibilityLabel={t`Beta version: some things may still change.`}
                      style={{ position: "absolute", start: 0, end: 0, bottom: -6, alignItems: "center" }}
                    >
                      <View style={{ minHeight: 16, paddingHorizontal: 6, borderRadius: radius.full, borderWidth: 1, borderColor: palette.borderSoft, backgroundColor: palette.field, justifyContent: "center" }}>
                        <AText variant="micro" weight="semibold" color={palette.fg2} maxFontSizeMultiplier={1}>
                          {t`Beta`}
                        </AText>
                      </View>
                    </View>
                    ) : null}
                  </>
                )}
              </PressScale>
              {unreadConversations.map((id) => (
                <ConversationTile key={id} id={id} />
              ))}
              <View style={{ width: 24, height: 1, backgroundColor: palette.borderStrong, marginVertical: 4 }} />
              {entries.map((entry) =>
                entry.type === "server" ? (
                  <ServerTile key={entry.id} id={entry.id} selected={selected === entry.id} />
                ) : (
                  <FolderTile
                    key={entry.id}
                    folder={entry.folder}
                    servers={entry.servers}
                    selected={selected}
                    renderServer={(id) => <ServerTile key={id} id={id} selected={selected === id} />}
                  />
                ),
              )}
              <PressScale
                testID="rail-add-server"
                accessibilityRole="button"
                accessibilityLabel={t`Create or join a server`}
                scale={0.94}
                onPress={() => router.push("/add-server")}
                style={({ pressed, hovered }) => ({
                  width: 48,
                  height: 48,
                  borderRadius: radius.lg,
                  alignItems: "center",
                  justifyContent: "center",
                  // web rail buttons: raised under the pointer, the selected fill while pressed
                  backgroundColor: pressed ? palette.navSelected : hovered ? palette.field : "transparent",
                })}
              >
                {({ hovered }) => <Icon name="plus" size="xxl" color={hovered ? palette.fg : palette.iconNeutral} />}
              </PressScale>
              {/* Zrzur's own Discover; phones reach it from the bottom bar (web ServerList, hidden on _phone) */}
              {wide && ON_PHONE.discover ? (
                <PressScale
                  testID="tab-discover"
                  accessibilityRole="button"
                  accessibilityLabel={t`Find new servers to join`}
                  scale={0.94}
                  onPress={() => openFromMenu("/discover")}
                  style={({ pressed, hovered }) => ({
                    width: 48,
                    height: 48,
                    borderRadius: radius.lg,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: pressed ? palette.navSelected : hovered ? palette.field : "transparent",
                  })}
                >
                  {({ hovered }) => <Icon name="compass" size="xxl" color={hovered ? palette.fg : palette.iconNeutral} />}
                </PressScale>
              ) : null}
              <RailDropIndicator />
            </View>
          </Animated.ScrollView>
          <RailGhost>
            {ghostEntry?.type === "folder" ? <FolderGhost folder={ghostEntry.folder} servers={ghostEntry.servers} /> : drag.ghost ? <ServerGhost id={drag.ghost} /> : null}
          </RailGhost>
        </View>
      </RailDragProvider>
    </ChromeScale>
  );
}
