import { flatPerks, formatAllowed, limitLocked, lockedByLevel, perkLimit, perkOn } from "../perks";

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
