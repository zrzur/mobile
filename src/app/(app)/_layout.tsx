import { Stack, useGlobalSearchParams, useSegments } from "expo-router";
import { useCallback, useEffect } from "react";
import { Platform, View } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/auth/AuthProvider";
import { ChatOverlays } from "@/chat/ChatOverlays";
import { AppNotices } from "@/ui/notices/AppNotices";
import { AppDialogHost } from "@/ui/app/AppDialogHost";
import { pushAvailable } from "@/lib/expoGo";
import { ClientProvider, useClient } from "@/client/ClientProvider";
import { NotificationsController } from "@/notifications/NotificationsController";
import { useSolid } from "@/sdk/bridge";
import { useTheme } from "@/theme/ThemeProvider";
import { SideMenu } from "@/ui/app/SideMenu";
import { ConfirmEmailFrame } from "@/ui/auth/ConfirmEmailStrip";
import { ConnectionPill } from "@/ui/ConnectionBanner";
import { SCREEN_KINDS, screenMotion, withAreaMotion } from "@/ui/app/transitions";
import { useReduceMotion } from "@/ui/kit/motion";
import { useMotionAreas } from "@/ui/kit/motionPrefs";
import { ROUTE_AREAS } from "@/ui/kit/motionPresets";
import { useMotionStatus } from "@/ui/kit/useMotion";
import { useWide, WidePaneContext } from "@/ui/app/useWide";
import { radius } from "@/theme/tokens";
import { PaneEdges, ScreenEdges } from "@/ui/kit/screenInsets";
import { openProfile, ProfileSheetHost } from "@/ui/profile/ProfileSheet";
import { setProfileOpener } from "@/ui/server/home";
import { CallOverlay } from "@/voice/ui/CallOverlay";
import { CallKeepAlive } from "@/voice/keepAlive";
import { PipController } from "@/voice/pip";
import { useHasSideMenuSlot } from "@/ui/app/sideMenuSlot";
import { prefetchLatest } from "@/chat/useHistory";
import { onChatOpening } from "@/ui/kit/navGuard";
import { StoreCatchUp } from "@/ui/settings/user/storeIap";
import { ApplyHost } from "@/ui/applications/ApplyHost";
import { useApplicationsGateway } from "@/ui/applications/hooks";
import { useTournamentsGateway } from "@/ui/tournaments/hooks";

/** A chat page asked for: its newest messages start loading while it slides in */
function useChatHeadStart() {
  const client = useClient();
  useEffect(() => {
    onChatOpening((channelId) => {
      if (client.user) prefetchLatest(client, channelId);
    });
    return () => onChatOpening(undefined);
  }, [client]);
}

/** The server the open page belongs to (for the side menu on tablets) */
function useCurrentServer(): string | undefined {
  const segments = useSegments() as string[];
  const params = useGlobalSearchParams<{ id?: string; serverId?: string; server?: string }>();
  const client = useClient();
  const page = segments[1];
  const id = typeof params.id === "string" ? params.id : undefined;
  const serverParam = typeof params.serverId === "string" ? params.serverId : typeof params.server === "string" ? params.server : undefined;
  return useSolid(
    useCallback(() => {
      // pages whose id is the server
      if (page === "server" || page === "lobby" || page === "server-info" || page === "server-settings" || page === "server-section") return id;
      // pages that name the server in another parameter
      if (page === "members" || page === "events" || page === "invite" || page === "event" || page === "applications" || page === "application" || page === "application-form" || page === "tournaments" || page === "tournament" || page === "tournament-match" || page === "tournament-edit") return serverParam;
      // pages whose id is a channel (threads and forum posts belong to the parent's server)
      if (
        (page === "channel" || page === "channel-details" || page === "channel-pins" || page === "channel-settings" || page === "thread" || page === "forum" || page === "search" || page === "voice") &&
        id
      )
        return client.channels.get(id)?.serverId || undefined;
      return undefined;
    }, [page, id, serverParam, client]),
  );
}

/** Full pages bring their own menu: on a tablet the list panel steps aside (web Sidebar fullPage) */
function useFullPage(): boolean {
  const page = (useSegments() as string[])[1];
  return page === "discover" || page === "designs";
}

