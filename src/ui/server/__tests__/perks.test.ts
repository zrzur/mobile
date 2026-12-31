import { flatPerks, formatAllowed, limitLocked, lockedByLevel, perkLimit, perkOn, perkSpan, perkTop } from "../perks";

jest.mock("@/client/ClientProvider", () => ({ useClient: () => ({}) }));

describe("server perks (proposal 0007)", () => {
  const free = { level: 0, tournaments_active: 1, tournament_participants: 64, tournament_formats: ["SingleElimination", "RoundRobin"], tournament_match_rooms: false };
  it("reads GET /servers/<id>/perks ({ level, limits }) flat", () => {
    const p = flatPerks({ level: 0, limits: { tournaments_active: 1, tournament_formats: ["SingleElimination"] } });
    expect(p).toEqual({ level: 0, tournaments_active: 1, tournament_formats: ["SingleElimination"] });
    expect(flatPerks({ level: 3, tournaments_active: 10 })).toEqual({ level: 3, tournaments_active: 10 });
    expect(flatPerks(null)).toBeNull();
  });

  it("reads the limits the server sends, never above the contract", () => {
    expect(perkLimit(free, "tournament_participants", 1024)).toBe(64);
    expect(perkLimit({ tournament_participants: 5000 }, "tournament_participants", 1024)).toBe(1024);
    expect(perkLimit(null, "tournament_team_size", 10)).toBe(10);
  });
  it("allows what is not sent (the server still refuses)", () => {
    expect(perkOn(null, "tournament_match_rooms")).toBe(true);
    expect(perkOn(free, "tournament_match_rooms")).toBe(false);
    expect(formatAllowed(free, "GroupsKnockout")).toBe(false);
    expect(formatAllowed(undefined, "GroupsKnockout")).toBe(true);
  });
  it("locks only below level 3, where the cap is lower", () => {
    expect(lockedByLevel(free)).toBe(true);
    expect(lockedByLevel({ level: 3 })).toBe(false);
    expect(lockedByLevel(null)).toBe(false);
    expect(limitLocked(free, "tournament_participants", 1024)).toBe(true);
    expect(limitLocked(free, "tournament_team_size", 10)).toBe(false);
  });
});

describe("server cost perks", () => {
  it("reads 0 = no limit spans and leaves a missing one to the server", () => {
    expect(perkSpan({ tournament_commentary_hours: 3 }, "tournament_commentary_hours")).toBe(3);
    expect(perkSpan({ tournament_commentary_hours: 0 }, "tournament_commentary_hours")).toBeUndefined();
    expect(perkSpan({}, "tournament_history_days")).toBeUndefined();
    expect(perkSpan(null, "tournament_history_days")).toBeUndefined();
  });
  it("takes what Level 3 gives from the route's top, else the fallback", () => {
    const p = flatPerks({ level: 0, limits: { tournament_listeners: 25 }, top: { tournament_listeners: 1000 } });
    expect(perkLimit(p, "tournament_listeners", 1000)).toBe(25);
    expect(perkTop(p, "tournament_listeners", 500)).toBe(1000);
    expect(perkTop({ level: 0 }, "tournament_listeners", 1000)).toBe(1000);
  });
});
