import { Client } from "@zrzur/sdk/solid";

import { cleanStartData, dropStale, preloadStart, seedPreviews, startDataFrom, MAX_START_ITEMS } from "../startSnapshot";

const mockPages: Record<string, unknown> = {};
jest.mock("@/chat/messageCache", () => ({ cachedStart: jest.fn(async () => undefined), saveStart: jest.fn(), cachedPage: jest.fn(async (_o: string, id: string) => mockPages[id]) }));


const user = (id: string, extra: object = {}) => ({ _id: id, username: id, discriminator: "0001", relationship: "None", online: false, ...extra });
const server = (id: string, name: string) => ({ _id: id, owner: "me", name, channels: [], default_permissions: 0 });
const member = (s: string, u: string) => ({ _id: { server: s, user: u }, joined_at: "2026-01-01T00:00:00.000Z" });
const channel = (id: string, name: string) => ({ _id: id, channel_type: "TextChannel", server: "S1", name });

const ready = (over: Partial<Record<string, unknown[]>> = {}) =>
  ({
    type: "Ready",
    users: [user("me", { relationship: "User" }), user("U2")],
    servers: [server("S1", "Old name")],
    members: [member("S1", "me")],
    channels: [channel("C1", "general"), channel("C2", "old-room")],
    emojis: [],
    ...over,
  }) as never;

const newClient = () => new Client({ baseURL: "https://api.example.test" });

it("keeps the parts of a Ready the next start draws", () => {
  const data = startDataFrom(ready())!;
  expect(data.users.map((u) => u._id)).toEqual(["me", "U2"]);
  expect(data.servers).toHaveLength(1);
  expect(Object.keys(data)).toEqual(["users", "servers", "members", "channels", "emojis"]);
});

it("skips an account too big to be worth saving", () => {
  const users = Array.from({ length: MAX_START_ITEMS + 1 }, (_, i) => user(`U${i}`));
  expect(startDataFrom(ready({ users }))).toBeUndefined();
});

it("refuses a damaged copy and drops broken entries", () => {
  expect(cleanStartData(null)).toBeUndefined();
  expect(cleanStartData({ users: "x" })).toBeUndefined();
  const data = cleanStartData({ users: [user("a"), { nope: 1 }], servers: [], channels: [], members: [{ _id: "bad" }] })!;
  expect(data.users).toHaveLength(1);
  expect(data.members).toHaveLength(0);
  expect(data.emojis).toEqual([]);
});

it("draws the saved copy at once, then the live Ready replaces and prunes it", () => {
  const client = newClient();
  const put = preloadStart(client, startDataFrom(ready())!);
  // drawn before the live connection
  expect(client.servers.get("S1")?.name).toBe("Old name");
  expect(client.channels.get("C2")).toBeDefined();
  expect(client.user?.id).toBe("me");

  // the live Ready: the server was renamed and one channel deleted
  const live = ready({ servers: [server("S1", "New name")], channels: [channel("C1", "general")] });
  client.events.emit("event", live);
  dropStale(client, put, startDataFrom(live)!);

  expect(client.servers.get("S1")?.name).toBe("New name");
  expect(client.channels.get("C1")).toBeDefined();
  expect(client.channels.get("C2")).toBeUndefined();
  expect(client.serverMembers.getByKey({ server: "S1", user: "me" })).toBeDefined();
});

it("shows a conversation's last message from the phone's cache at start", async () => {
  const client = newClient();
  const dm = { _id: "D1", channel_type: "DirectMessage", recipients: ["me", "U2"], active: true, last_message_id: "M2" };
  preloadStart(client, startDataFrom(ready({ channels: [dm] }))!);
  mockPages.D1 = { messages: [{ _id: "M2", channel: "D1", author: "U2", content: "see you" }, { _id: "M1", channel: "D1", author: "me", content: "hi" }], users: [user("U2")] };
  await seedPreviews(client, "me", [dm]);
  expect(client.messages.get("M2")?.content).toBe("see you");
  expect(client.channels.get("D1")?.lastMessage?.content).toBe("see you");
});
