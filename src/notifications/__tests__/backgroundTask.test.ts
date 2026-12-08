// babel-jest hoists the jest.mock calls above these imports
import * as Notifications from "expo-notifications";

import { handlePushData } from "../backgroundTask";

const mockStore = new Map<string, string>();
jest.mock("@/lib/secureStorage", () => ({
  secureStorage: {
    get: async (k: string) => mockStore.get(k) ?? null,
    set: async (k: string, v: string) => void mockStore.set(k, v),
    remove: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock("expo-localization", () => ({ getLocales: () => [{ languageTag: "en" }] }));
jest.mock("expo-task-manager", () => ({ isTaskDefined: () => true, defineTask: jest.fn() }));
jest.mock("expo-notifications", () => ({
  scheduleNotificationAsync: jest.fn(async () => "id"),
  dismissNotificationAsync: jest.fn(async () => {}),
  BackgroundNotificationTaskResult: {},
}));
jest.mock("../store", () => ({ loadCache: async () => ({ ts: 0, dirty: false, value: "", servers: {}, serverDefaults: {} }) }));

const PUSH = { type: "push.message", channel: "01ARZ3NDEKTSV4RRFFQ69G5FAV", author_name: "dummy", body: "hello", author: "01ARZ3NDEKTSV4RRFFQ69G5FAW" };
const SESSION = { id: "S", token: "t", userId: "U", apiUrl: "https://api.test" };

describe("a push while the app is closed", () => {
  beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
  });

  it("shows nothing when nobody is signed in on this phone", async () => {
    await handlePushData(PUSH);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("shows it for a signed-in session", async () => {
    mockStore.set("zrzur.session", JSON.stringify(SESSION));
    await handlePushData(PUSH);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });
});
