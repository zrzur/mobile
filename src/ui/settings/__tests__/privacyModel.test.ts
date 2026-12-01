import { type Privacy, hasNewerPrivacy, narrowToPrivate, optimisticPrivacy } from "../user/privacyModel";

const wide: Privacy = {
  direct_messages: "Everyone",
  group_invites: "Everyone",
  message_requests_off: true,
  friend_requests: "Everyone",
  profile: "Mutual",
  mutuals: "Mutual",
};

describe("narrowToPrivate (web privacyModel.ts, server narrow_to_private)", () => {
  it("narrows every wide choice", () => {
    expect(narrowToPrivate(wide)).toEqual({
      direct_messages: "Friends",
      group_invites: "Friends",
      message_requests_off: false,
      friend_requests: "Mutual",
      profile: "Friends",
      mutuals: "Friends",
    });
  });

  it("keeps choices that are already narrower", () => {
    const narrow: Privacy = { direct_messages: "Mutual", group_invites: "Nobody", friend_requests: "Nobody", profile: "Nobody", mutuals: "Friends" };
    expect(narrowToPrivate(narrow)).toEqual({ ...narrow, direct_messages: "Friends", message_requests_off: false });
  });

  it("leaves out fields an older server doesn't send", () => {
    const old = narrowToPrivate({ direct_messages: "Everyone", group_invites: "Friends" });
    expect(old.friend_requests).toBeUndefined();
    expect(old.profile).toBeUndefined();
  });
});

describe("optimisticPrivacy", () => {
  it("narrows when the private account turns on", () => {
    const next = optimisticPrivacy(wide, { private_account: true });
    expect(next.private_account).toBe(true);
    expect(next.direct_messages).toBe("Friends");
  });

  it("only merges other changes", () => {
    expect(optimisticPrivacy(wide, { profile: "Nobody" })).toEqual({ ...wide, profile: "Nobody" });
    expect(optimisticPrivacy(wide, { private_account: false }).direct_messages).toBe("Everyone");
  });
});

describe("hasNewerPrivacy", () => {
  it("needs friend_requests from the server", () => {
    expect(hasNewerPrivacy(wide)).toBe(true);
    expect(hasNewerPrivacy({ direct_messages: "Mutual", group_invites: "Friends" })).toBe(false);
    expect(hasNewerPrivacy(null)).toBe(false);
  });
});
