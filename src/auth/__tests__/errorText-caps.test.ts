import { i18n } from "@lingui/core";

import { errorText } from "../errorText";
import { AuthError } from "../flow";

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

const err = (type: string, body: Record<string, unknown> = {}) =>
  new AuthError("Unknown", type, { type, body });

describe("creation caps use the web's sentences", () => {
  it.each([
    ["TooManyOwnedServers", { max: 10 }, "You own 10 servers, the most one person can own. Delete one or give it to someone else first."],
    ["TooManyFriends", { max: 1000 }, "You have 1000 friends, the most one person can have. Remove a friend first."],
    ["FriendHasTooManyFriends", { max: 1000 }, "They have 1000 friends already, the most one person can have."],
    ["TooManyInvites", { max: 999 }, "This server has 999 invite links already. Delete an old one first."],
    ["TooManyCategories", { max: 50 }, "This server has 50 categories already, the most it can have."],
    ["TooManyCategoryChannels", { max: 50 }, "This category has 50 channels already. Put the channel in another category."],
  ])("%s", (type, body, text) => {
    expect(errorText(i18n, err(type, body))).toBe(text);
  });

  it("falls back to the known limits when the server sends no max", () => {
    expect(errorText(i18n, err("TooManyFriends"))).toContain("1000 friends");
    expect(errorText(i18n, err("TooManyInvites"))).toContain("999 invite links");
    expect(errorText(i18n, err("TooManyCategories"))).toContain("50 categories");
  });

  it("names the daily and weekly server pace", () => {
    expect(errorText(i18n, err("TooManyServerCreations", { max: 3, days: 1 }))).toBe(
      "You've made 3 servers today, the most for one day. Try again tomorrow.",
    );
    expect(errorText(i18n, err("TooManyServerCreations", { max: 5, days: 7 }))).toBe(
      "You've made 5 servers this week, the most for one week. Try again in a few days.",
    );
    const at = Date.UTC(2026, 11, 4, 12);
    const date = new Date(at).toLocaleDateString("en", { dateStyle: "long" });
    expect(errorText(i18n, err("TooManyServerCreations", { max: 5, days: 7, resets_at: at }))).toBe(
      `You've made 5 servers this week, the most for one week. You can make another on ${date}.`,
    );
  });

  it("keeps the generic words when a server pace has no number", () => {
    expect(errorText(i18n, err("TooManyServerCreations"))).toBe("Something went wrong. Try again in a moment.");
  });
});

describe("privacy refusals use the web's sentences", () => {
  it.each([
    ["DirectMessagesRestricted", "This person's privacy settings don't let you message them. Try sending a friend request."],
    ["FriendRequestsRestricted", "This person's privacy settings don't let you send them a friend request."],
    ["GroupInvitesRestricted", "This person's privacy settings don't let you add them to group chats."],
  ])("%s", (type, text) => {
    expect(errorText(i18n, err(type))).toBe(text);
  });
});

describe("26.4.0 sentences from the web", () => {
  it("names the refused right where the web does", () => {
    expect(errorText(i18n, err("MissingPermission", { permission: "CreatePolls" }))).toBe("You can't start polls in this channel.");
    expect(errorText(i18n, err("MissingPermission", { permission: "CreateThreads" }))).toBe("You can't start threads in this channel.");
    expect(errorText(i18n, err("MissingPermission", { permission: "ManageServer" }))).toBe("You do not have permission to do this.");
    expect(errorText(i18n, err("MissingPermission"))).toBe("You do not have permission to do this.");
  });

  it("has a sentence for the types it used to leave generic", () => {
    expect(errorText(i18n, err("AlreadyPinned"))).toBe("This message is already pinned.");
    expect(errorText(i18n, err("ThreadsDisabled"))).toBe("Threads are off in this server. Existing ones can only be read.");
    expect(errorText(i18n, err("TooManySpeakers", { max: 5 }))).toBe("The stage has 5 speakers already. Send one back to the listeners first.");
    expect(errorText(i18n, err("ServerEventOverCapacity", { capacity: 20 }))).toBe("All 20 seats are taken. Confirm to seat one more person.");
    expect(errorText(i18n, err("FeatureDisabled", { feature: "server_events_server" }))).toBe("Events are off in this server.");
    expect(errorText(i18n, err("FeatureDisabled"))).toBe("This feature is currently disabled.");
  });
});
