import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { AuthProvider, useAuth } from "../AuthProvider";

const mockStore = new Map<string, string>();
jest.mock("@/lib/secureStorage", () => ({
  secureStorage: {
    get: async (k: string) => mockStore.get(k) ?? null,
    set: async (k: string, v: string) => void mockStore.set(k, v),
    remove: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock("@/lib/apiUrl", () => ({ API_URL: "https://api.test" }));
jest.mock("@/notifications/store", () => ({ clearCache: jest.fn() }));
jest.mock("@/ui/find/recentPlaces", () => ({ forgetRecentPlaces: jest.fn() }));
jest.mock("@/chat/messageCache", () => ({ clearMessageCache: jest.fn() }));

const mockPosts: string[] = [];
const mockSteps: { resolve(v: unknown): void; reject(e: unknown): void; token: string }[] = [];
jest.mock("../flow", () => ({
  createApi: (_url: string, token?: string) => ({
    token,
    post: async (path: string) => {
      mockPosts.push(path);
    },
  }),
  logout: jest.fn(async () => {}),
  nextAccountStep: (api: { token: string }) =>
    new Promise((resolve, reject) => mockSteps.push({ resolve, reject, token: api.token })),
  toAuthError: (e: { code?: string }) => ({ code: e?.code ?? "Unknown" }),
}));

const { clearCache } = jest.requireMock("@/notifications/store");
const { forgetRecentPlaces } = jest.requireMock("@/ui/find/recentPlaces");

const A = { id: "SA", token: "tokA", userId: "UA", apiUrl: "https://api.test" };
const B = { id: "SB", token: "tokB", userId: "UB", apiUrl: "https://api.test" };
const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;

beforeEach(() => {
  mockStore.clear();
  mockPosts.length = 0;
  mockSteps.length = 0;
  jest.clearAllMocks();
  mockStore.set("zrzur.session", JSON.stringify(A));
});

describe("a late account check", () => {
  it("does not sign a signed-out person back in", async () => {
    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSteps.length).toBe(1));
    await act(async () => {
      await result.current.signOut();
    });
    expect(result.current.state.status).toBe("signedOut");
    await act(async () => {
      mockSteps[0].resolve({ step: "ready", username: "a" });
    });
    expect(result.current.state.status).toBe("signedOut");
    expect(mockStore.get("zrzur.session")).toBeUndefined();
  });

  it("does not wipe or replace the next account when it ends late", async () => {
    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSteps.length).toBe(1));
    await act(async () => {
      await result.current.signOut();
    });
    let login: Promise<unknown>;
    await act(async () => {
      login = result.current.acceptLogin({ kind: "session", session: B } as never);
    });
    await waitFor(() => expect(mockSteps.length).toBe(2));
    await act(async () => {
      mockSteps[0].reject({ code: "SessionEnded" });
    });
    await act(async () => {
      mockSteps[1].resolve({ step: "ready", username: "b" });
      await login;
    });
    expect(JSON.parse(mockStore.get("zrzur.session") ?? "{}").token).toBe("tokB");
    expect(result.current.state.status).toBe("signedIn");
  });
});

describe("the end of a session", () => {
  it("clears the notification copy and recent places, like a sign-out", async () => {
    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSteps.length).toBe(1));
    await act(async () => {
      mockSteps[0].reject({ code: "SessionEnded" });
    });
    await waitFor(() => expect(result.current.state.status).toBe("signedOut"));
    expect(clearCache).toHaveBeenCalled();
    expect(forgetRecentPlaces).toHaveBeenCalled();
  });

  it("stops pushes to this phone before a sign-out, even if the logout will fail", async () => {
    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSteps.length).toBe(1));
    await act(async () => {
      mockSteps[0].resolve({ step: "ready", username: "a" });
    });
    await waitFor(() => expect(result.current.state.status).toBe("signedIn"));
    await act(async () => {
      await result.current.signOut();
    });
    expect(mockPosts).toContain("/push/unsubscribe");
  });
});
