import { pendingInviteCode, peekLink, rememberLink, takeLink } from "../pending";

describe("a kept invite link", () => {
  it("reads the code of an invite, nothing for other links", () => {
    expect(pendingInviteCode("/invite-preview/AbC123")).toBe("AbC123");
    expect(pendingInviteCode("/channel/abc")).toBeUndefined();
    expect(pendingInviteCode(undefined)).toBeUndefined();
  });
  it("peeking keeps the link for after sign-in", () => {
    rememberLink("/invite-preview/AbC123", 1000);
    expect(peekLink(2000)).toBe("/invite-preview/AbC123");
    expect(takeLink(2000)).toBe("/invite-preview/AbC123");
    expect(peekLink(2000)).toBeUndefined();
  });
});
