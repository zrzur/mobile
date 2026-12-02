import { arrivalHref, joinBody, nameTooShort, readJoinAnswer, timeLeft } from "../joinByLink";

const session = { _id: "S1", token: "tok", user_id: "U1" };
const API = "https://api.zrzur.com";

describe("join from an invite in one step", () => {
  it("sends the name, email, month of birth and invite, the captcha only when there is one", () => {
    expect(joinBody({ email: " a@b.c ", name: " Ada ", year: 1994, month: 3, invite: "abc", captcha: null })).toEqual({
      email: "a@b.c",
      display_name: "Ada",
      birth_month: "1994-03",
      invite: "abc",
    });
    expect(joinBody({ email: "a@b.c", name: "Ada", year: 2001, month: 11, invite: "abc", captcha: "tok" })).toMatchObject({ birth_month: "2001-11", captcha: "tok" });
  });

  it("asks for a name of at least two characters", () => {
    expect(nameTooShort(" A ")).toBe(true);
    expect(nameTooShort("Al")).toBe(false);
  });

  it("reads each answer", () => {
    expect(readJoinAnswer({ result: "CheckEmail" }, API)).toEqual({ kind: "check-email" });
    const kept = { id: "S1", token: "tok", userId: "U1", apiUrl: API };
    const confirm_by = "2026-12-05T10:00:00Z";
    expect(readJoinAnswer({ result: "Entered", session, confirm_by, joined: { type: "Server", server: { _id: "X" } } }, API)).toEqual({ kind: "joined", session: kept });
    expect(readJoinAnswer({ result: "Entered", session, confirm_by, joined: { type: "JoinRequest" } }, API)).toEqual({ kind: "requested", session: kept });
    expect(readJoinAnswer({ result: "Entered", session, confirm_by, join_error: "Banned" }, API)).toEqual({ kind: "refused", session: kept, error: "Banned" });
  });

  it("lands in the invite's channel", () => {
    expect(arrivalHref("C1")).toBe("/channel/C1");
  });

  it("says how long is left in days, then hours, never below one hour", () => {
    const now = Date.parse("2026-12-02T10:00:00Z");
    expect(timeLeft("2026-12-05T10:00:00Z", now)).toEqual({ unit: "days", count: 3 });
    expect(timeLeft("2026-12-03T09:00:00Z", now)).toEqual({ unit: "hours", count: 23 });
    expect(timeLeft("2026-12-02T09:00:00Z", now)).toEqual({ unit: "hours", count: 1 });
  });
});
