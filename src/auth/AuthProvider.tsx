import type { Api } from "@zrzur/sdk";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { API_URL } from "@/lib/apiUrl";
import { secureStorage } from "@/lib/secureStorage";
import { clearCache as clearNotificationCache } from "@/notifications/store";
import { forgetRecentPlaces } from "@/ui/find/recentPlaces";
import { forgetAccountData } from "@/lib/signOut";

import {
  type AccountStep,
  type LoginResult,
  type MfaMethod,
  createApi,
  logout as logoutRequest,
  nextAccountStep,
  toAuthError,
} from "./flow";
import {
  type Session,
  clearSession,
  loadSession,
  saveSession,
} from "./session";
import { forgetEncryptedChats } from "@/chat/encryptedChats";
import { resetScheduled } from "@/chat/scheduled/store";
import { resetServerTags } from "@/ui/tags/serverTags";
import { resetPreviewQueue } from "@/ui/app/previewQueue";
import { clearMessageCache } from "@/chat/messageCache";

export type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; session: Session; account: AccountStep | "checking" | "offline" };

type AuthContextValue = {
  state: AuthState;
  /** API used by the screens: signed in when there is a session */
  api: Api;
  /** The official API this build talks to */
  apiUrl: string;
  /** Waiting second step after a password login */
  mfa: { ticket: string; methods: MfaMethod[] } | null;
  /** The address a verification email went to */
  pendingEmail: string | null;
  setPendingEmail(email: string | null): void;
  /** Take a login answer: keeps the session, or opens the second step */
  acceptLogin(result: LoginResult): Promise<"done" | "mfa" | "disabled">;
  /** Ask the server where this account stands (username, age, ready) */
  refreshAccount(): Promise<void>;
  /**
   * The live connection was refused: ask the server whether the session
   * still stands (at most once a minute). An ended session signs out and
   * the login screen says "You've been logged out" (web: SignedOut modal).
   */
  checkSession(): void;
  signOut(): Promise<void>;
  /** The session ended on the server (signed out on another device) */
  sessionEnded: boolean;
  dismissSessionEnded(): void;
  /** Close the second step without signing in */
  cancelMfa(): void;
};

/** Least time between two session checks after a refused connection */
const SESSION_CHECK_GAP_MS = 60_000;

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const apiUrl = API_URL;
  const [mfa, setMfa] = useState<AuthContextValue["mfa"]>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [sessionEnded, setSessionEnded] = useState(false);
  const lastSessionCheck = useRef(0);
  // the token of the session this screen is signed in with: an answer for any other one is stale
  const activeToken = useRef<string | null>(null);

  const session = state.status === "signedIn" ? state.session : null;
  const api = useMemo(
    () => (session ? createApi(session.apiUrl, session.token) : createApi(apiUrl)),
    [session, apiUrl],
  );

  const checkAccount = useCallback(async (current: Session) => {
    const signedIn = createApi(current.apiUrl, current.token);
    try {
      const account = await nextAccountStep(signedIn);
      // signed out, or into another account, while this was asking: drop the answer
      if (activeToken.current !== current.token) return;
      // remember whether it was ready, for the next start (session.ts `ready`)
      const ready = account.step === "ready" ? { username: account.username, displayName: account.displayName } : undefined;
      const kept: Session = { ...current, ready };
      if (JSON.stringify(kept.ready) !== JSON.stringify(current.ready)) void saveSession(secureStorage, kept).catch(() => {});
      setState({ status: "signedIn", session: kept, account });
    } catch (err) {
      if (activeToken.current !== current.token) return;
      const error = toAuthError(err);
      if (error.code === "SessionEnded") {
        // the session was ended elsewhere: the same clean-up as a sign-out
        activeToken.current = null;
        await clearSession(secureStorage);
        clearNotificationCache();
        clearMessageCache();
        forgetEncryptedChats();
        resetScheduled();
        resetServerTags();
        // the last lines asked for belong to this account: the next one asks again
        resetPreviewQueue();
        forgetRecentPlaces();
        forgetAccountData();
        setSessionEnded(true);
        setState({ status: "signedOut" });
        return;
      }
      // no answer (offline, server down): an account known to be ready stays open
      setState({ status: "signedIn", session: current, account: current.ready ? { step: "ready", ...current.ready } : "offline" });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const kept = await loadSession(secureStorage);
      if (!alive) return;
      // a session from another API (a test build) is not used here
      const saved = kept && kept.apiUrl === apiUrl ? kept : null;
      if (!saved) {
        setState({ status: "signedOut" });
        return;
      }
      activeToken.current = saved.token;
      if (saved.ready) {
        // ready last time: open the app now (it connects at once) and check in the background
        setState({ status: "signedIn", session: saved, account: { step: "ready", ...saved.ready } });
        void checkAccount(saved);
        return;
      }
      setState({ status: "signedIn", session: saved, account: "checking" });
      await checkAccount(saved);
    })();
    return () => {
      alive = false;
    };
  }, [checkAccount, apiUrl]);

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      api,
      apiUrl,
      mfa,
      pendingEmail,
      setPendingEmail,
      sessionEnded,
      dismissSessionEnded: () => setSessionEnded(false),
      cancelMfa: () => setMfa(null),
      async acceptLogin(result) {
        if (result.kind === "mfa") {
          setMfa({ ticket: result.ticket, methods: result.methods });
          return "mfa";
        }
        setMfa(null);
        setSessionEnded(false);
        if (result.kind === "disabled") return "disabled";
        await saveSession(secureStorage, result.session);
        activeToken.current = result.session.token;
        setState({ status: "signedIn", session: result.session, account: "checking" });
        await checkAccount(result.session);
        return "done";
      },
      async refreshAccount() {
        if (state.status === "signedIn") await checkAccount(state.session);
      },
      checkSession() {
        if (state.status !== "signedIn") return;
        const now = Date.now();
        if (now - lastSessionCheck.current < SESSION_CHECK_GAP_MS) return;
        lastSessionCheck.current = now;
        void checkAccount(state.session);
      },
      async signOut() {
        activeToken.current = null;
        if (state.status === "signedIn") {
          const signedIn = createApi(state.session.apiUrl, state.session.token);
          // the logout may not reach the server: stop pushes to this phone first
          await signedIn.post("/push/unsubscribe").catch(() => {});
          await logoutRequest(signedIn);
        }
        await clearSession(secureStorage);
        // the closed-app copy of the mutes and levels belongs to this account
        clearNotificationCache();
        // the saved messages of recent channels belong to this account
        clearMessageCache();
        forgetEncryptedChats();
        resetScheduled();
        resetServerTags();
        // the last lines asked for belong to this account: the next one asks again
        resetPreviewQueue();
        forgetRecentPlaces();
        // tournaments, the settings asked for and the servers' perks belong to this account (lib/signOut.ts)
        forgetAccountData();
        setMfa(null);
        setState({ status: "signedOut" });
      },
    }),
    [state, api, apiUrl, mfa, pendingEmail, sessionEnded, checkAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth outside AuthProvider");
  return value;
}
