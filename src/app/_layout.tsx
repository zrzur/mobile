import "../polyfills";
import "@/notifications/backgroundTask";

import { I18nProvider } from "@lingui/react";
import { useFonts } from "expo-font";
import { Stack, router, useRootNavigationState, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { View, Platform } from "react-native";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { ThemeProvider, useTheme } from "@/theme/ThemeProvider";
import { i18n, initI18n, reloadApp } from "@/i18n/i18n";
import { FONT_FILES } from "@/theme/fonts";
import { fontsAtStart } from "@/theme/fontPrefs";
import { webDir } from "@/ui/kit/direction";
import { needsRedirect, redirectReady } from "@/auth/redirect";
import { SystemAppearance } from "@/ui/SystemAppearance";
import { GestureRoot } from "@/ui/kit/GestureRoot";
import { ToastLayer } from "@/ui/kit/toast";
import { loadHapticsPref } from "@/ui/kit/haptics";
import { coreSelfCheck, coreVersion } from "@/lib/rustCore";
import { notifyCases, notifyParity } from "@/notifications/decide";
import { FADE_DURATION } from "@/ui/app/transitions";
import { useReduceMotion } from "@/ui/kit/motion";
import { useBrowserTheme } from "@/ui/kit/openLink";
import { installNavGuard } from "@/ui/kit/navGuard";
import { attachMemoryRelief } from "@/lib/memoryRelief";

// development builds: prove the Rust core answers across the bridge (proposal 0046)
if (__DEV__) {
  const failures = coreSelfCheck();
  if (failures) console.log(failures.length ? `[core] self-check failed: ${failures.join("; ")}` : `[core] ${coreVersion()} self-check ok`);
  // the core and the TypeScript rules give the same notification answers (after start: ~1 s)
  setTimeout(() => {
    const started = Date.now();
    const mismatches = notifyParity();
    if (mismatches)
      console.log(
        mismatches.length
          ? `[core] notifications differ in ${mismatches.length} of ${notifyCases().length} cases, first: ${JSON.stringify(mismatches[0])}`
          : `[core] notifications agree in ${notifyCases().length} cases (${Date.now() - started} ms)`,
      );
  }, 5000);
}

SplashScreen.preventAutoHideAsync().catch(() => {});
void loadHapticsPref();

/**
 * In a browser every scroll area shows a lasting scrollbar, which a phone
 * never does (iOS and Android show a thin one only while you scroll). The
 * web preview hides them; scrolling itself is unchanged.
 */
if (Platform.OS === "web" && typeof document !== "undefined" && !document.getElementById("zrzur-no-scrollbars")) {
  const style = document.createElement("style");
  style.id = "zrzur-no-scrollbars";
  style.textContent = "*{scrollbar-width:none}*::-webkit-scrollbar{display:none;width:0;height:0}";
  document.head.appendChild(style);
}

/** The longest the splash waits for a chosen font (never for the network: offline keeps the default) */
const CHOSEN_FONT_WAIT_MS = 1500;

// a page tapped several times quickly opens once (every router.push in the app)
installNavGuard();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const [languageReady, setLanguageReady] = useState(false);
  // a font chosen in Appearance: drawn from the first screen when it is in quickly, else it swaps in later
  const [chosenFontsReady, setChosenFontsReady] = useState(false);

  useEffect(() => {
    void fontsAtStart(CHOSEN_FONT_WAIT_MS).then(() => setChosenFontsReady(true));
  }, []);

  // low RAM: picture memory is let go in the background and on a memory warning
  useEffect(() => attachMemoryRelief(), []);

  useEffect(() => {
    initI18n()
      // a reload that cannot happen (no updates module) shows the app as it is
      .then(({ reload }) => (reload ? reloadApp().catch(() => setLanguageReady(true)) : setLanguageReady(true)))
      .catch(() => setLanguageReady(true));
  }, []);

  const ready = (fontsLoaded || !!fontError) && languageReady && chosenFontsReady;

  return (
    // the saved session is read (and the account's step asked for) while the
    // fonts and the language load, not after them: the splash goes sooner
    <AuthProvider>
      {ready ? (
        // one gesture root for the whole app (swipe rows, sheets, viewers)
        <GestureRoot toasts={false}>
          <I18nProvider i18n={i18n}>
            {/* the insets known from the first frame: without them the first screen drew
                under the status bar until the native insets came in */}
            <SafeAreaProvider initialMetrics={initialWindowMetrics}>
              <ThemeProvider>
                <Routes />
              </ThemeProvider>
            </SafeAreaProvider>
          </I18nProvider>
        </GestureRoot>
      ) : null}
    </AuthProvider>
  );
}

function Routes() {
  const { state } = useAuth();
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  useBrowserTheme();

  const segments = useSegments();
  const navigation = useRootNavigationState();

  const signedOut = state.status === "signedOut";
  const account = state.status === "signedIn" ? state.account : undefined;
  // a signed-in account whose step is still being asked for: stay where the address points
  const checking = account === "checking";
  const step = typeof account === "object" ? account.step : undefined;
  const setup = step === "username" || step === "age";
  const inside = state.status === "signedIn" && !setup;
  const group = signedOut ? "(auth)" : setup ? "(setup)" : "(app)";
  const home = signedOut ? "/login" : step === "username" ? "/username" : step === "age" ? "/age" : "/home";

  // the splash stays while the account's step is asked for (the app waits for it)
  useEffect(() => {
    if (state.status !== "loading" && !checking) SplashScreen.hideAsync().catch(() => {});
  }, [state.status, checking]);

  // each state lives in its own group: send the person there when it changes,
  // once the root navigator is ready and lists that group (a guard that just
  // opened registers its group a render later; navigating before that sends
  // REMOVE_ROUTES / ROUTE_NAMES_CHANGED to a navigator that is going away)
  const routeNames = (navigation?.routeNames ?? []).join(",");
  useEffect(() => {
    if (state.status === "loading" || checking || !navigation?.key) return;
    if (!redirectReady(routeNames.split(","), group)) return;
    if (needsRedirect(segments, group, setup ? home.slice(1) : undefined)) router.replace(home);
  }, [state.status, checking, navigation?.key, routeNames, segments, group, home, setup]);

  if (state.status === "loading") return null;

  return (
    // web: one `dir` for the whole app (react-native-web reads start/end from it)
    // the frame colour behind every screen: nothing white or black shows mid-transition
    <View {...webDir()} style={{ flex: 1, backgroundColor: palette.frame }}>
    <StatusBar style={palette.dark ? "light" : "dark"} />
    <SystemAppearance />
    <Stack
      screenOptions={{
        headerShown: false,
        // signed out, setup, signed in: a quiet cross-fade between the groups
        animation: reduce ? "none" : "fade",
        animationDuration: FADE_DURATION,
        contentStyle: { backgroundColor: palette.frame },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      {/* account links from email: the token is the proof, so they open signed in or out */}
      <Stack.Screen name="delete/[token]" options={{ animation: reduce ? "fade" : "default" }} />
      <Stack.Screen name="confirm-change/[token]" options={{ animation: reduce ? "fade" : "default" }} />
      <Stack.Protected guard={signedOut}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={setup}>
        <Stack.Screen name="(setup)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={inside}>
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
    {/* the app's toasts (kit/toast): above every screen, under the Modals */}
    <ToastLayer />
    </View>
  );
}
