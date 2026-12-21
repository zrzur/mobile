import { ownLinkTarget, specialSystemPath } from "../links";

const BOT = "01HZZZZZZZZZZZZZZZZZZZZZZZ";

describe("own links open in the app (web ownLink.ts, 11-28)", () => {
  it.each([
    ["https://zrzur.cc/abc", "/invite-preview/abc"],
    ["https://zrzur.cc/b/" + BOT, `/bot/${BOT}`],
    ["https://app.zrzur.com/bot/" + BOT + "?permissions=8", `/bot/${BOT}?permissions=8`],
    ["https://beta.zrzur.com/invite/abc", "/invite-preview/abc"],
    ["https://zrzur.com/server/" + BOT, `/server/${BOT}`],
    ["https://app.zrzur.com/settings/sessions", "/user-settings/sessions"],
    ["https://app.zrzur.com/settings/my-data/", "/user-settings/my-data"],
    ["https://app.zrzur.com/settings/Sessions", "/settings"],
    ["https://app.zrzur.com/settings/keybinds", "/settings"],
    ["https://app.zrzur.com/settings", "/settings"],
    ["https://app.zrzur.com/discover/bots/" + BOT, `/discover/bots/${BOT}`],
    ["https://app.zrzur.com/b/" + BOT + "?start=ref_1", `/bot/${BOT}?start=ref_1`],
    ["https://zrzur.cc/b/" + BOT + "?start", `/bot/${BOT}?start=`],
    ["https://app.zrzur.com/b/" + BOT + "?start=bad%20one", `/bot/${BOT}?start=`],
    ["https://app.zrzur.com/oauth2/authorize?client_id=" + BOT + "&scope=identify+bot.install", `/oauth2/authorize?client_id=${BOT}&scope=identify+bot.install`],
    ["https://beta.zrzur.com/oauth2/authorized", "/user-settings/connected-apps"],
  ])("%s opens %s", (href, path) => {
    expect(ownLinkTarget(href)).toEqual({ kind: "app", href: path });
  });

  it("other zrzur.com addresses open without the warning", () => {
    expect(ownLinkTarget("https://docs.zrzur.com/guide")).toEqual({ kind: "site" });
    expect(ownLinkTarget("https://zrzur.com/legal/terms")).toEqual({ kind: "site" });
    expect(ownLinkTarget("https://cdn.zrzur.com/a.png")).toEqual({ kind: "site" });
  });

  it("anything else keeps the warning", () => {
    expect(ownLinkTarget("https://zrzur.cc/a/b/c")).toBeUndefined();
    expect(ownLinkTarget("http://app.zrzur.com/settings/sessions")).toBeUndefined();
    expect(ownLinkTarget("https://user:pw@app.zrzur.com/")).toBeUndefined();
    expect(ownLinkTarget("https://zrzur.com.evil.example/")).toBeUndefined();
    expect(ownLinkTarget("https://evilzrzur.com/")).toBeUndefined();
    expect(ownLinkTarget("not a link")).toBeUndefined();
  });

  it("the system's links reach the same pages", () => {
    expect(specialSystemPath("/settings/sessions")).toBe("/user-settings/sessions");
    expect(specialSystemPath("zrzur://settings/support")).toBe("/user-settings/support");
    expect(specialSystemPath("https://app.zrzur.com/settings/subscriptions")).toBe("/user-settings/subscriptions");
    expect(specialSystemPath(`https://zrzur.cc/b/${BOT}?start=ref`)).toBe(`/bot/${BOT}?start=ref`);
    expect(specialSystemPath(`/discover/bots/${BOT}`)).toBe(`/discover/bots/${BOT}`);
    expect(specialSystemPath("https://app.zrzur.com/oauth2/authorize?client_id=a&state=x%2Fy")).toBe("/oauth2/authorize?client_id=a&state=x%2Fy");
    expect(specialSystemPath("https://zrzur.cc/oauth2/authorize?client_id=a")).toBeUndefined();
    // everything else is left to the shared reader
    expect(specialSystemPath(`/bot/${BOT}`)).toBeUndefined();
    expect(specialSystemPath("/invite/abc")).toBeUndefined();
    expect(specialSystemPath("https://zrzur.cc/settings/sessions")).toBeUndefined();
  });
});

describe("QR sign-in links", () => {
  const code = "AbCdEfGhIjKlMnOpQr_-1234";
  it("never reach the approval screen: every form opens the scanner without its code", () => {
    for (const link of [
      `zrzur://qr-sign-in?code=${code}`,
      `zrzur:///qr-sign-in?code=${code}`,
      `zrzur://qr-sign-in/${code}`,
      `zrzur://qr-sign-in/approve`,
      `zrzur://qr-sign-in/approve?code=${code}`,
      "zrzur://qr-sign-in",
      `/qr-sign-in/${code}`,
      `https://app.zrzur.com/qr-sign-in?code=${code}`,
      `https://zrzur.com/qr-sign-in/${code}`,
      `https://zrzur.cc/qr-sign-in?code=${code}`,
    ]) {
      expect(specialSystemPath(link)).toBe("/qr-sign-in");
    }
  });

  it("open only the scanner from chat too", () => {
    expect(ownLinkTarget(`https://app.zrzur.com/qr-sign-in?code=${code}`)).toEqual({ kind: "app", href: "/qr-sign-in" });
  });
});