function Pages() {
  const { palette } = useTheme();
  const wide = useWide();
  // the screen's safe area (this is above the page pane's own provider)
  const screenInsets = useSafeAreaInsets();
  const serverId = useCurrentServer();
  useChatHeadStart();
  // applications: the gateway's application events and the servers' settings (proposal 0011)
  useApplicationsGateway();
  // tournaments: the gateway's tournament events and the servers' settings (proposal 0006)
  useTournamentsGateway();
  // a full page whose own menu fills the list slot is laid out like any other page
  const hasPageMenu = useHasSideMenuSlot();
  const fullPage = useFullPage() && !hasPageMenu;
  const reduce = useReduceMotion();
  // Appearance → Animations: each part's pages take its transition while the editor is in effect
  const areas = useMotionAreas();
  const { inEffect } = useMotionStatus();
  const motionOf = (name: string) => {
    const area = ROUTE_AREAS[name];
    const base = screenMotion(SCREEN_KINDS[name] ?? "push", { reduce, wide });
    return withAreaMotion(base, inEffect && area ? areas[area] : undefined, { wide });
  };
  const stack = (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.frame },
        // pages under the one on top stop rendering until they are shown again: a new message or a
        // presence change no longer redraws every chat and list left in the stack (speed, battery)
        freezeOnBlur: true,
        ...screenMotion("push", { reduce, wide }),
      }}
      // a modal card is its own native window on iOS: give it its own safe
      // area, so its header sits under the card's top, not the status bar's
      screenLayout={({ children, options }) =>
        Platform.OS === "ios" && options.presentation === "modal" ? (
          // a modal is not in the tablet's page pane: its header keeps the phone's top gap
          <WidePaneContext.Provider value={false}>
            <ScreenEdges>
              <SafeAreaProvider style={{ backgroundColor: palette.frame }}>{children}</SafeAreaProvider>
            </ScreenEdges>
          </WidePaneContext.Provider>
        ) : (
          children
        )
      }
    >
      {[...new Set([...Object.keys(SCREEN_KINDS), ...Object.keys(ROUTE_AREAS)])].map((name) => (
        <Stack.Screen key={name} name={name} options={motionOf(name)} />
      ))}
    </Stack>
  );
  // web desktop: the frame (rail colour) behind the panels; the page pane starts 8 px under the
  // top on a hairline, level with the list panel; with no list beside it (a full page) it takes
  // the rounded corner and the hairline the list would have (web Content sidebar=false).
  // One tree for both layouts: a Split View drag or a rotation across the breakpoint changes
  // styles only, so the stack (and every open page) is never mounted again.
  return (
    <SafeAreaView
      style={{ flex: 1, flexDirection: "row", backgroundColor: palette.frame }}
      edges={wide ? ["top", "bottom", "left", "right"] : []}
    >
      {wide ? <SideMenu serverId={serverId} fullPage={fullPage} /> : null}
      <View
        style={
          wide
            ? {
                flex: 1,
                minWidth: 0,
                marginTop: 8,
                borderTopWidth: 1,
                borderStartWidth: fullPage ? 1 : 0,
                borderTopStartRadius: fullPage ? radius.md : 0,
                borderColor: palette.borderSubtle,
                overflow: "hidden",
              }
            : { flex: 1 }
        }
      >
        {/* the pages' own safe area: the part of the screen's edges this pane covers. A page's
            SafeAreaView pads by its nearest provider; with the screen's, a tablet's pane (already
            inside the safe area) took the taskbar's height again under the message box. On a
            phone the pane is the whole screen, so its insets are the screen's, as before. */}
        <SafeAreaProvider style={{ flex: 1 }}>
          <PaneEdges screen={screenInsets} paneBottom={wide ? screenInsets.bottom : 0}>
            <WidePaneContext.Provider value={wide}>{stack}</WidePaneContext.Provider>
          </PaneEdges>
        </SafeAreaProvider>
        {/* a tablet: the connection state over the page pane, not across the divider */}
        {wide ? <ConnectionPill inPane /> : null}
      </View>
    </SafeAreaView>
  );
}

/** The connection state over a phone's whole screen (a tablet draws it inside its page pane) */
function PhoneConnectionPill() {
  return useWide() ? null : <ConnectionPill />;
}

/** Signed in: one live SDK client for every screen below */
export default function AppLayout() {
  const { state } = useAuth();
  // the lobby and the events open profiles through the profile sheet
  useEffect(() => {
    setProfileOpener(openProfile);
    return () => setProfileOpener(undefined);
  }, []);
  // nothing connects before the account's step is known: a new account has
  // no username or age yet, and /users/@me and /sync/settings refuse it
  if (state.status !== "signedIn" || state.account === "checking") return null;
  if (typeof state.account === "object" && state.account.step !== "ready") return null;
  return (
    <ClientProvider session={state.session}>
      {/* an account made from an invite link: "confirm your email" across the top (web ConfirmEmailStrip) */}
      <ConfirmEmailFrame>
        <Pages />
      </ConfirmEmailFrame>
      {/* Expo Go on Android has no push and throws when it is used (local testing only) */}
      {pushAvailable ? <NotificationsController /> : null}
      <ProfileSheetHost />
      {/* an application form opened from a panel message's Apply button (proposal 0011) */}
      <ApplyHost />
      <CallOverlay />
      {/* Android: the call goes on in the background, with its "in a call" notification */}
      <CallKeepAlive />
      <PipController />
      {/* App Store / Google Play purchases not reported yet (proposal 0049) */}
      <StoreCatchUp />
      {/* the connection state, floating over every screen (web phone Titlebar status) */}
      <PhoneConnectionPill />
      {/* the link warning and the attachment viewer, for every screen */}
      <ChatOverlays />
      {/* team notices, policy changes, due reminders, Save data offer, session watch */}
      <AppNotices />
      {/* the app's own questions asked from outside a screen (leaving a form) */}
      <AppDialogHost />
    </ClientProvider>
  );
}
