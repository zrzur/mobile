/**
 * The last look at a message before it leaves this phone (proposal 0023),
 * whoever wrote it: the message box, the outbox, a forward, an invite, a
 * poll, a sticker, an edit. This phone cannot encrypt, so nothing goes into a
 * chat known to be encrypted (web e2ee/door.ts).
 */
import type { Client } from "@zrzur/sdk/solid";

import { encryptedChatsLoaded, isEncryptedChat, loadEncryptedChats, markEncryptedChat } from "./encryptedChats";

/** Said like the server's own refusal, so the outbox and the texts know it */
export class EncryptedChatError extends Error {
  readonly type = "E2eeRequired";
  constructor() {
    super("this chat is end-to-end encrypted");
  }
}

/** The chat a request would write words into; undefined for any other request */
export function chatWrittenTo(method: string, path: string, params: unknown): string | undefined {
  const verb = method.toLowerCase();
  const route = path.split(/[?#]/)[0].replace(/\/+$/, "");
  const body = (params && typeof params === "object" ? params : {}) as Record<string, unknown>;
  if (verb === "post" && route === "/users/@me/scheduled_messages") return typeof body.channel === "string" ? body.channel : undefined;
  const match = /^\/channels\/([^/]+)\/messages(?:\/([^/]+))?$/.exec(route);
  if (!match) return undefined;
  if (verb === "post" && (!match[2] || match[2] === "forward")) return match[1];
  // hiding the embeds of an old message says nothing
  const says = ["content", "embeds", "components"].some((name) => (Array.isArray(body[name]) ? (body[name] as unknown[]).length > 0 : !!body[name]));
  return verb === "patch" && match[2] && says ? match[1] : undefined;
}

/** Refuses when the chat is known to be encrypted (after the kept list is read) */
export async function assertNotEncrypted(channelId: string): Promise<void> {
  await encryptedChatsLoaded();
  if (isEncryptedChat(channelId)) throw new EncryptedChatError();
}

type Request = (method: string, path: string, params?: unknown, config?: unknown) => Promise<unknown>;

/** Put the check in front of a client's requests, and learn from what it receives */
export function attachEncryptedChats(client: Client, account: string) {
  void loadEncryptedChats(client.options.baseURL as string, account);

  // `post`, `patch`, … go through `req`
  const api = client.api as unknown as Record<"req" | "raw", Request>;
  for (const name of ["req", "raw"] as const) {
    const send = api[name];
    api[name] = async (method, path, params, config) => {
      const channelId = chatWrittenTo(method, path, params);
      if (channelId) await assertNotEncrypted(channelId);
      return send.call(api, method, path, params, config);
    };
  }

  // every encrypted message loaded or received, on screen or not
  client.messageCodec = {
    encode: async (_channel, data) => ({ data }),
    encodeEdit: async () => {
      throw new EncryptedChatError();
    },
    decode: (message) => markEncryptedChat(message.channelId),
  };
  // someone moved the chat's encryption group on: it has one
  client.on("e2eeEvent", (event) => {
    if (event.type === "E2eeCommit") markEncryptedChat(event.channel);
  });
}
