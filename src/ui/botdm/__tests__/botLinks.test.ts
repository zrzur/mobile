import { botDmsOn, dmBot, markStarted, openBotConversation, resetBotStart, runStart, startOf, startPlace, validStartPayload, waitForStart, waitingPayload } from "../botLinks";

jest.mock("@/ui/server/ulid", () => ({ newUlid: () => "NONCE" }));


const client = (on: boolean, post = jest.fn(async () => ({}))) =>
  ({ configuration: { features: { bot_dms: on } }, api: { post } }) as never;
const botDm = (relationship = "None") => ({ type: "DirectMessage", recipient: { bot: { owner: "o" }, relationship, id: "BOT" } }) as never;

beforeEach(() => resetBotStart());

describe("bot links (web botLinks.ts)", () => {
  it("accepts the payloads the server accepts", () => {
    expect(validStartPayload("ref_1-a")).toBe(true);
    expect(validStartPayload("")).toBe(false);
    expect(validStartPayload("a b")).toBe(false);
    expect(validStartPayload("x".repeat(65))).toBe(false);
  });

  it("reads ?start with or without a payload", () => {
    expect(startOf(new URLSearchParams(""))).toBeUndefined();
    expect(startOf(new URLSearchParams("start"))).toEqual({});
    expect(startOf(new URLSearchParams("start=ref"))).toEqual({ payload: "ref" });
    expect(startOf(new URLSearchParams("start=bad%20one"))).toEqual({});
    expect(startOf({ start: "ref" })).toEqual({ payload: "ref" });
    expect(startOf({ start: "" })).toEqual({});
    expect(startOf({ permissions: "8" })).toBeUndefined();
  });

  it("follows features.bot_dms", () => {
    expect(botDmsOn(client(true))).toBe(true);
    expect(botDmsOn(client(false))).toBe(false);
    expect(botDmsOn(undefined)).toBe(false);
  });

  it("keeps the link's payload until Start is pressed", () => {
    waitForStart("C", "ref");
    expect(waitingPayload("C")).toBe("ref");
    markStarted("C");
    expect(waitingPayload("C")).toBeUndefined();
    waitForStart("D");
    expect(waitingPayload("D")).toBeUndefined();
  });

  it("shows Start only for a waiting link in a DM with an unblocked bot", () => {
    expect(startPlace(client(true), botDm(), true)).toBe("bar");
    expect(startPlace(client(true), botDm(), false)).toBeUndefined();
    expect(startPlace(client(true), botDm("Blocked"), true)).toBeUndefined();
    expect(startPlace(client(false), botDm(), true)).toBeUndefined();
    expect(startPlace(client(true), { type: "DirectMessage", recipient: { relationship: "None" } } as never, true)).toBeUndefined();
    expect(dmBot({ type: "Group" } as never)).toBeUndefined();
  });

  it("sends a Start interaction with the payload, once at a time", async () => {
    const post = jest.fn(async () => ({}));
    const c = client(true, post);
    waitForStart("C", "ref");
    const first = runStart(c, "C", "BOT", "ref");
    expect(await runStart(c, "C", "BOT", "ref")).toBe(false);
    expect(await first).toBe(true);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/interactions/", expect.objectContaining({ type: "Start", application_id: "BOT", channel_id: "C", payload: "ref", nonce: "NONCE" }));
    expect(waitingPayload("C")).toBeUndefined();
  });

  it("opens the bot's conversation, a person's id their profile", async () => {
    const openDM = jest.fn(async () => ({ id: "DM" }));
    const users = new Map<string, unknown>([
      ["BOT", { id: "BOT", bot: {}, openDM }],
      ["PERSON", { id: "PERSON" }],
    ]);
    const c = { users: { get: (id: string) => users.get(id), fetch: jest.fn() } } as never;
    expect(await openBotConversation(c, "BOT", "ref")).toEqual({ channelId: "DM" });
    expect(waitingPayload("DM")).toBe("ref");
    expect(await openBotConversation(c, "PERSON")).toEqual({ person: "PERSON" });
  });
});
