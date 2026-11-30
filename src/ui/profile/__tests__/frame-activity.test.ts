import { profileNameInk, readableNameColour } from "@/chat/nameInk";

import { readActivityEvent, activityStore, ownPicture, pageLink, relativeTime, resetActivities, safeButtonUrl, shownActivities, tileLetter, type Activity } from "../activity";
import { animationLengthMs, effectPlayMs, frameRoom, framedCardWidth, framePieces } from "../frame";
import { formatDay, steamImage, steamStoreUrl } from "../steam";
import { tileLayout, tilesLeftOut, wearsNameStyle } from "../tiles";


describe("profile frames (web communityFrame, frameRoom)", () => {
  it("takes room only for a creator's frame, scaled with the card", () => {
    expect(frameRoom("crystal", 340)).toEqual({ x: 0, top: 0, bottom: 0 });
    expect(frameRoom("c:abc", 340)).toEqual({ x: 30, top: 70, bottom: 40 });
    expect(frameRoom("c:abc", 170)).toEqual({ x: 15, top: 35, bottom: 20 });
  });

  it("stands a framed card in so frame and 12 px fit the width", () => {
    const card = framedCardWidth(400);
    expect(card + 2 * frameRoom("c:x", card).x + 24).toBeCloseTo(400);
  });

  it("cuts the picture as the nine-slice border-image does", () => {
    const pieces = framePieces(340, 600);
    const by = Object.fromEntries(pieces.map((p) => [p.key, p]));
    expect(by.top.box).toEqual({ left: -30, top: -70, width: 400, height: 110 });
    expect(by.bottom.box).toEqual({ left: -30, top: 590, width: 400, height: 50 });
    expect(by.bottom.image.top).toBe(-460);
    // the sides stretch from 40 to 590: 350 template px become 550
    expect(by.start.box).toEqual({ left: -30, top: 40, width: 40, height: 550 });
    expect(by.end.box.left).toBe(330);
    expect(by.start.image.height).toBeCloseTo((510 * 550) / 350);
    expect(framePieces(0, 100)).toEqual([]);
  });

  it("plays an effect its own length, within the limits", () => {
    expect(effectPlayMs(undefined)).toBe(4000);
    expect(effectPlayMs(8000)).toBe(8000);
    expect(effectPlayMs(100)).toBe(500);
    expect(effectPlayMs(120_000)).toBe(60_000);
  });

  it("reads a GIF's length from its frames", () => {
    const frame = (delay: number) => [0x21, 0xf9, 4, 0, delay, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 1, 0, 0];
    const gif = new Uint8Array([...Array.from("GIF89a").map((c) => c.charCodeAt(0)), 1, 0, 1, 0, 0, 0, 0, ...frame(50), ...frame(25), 0x3b]);
    expect(animationLengthMs(gif)).toBe(750);
    expect(animationLengthMs(new Uint8Array([1, 2, 3]))).toBeUndefined();
  });
});

describe("profile name (web profileNameStyle)", () => {
  it("lightens a colour until it reads on a themed profile", () => {
    const shade = readableNameColour("#000080", ["#101020"]);
    expect(shade).toBeDefined();
    expect(shade).not.toBe("#000080");
    expect(profileNameInk({ name_colour: ["#000080"], name_effect: "halo" }, { themed: ["#101020"], ink: "#FFFFFF", dark: false }).color).toBe(shade);
  });

  it("draws the effect in the profile's ink when there is no colour", () => {
    const look = profileNameInk({ name_effect: "lifted" }, { themed: ["#101020"], ink: "#FFFFFF", dark: true });
    expect(look.color).toBe("#FFFFFF");
    expect(look.effect?.textShadowOffset).toEqual({ width: 0, height: 2 });
  });
});

describe("profile tiles (web ProfileTiles)", () => {
  const tiles = [{ k: 1, wide: true }, { k: 2 }, { k: 3 }, { k: 4 }];
  it("shows one row of three squares before Show more", () => {
    expect(tileLayout(tiles, false).square.map((t) => t.k)).toEqual([1, 2, 3]);
    expect(tileLayout(tiles, false).wide).toEqual([]);
    expect(tilesLeftOut(4)).toBe(true);
    expect(tilesLeftOut(3)).toBe(false);
  });
  it("puts the wide ones first, each a row, once all show", () => {
    const all = tileLayout(tiles, true);
    expect(all.wide.map((t) => t.k)).toEqual([1]);
    expect(all.square.map((t) => t.k)).toEqual([2, 3, 4]);
  });
  it("gives a name style a tile only when there is one", () => {
    expect(wearsNameStyle({ name_font: "default" })).toBe(false);
    expect(wearsNameStyle({ name_effect: "halo" })).toBe(true);
  });
});

describe("Steam (web linkedGames)", () => {
  it("loads pictures only from Steam's image hosts, through the proxy", () => {
    const proxy = (u: string) => `proxy:${u}`;
    expect(steamImage(proxy, "https://media.steampowered.com/a.jpg")).toBe("proxy:https://media.steampowered.com/a.jpg");
    expect(steamImage(proxy, "https://evil.example/a.jpg")).toBeUndefined();
    expect(steamStoreUrl("https://store.steampowered.com/app/1")).toBe("https://store.steampowered.com/app/1");
    expect(steamStoreUrl("http://store.steampowered.com/app/1")).toBeUndefined();
  });
  it("reads a day without shifting it", () => {
    expect(formatDay("2026-01-02", "en")).toContain("2026");
    expect(formatDay("nope", "en")).toBe("nope");
  });
});

describe("activity (web activityText)", () => {
  const a = (source: Activity["source"], name: string): Activity => ({ source, type: "Playing", name });
  it("puts the app's own report first and shows each name once", () => {
    expect(shownActivities([a("Steam", "Game"), a("Rpc", "game"), a("Desktop", "Code")]).map((x) => x.source)).toEqual(["Rpc", "Desktop"]);
  });
  it("says since when, and nothing for a past end", () => {
    const now = Date.parse("2026-11-30T12:00:00Z");
    expect(relativeTime("2026-11-30T11:48:00Z", now, "en")).toBe("12 minutes ago");
    expect(relativeTime("2026-11-30T11:00:00Z", now, "en", true)).toBeUndefined();
  });
  it("loads pictures only from Zrzur's own servers and opens https links only", () => {
    expect(ownPicture("https://cdn.zrzur.com/a.png", ["https://cdn.zrzur.com"])).toBe("https://cdn.zrzur.com/a.png");
    expect(ownPicture("https://evil.example/a.png", ["https://cdn.zrzur.com"])).toBeUndefined();
    expect(safeButtonUrl("http://x.com")).toBeUndefined();
    expect(pageLink({ ...a("Desktop", "Code"), buttons: [{ label: "x", url: "https://www.code.org/x" }] })?.host).toBe("code.org");
    expect(tileLetter("  ¡zed")).toBe("Z");
  });
  it("keeps what the gateway says", () => {
    resetActivities();
    readActivityEvent({ type: "Ready", users: [{ _id: "u1", activities: [a("Rpc", "Game")] }] });
    expect(activityStore.get("u1")?.[0].name).toBe("Game");
    expect(readActivityEvent({ type: "UserUpdate", id: "u1", data: { activities: [] } })).toBe(true);
    expect(activityStore.get("u1")).toBeUndefined();
    expect(readActivityEvent({ type: "UserUpdate", id: "u1", data: { status: {} } })).toBe(false);
  });
});
