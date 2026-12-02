import { COVER_KINDS, coverSvg } from "../eventCovers";
import { clashNames, clashQuery, dayBarWidth, dayLabel, invitationBody, invitationLink, statsView, typedLinkName } from "../eventOrganiser";

describe("links", () => {
  it("builds an invitation link on the short link base", () => {
    expect(invitationLink("https://zrzur.cc/", "bcdfghjkmnpqrstv")).toBe("https://zrzur.cc/e/join/bcdfghjkmnpqrstv");
  });

  it("leaves no limit and until the event out of a new invitation", () => {
    expect(invitationBody(0, 0)).toEqual({ max_uses: undefined, expires_in: undefined });
    expect(invitationBody(5, 86400)).toEqual({ max_uses: 5, expires_in: 86400 });
  });

  it("shows the typed name, else the link's", () => {
    expect(typedLinkName(undefined, { code: "abc", name: "game-night" })).toBe("game-night");
    expect(typedLinkName("", { code: "abc", name: "game-night" })).toBe("");
    expect(typedLinkName(undefined, null)).toBe("");
  });
});

describe("clashes", () => {
  const start = new Date("2026-12-05T18:00:00.000Z");
  const end = new Date("2026-12-05T20:00:00.000Z");

  it("asks for a channel or an outside place, leaving the edited event out", () => {
    expect(clashQuery(start, end, { type: "Voice", channel: "C1" }, "E1")).toEqual({
      starts_at: "2026-12-05T18:00:00.000Z",
      ends_at: "2026-12-05T20:00:00.000Z",
      channel: "C1",
      location: undefined,
      exclude: "E1",
    });
    expect(clashQuery(start, undefined, { type: "External", location: "Park" })).toMatchObject({ ends_at: undefined, channel: undefined, location: "Park" });
  });

  it("asks nothing without a place", () => {
    expect(clashQuery(start, end, undefined)).toBeUndefined();
  });

  it("names the first three", () => {
    expect(clashNames([{ title: "A" }, { title: "B" }, { title: "C" }, { title: "D" }])).toBe("A, B, C");
  });
});

describe("stats", () => {
  const stats = {
    counts: { going: 15, maybe: 3, not_going: 2, waiting: 4 },
    capacity: 20,
    registrations: Array.from({ length: 16 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, "0")}`, going: i, maybe: 1, not_going: 0 })),
  };

  it("counts every answer, the waiting list too, and how full it is", () => {
    const view = statsView(stats);
    expect(view.answered).toBe(24);
    expect(view.fill).toBe(75);
  });

  it("keeps the last 14 days with their totals", () => {
    const view = statsView(stats);
    expect(view.days).toHaveLength(14);
    expect(view.days[0].day).toBe("2026-11-03");
    expect(view.days[13].total).toBe(16);
    expect(view.most).toBe(16);
  });

  it("has no fill without a seat limit, and a most of at least one", () => {
    const view = statsView({ counts: { going: 0, maybe: 0, not_going: 0 }, registrations: [] });
    expect(view.fill).toBeUndefined();
    expect(view.answered).toBe(0);
    expect(view.most).toBe(1);
  });

  it("never draws a bar thinner than a sliver", () => {
    expect(dayBarWidth(0, 10)).toBe(4);
    expect(dayBarWidth(5, 10)).toBe(50);
  });

  it("labels a day as a date, whatever the clock's zone", () => {
    expect(dayLabel("2026-11-12", "en-GB")).toBe("12 Nov");
    expect(dayLabel("2026-11-01", "en")).toBe("Nov 1");
  });
});

describe("ready covers", () => {
  it("draws every kind as 16:9 artwork with its own figure", () => {
    for (const kind of COVER_KINDS) {
      const svg = coverSvg(kind);
      expect(svg).toContain('viewBox="0 0 640 360"');
      expect(svg).not.toContain("M-46-34h92v84h-92Z");
    }
    expect(coverSvg("cup", true)).toContain("M-46-34h92v84h-92Z");
  });
});
