import { loneEventLink, parseOwnLink } from "../ownLink";

describe("parseOwnLink", () => {
  it("reads short and app invite and bot links", () => {
    expect(parseOwnLink("https://zrzur.cc/abc-1")).toEqual({ kind: "invite", code: "abc-1", path: "/invite/abc-1" });
    expect(parseOwnLink("https://app.zrzur.com/invite/abc")?.kind).toBe("invite");
    expect(parseOwnLink("https://zrzur.cc/b/01ARZ3NDEKTSV4RRFFQ69G5FAV?permissions=8")).toEqual({
      kind: "bot",
      id: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      permissions: 8,
      path: "/bot/01ARZ3NDEKTSV4RRFFQ69G5FAV?permissions=8",
    });
    expect(parseOwnLink("https://beta.zrzur.com/i/app.zrzur.com/bot/01ARZ3NDEKTSV4RRFFQ69G5FAV")?.kind).toBe("bot");
  });
  it("leaves other links alone", () => {
    expect(parseOwnLink("https://zrzur.cc.evil.test/abc")).toBeNull();
    expect(parseOwnLink("https://app.zrzur.com/settings")).toBeNull();
    expect(parseOwnLink("https://zrzur.cc/abc/")).toBeNull();
    expect(parseOwnLink("https://user:pw@zrzur.cc/abc")).toBeNull();
    expect(parseOwnLink("not a link")).toBeNull();
  });
});

describe("event links (web ownLink, 26.4.0)", () => {
  const S = "01ARZ3NDEKTSV4RRFFQ69G5FAV";
  const E = "01BX5ZZKBKACTAV9WEVGEMMVRZ";

  it("reads short /e/ share links, app share links and an event's address", () => {
    expect(parseOwnLink("https://zrzur.cc/e/game-night-k7m2p9qx")).toEqual({ kind: "event", share: "game-night-k7m2p9qx", path: "/e/game-night-k7m2p9qx" });
    expect(parseOwnLink("https://app.zrzur.com/e/k7m2p9qx")?.kind).toBe("event");
    expect(parseOwnLink(`https://app.zrzur.com/server/${S}/events/${E}`)).toEqual({ kind: "event", server: S, id: E, path: `/server/${S}/events/${E}` });
  });

  it("keeps an Arabic link name", () => {
    const link = parseOwnLink(`https://zrzur.cc/e/${encodeURIComponent("سهرة")}-k7m2p9qx`);
    expect(link).toMatchObject({ kind: "event", share: "سهرة-k7m2p9qx" });
  });

  it("refuses what is not a share code", () => {
    expect(parseOwnLink("https://zrzur.cc/e/notacode")).toBeNull();
    expect(parseOwnLink("https://evil.example/e/k7m2p9qx")).toBeNull();
    expect(parseOwnLink(`https://app.zrzur.com/server/${S}/events/nope`)).toBeNull();
  });

  it("finds an event link sent alone, and only then", () => {
    expect(loneEventLink(" https://zrzur.cc/e/k7m2p9qx ")).toMatchObject({ kind: "event", share: "k7m2p9qx" });
    expect(loneEventLink("come https://zrzur.cc/e/k7m2p9qx")).toBeUndefined();
    expect(loneEventLink("https://zrzur.cc/abc")).toBeUndefined();
    expect(loneEventLink(undefined)).toBeUndefined();
  });
});
