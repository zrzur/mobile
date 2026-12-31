/* eslint-disable @typescript-eslint/no-require-imports -- each test loads the module fresh after jest.doMock */
// The notification decision through the Rust core. Jest has no native
// module, so the core is replaced by a line-for-line copy of
// zrzur-logic's should_notify (crates/zrzur-logic/src/client/
// notifications_controller.rs): this checks that the facts the app hands
// over give the same answer as levels.shouldNotify in every case. The real
// core is compared the same way on a device at start (development builds).

import type { NotificationFacts } from "zrzur-core";

const NotifyChannelKind = { SavedMessages: 0, DirectMessage: 1, Group: 2, TextChannel: 3 } as const;
const NotifyLevel = { All: 0, Mention: 1, None: 2 } as const;
const Presence = { Online: 0, Idle: 1, Focus: 2, Busy: 3, Invisible: 4 } as const;
const Tags = { Notify: "Notify", Quiet: "Quiet" } as const;

function rustShouldNotify(f: NotificationFacts): boolean {
  const own = !!f.selfId && f.authorId === f.selfId;
  const reading = f.viewingChannelId === f.channelId && f.focused && f.visible;
  if (own || reading) return false;
  if (f.authorBlocked || f.authorIgnored) return false;
  if (f.channelKind === undefined) return false;
  if (f.channelMuted || f.pendingRequest) return false;
  if (f.level === NotifyLevel.None) return false;
  if (f.level === NotifyLevel.Mention && !f.mentioned) return false;
  if (f.presence === Presence.Busy) return false;
  if (f.presence === Presence.Focus && !f.mentioned) return false;
  return f.channelKind !== NotifyChannelKind.SavedMessages;
}

function mockCore(decide: (f: NotificationFacts) => { tag: string }) {
  jest.doMock("zrzur-core", () => ({
    NotifyChannelKind,
    NotifyLevel,
    Presence,
    NotificationDecision_Tags: Tags,
    notificationDecision: decide,
  }));
}

describe("decideNotify with the core", () => {
  beforeEach(() => jest.resetModules());

  it("agrees with shouldNotify in every case", () => {
    mockCore((f) => ({ tag: rustShouldNotify(f) ? Tags.Notify : Tags.Quiet }));
    const { notifyParity, notifyCases } = require("../decide") as typeof import("../decide");
    const cases = notifyCases();
    expect(cases.length).toBe(27_648);
    expect(notifyParity()).toEqual([]);
  });

  it("asks the core", () => {
    const decide = jest.fn(() => ({ tag: Tags.Notify }));
    mockCore(decide);
    const { decideNotify, notifyCases } = require("../decide") as typeof import("../decide");
    // a case the TypeScript rules keep quiet (own message): the core's answer wins
    const own = notifyCases().find((c) => c.authorId === "me")!;
    expect(decideNotify(own)).toBe(true);
    expect(decide).toHaveBeenCalledTimes(1);
  });

  it("hands over the facts the core reads", () => {
    mockCore(() => ({ tag: Tags.Quiet }));
    const { coreFacts } = require("../decide") as typeof import("../decide");
    const { rustCore } = require("@/lib/rustCore") as typeof import("@/lib/rustCore");
    const facts = coreFacts(rustCore()!, {
      selfId: "",
      authorId: "a",
      authorBlocked: false,
      channelId: "c",
      channelType: "TextChannel",
      serverId: "s",
      serverDefault: "All",
      viewingChannelId: undefined,
      appActive: false,
      mentioned: true,
      presence: "Dnd",
      options: { server: {}, channel: {}, server_mutes: { s: {} }, channel_mutes: {}, suppress_everyone: {}, suppress_roles: {} },
      now: 0,
    });
    expect(facts).toMatchObject({
      selfId: undefined,
      channelKind: NotifyChannelKind.TextChannel,
      channelMuted: true,
      level: NotifyLevel.All,
      presence: Presence.Online,
      focused: false,
      visible: false,
    });
  });

  it("falls back to the TypeScript rules when the core throws", () => {
    mockCore(() => {
      throw new Error("boom");
    });
    const { decideNotify, notifyCases } = require("../decide") as typeof import("../decide");
    const { shouldNotify } = require("../levels") as typeof import("../levels");
    for (const c of notifyCases().slice(0, 500)) expect(decideNotify(c)).toBe(shouldNotify(c));
  });
});

describe("decideNotify without the core", () => {
  beforeEach(() => {
    jest.resetModules();
    jest.doMock("zrzur-core", () => {
      throw new Error("no native module");
    });
  });

  it("uses the TypeScript rules", () => {
    const { decideNotify, notifyCases, notifyParity } = require("../decide") as typeof import("../decide");
    const { shouldNotify } = require("../levels") as typeof import("../levels");
    expect(notifyParity()).toBeNull();
    for (const c of notifyCases().slice(0, 500)) expect(decideNotify(c)).toBe(shouldNotify(c));
  });
});
