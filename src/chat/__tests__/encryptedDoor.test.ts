/**
 * Once a chat is known on this phone to be encrypted, nothing readable leaves
 * for it, whatever the server answers and whoever wrote it.
 */
import { Client } from "@zrzur/sdk/solid";

import { encryptedChatsLoaded, forgetEncryptedChats, isEncryptedChat, loadEncryptedChats, markEncryptedChat } from "../encryptedChats";
import { attachEncryptedChats, chatWrittenTo } from "../encryptedDoor";

const mockDisk: Record<string, unknown> = {};
jest.mock("../persist", () => ({
  jsonFile: (name: string, clean: (raw: unknown) => unknown) => ({
    read: async () => clean(mockDisk[name]),
    write: (value: unknown) => {
      mockDisk[name] = JSON.parse(JSON.stringify(value));
    },
  }),
}));

const API = "https://api.example.test";
const DM = "01DMENCRYPTED";
const PLAIN = "01DMPLAIN";
const SECRET = "the secret words";
const REFUSED = { type: "E2eeRequired" };

let sent: { path: string; body: string }[] = [];

function make(account = "me") {
  const client = new Client({ baseURL: API });
  attachEncryptedChats(client, account);
  for (const id of [DM, PLAIN]) client.channels.getOrCreate(id, { _id: id, channel_type: "DirectMessage", recipients: ["me", "omar"], active: true } as never);
  return client;
}

const receive = (client: Client, channel: string) =>
  client.messages.getOrCreate("01SECRET", { _id: "01SECRET", channel, author: "omar", e2ee: { epoch: 1, device: "d", data: "AA==" } } as never, true);

beforeEach(() => {
  sent = [];
  jest.spyOn(globalThis, "fetch").mockImplementation((async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    sent.push({ path, body: String(init.body ?? "") });
    const text = JSON.stringify({ _id: "01SENT", channel: path.split("/")[2], author: "me" });
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => text };
  }) as never);
});
afterEach(() => {
  forgetEncryptedChats();
  jest.restoreAllMocks();
});

it("takes no message, poll, sticker, forward, edit or scheduled message", async () => {
  const client = make();
  receive(client, DM);
  expect(isEncryptedChat(DM)).toBe(true);
  const dm = client.channels.get(DM)!;
  const old = client.messages.getOrCreate("01OLD", { _id: "01OLD", channel: PLAIN, author: "me", content: "old" } as never);
  const here = client.messages.getOrCreate("01HERE", { _id: "01HERE", channel: DM, author: "me", content: "old" } as never);
  for (const attempt of [
    () => dm.sendMessage(SECRET),
    () => dm.sendMessage({ poll: { question: SECRET } } as never),
    () => dm.sendMessage({ sticker: SECRET } as never),
    () => old.forward(dm, SECRET),
    () => here.edit({ content: SECRET }),
    () => client.api.post("/users/@me/scheduled_messages" as never, { channel: DM, content: SECRET } as never),
  ])
    await expect(attempt()).rejects.toMatchObject(REFUSED);
  expect(sent).toEqual([]);

  // every other chat goes on as before
  await client.channels.get(PLAIN)!.sendMessage(SECRET);
  expect(sent.map((s) => s.path)).toEqual([`/channels/${PLAIN}/messages`]);
});

it("still knows the chat after the app starts again, before anything is sent", async () => {
  receive(make(), DM);
  await encryptedChatsLoaded();
  await Promise.resolve();
  // a new start: another account's list in memory, the file as it was
  const kept = { ...mockDisk };
  await loadEncryptedChats(API, "someone-else");
  Object.assign(mockDisk, kept);
  expect(isEncryptedChat(DM)).toBe(false);

  // sent at once, while the file is still being read
  const client = make();
  await expect(client.channels.get(DM)!.sendMessage(SECRET)).rejects.toMatchObject(REFUSED);
  expect(sent).toEqual([]);
});

it("keeps the list per account and drops it at sign-out", async () => {
  await loadEncryptedChats(API, "me");
  markEncryptedChat(DM);
  await encryptedChatsLoaded();
  await Promise.resolve();
  expect(JSON.stringify(mockDisk)).toContain(DM);
  await loadEncryptedChats(API, "omar");
  expect(isEncryptedChat(DM)).toBe(false);
  await loadEncryptedChats(API, "me");
  expect(isEncryptedChat(DM)).toBe(true);
  forgetEncryptedChats();
  expect(JSON.stringify(mockDisk)).not.toContain(DM);
});

it("looks only at requests that write words into a chat", () => {
  expect(chatWrittenTo("post", "/channels/c/messages?x=1", {})).toBe("c");
  expect(chatWrittenTo("PATCH", "/channels/c/messages/m", { content: "x" })).toBe("c");
  expect(chatWrittenTo("patch", "/channels/c/messages/m", { embeds: [] })).toBeUndefined();
  for (const path of ["/channels/c/messages/m/pin", "/channels/c/typing", "/channels/c/messages/m/reactions/x"]) expect(chatWrittenTo("post", path, {})).toBeUndefined();
  expect(chatWrittenTo("delete", "/channels/c/messages/m", {})).toBeUndefined();
});
