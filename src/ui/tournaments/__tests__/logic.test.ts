import { Permission } from "@/sdk/permissions";

import {
  blankDraft,
  bracketOf,
  canSetResult,
  invitesAllowed,
  mySubstituteInvitations,
  substituteSeats,
  countdown,
  createBody,
  draftOf,
  draftProblem,
  editBody,
  groupMembers,
  groupLetter,
  hasManageTournaments,
  LIMITS,
  noShowAt,
  pendingReason,
  placesTaken,
  rolesOf,
  waitlistCount,
  listTab,
  myEntry,
  myInvitations,
  mySide,
  nextMatchOf,
  roundName,
  scoreProblem,
  sectionsOf,
  seedOrder,
  standings,
  streamUrlOk,
  treeLayout,
  treeLines,
  waitlistPosition,
} from "../logic";
import type { Match, Participant, Tournament } from "../types";

const match = (id: string, round: number, position: number, extra: Partial<Match> = {}): Match => ({
  _id: id,
  tournament: "T",
  bracket: "Winners",
  round,
  position,
  best_of: 3,
  status: "Pending",
  reports: {},
  ...extra,
});

const entry = (id: string, extra: Partial<Participant> = {}): Participant => ({
  _id: id,
  tournament: "T",
  server: "S",
  name: id,
  captain: `u-${id}`,
  members: [`u-${id}`],
  invited: [],
  status: "Registered",
  created_at: "2026-12-01T00:00:00Z",
  ...extra,
});

const NOW = new Date("2026-12-07T12:00:00Z");

describe("lists and people", () => {
  it("puts each status in its list", () => {
    expect(["Draft", "Registration", "CheckIn"].map((s) => listTab(s as never))).toEqual(["upcoming", "upcoming", "upcoming"]);
    expect(listTab("Running")).toBe("live");
    expect(listTab("Finished")).toBe("finished");
    expect(listTab("Cancelled")).toBe("finished");
  });

  it("reads Manage tournaments, and Administrator as having it", () => {
    expect(hasManageTournaments(Permission.ManageTournaments)).toBe(true);
    expect(hasManageTournaments(Permission.Administrator)).toBe(true);
    // Manage server makes an organiser too (the backend's rule)
    expect(hasManageTournaments(Permission.ManageServer)).toBe(true);
    expect(hasManageTournaments(Permission.ManageEvents)).toBe(false);
    expect(hasManageTournaments(undefined)).toBe(false);
  });

  it("finds your entry as captain or member, never a withdrawn one", () => {
    const list = [entry("a", { status: "Withdrawn", members: ["me"] }), entry("b", { members: ["x", "me"], captain: "x" })];
    expect(myEntry(list, "me")?._id).toBe("b");
    expect(myEntry(list, "nobody")).toBeUndefined();
  });

  it("lists the teams that invited you", () => {
    const list = [entry("a", { invited: ["me"] }), entry("b", { invited: ["me"], members: ["me"] })];
    expect(myInvitations(list, "me").map((p) => p._id)).toEqual(["a"]);
  });

  it("orders the waiting list by when people joined it", () => {
    const list = [entry("late", { status: "Waitlisted", waitlist_at: "2026-12-03T00:00:00Z" }), entry("early", { status: "Waitlisted", waitlist_at: "2026-12-02T00:00:00Z" })];
    expect(waitlistPosition(list, "early")).toBe(1);
    expect(waitlistPosition(list, "late")).toBe(2);
    expect(waitlistPosition(list, "other")).toBeUndefined();
  });

  it("knows which side a captain plays on", () => {
    const list = [entry("a"), entry("b")];
    const m = match("m", 0, 0, { a: "a", b: "b" });
    expect(mySide(m, list, "u-b")).toBe("b");
    expect(mySide(m, list, "u-c")).toBeUndefined();
  });

  it("points to your live match before the next", () => {
    const ms = [match("1", 0, 0, { a: "x", b: "y", status: "Done" }), match("2", 1, 0, { a: "x", status: "Pending" }), match("3", 1, 1, { a: "x", b: "z", status: "Ready" })];
    expect(nextMatchOf(ms, "x")?._id).toBe("3");
    expect(nextMatchOf(ms, "nobody")).toBeUndefined();
  });

  it("orders seeds by seed, then by sign-up, registered only", () => {
    const list = [entry("c", { created_at: "2026-12-03T00:00:00Z" }), entry("b", { seed: 2 }), entry("a", { seed: 1 }), entry("w", { status: "Waitlisted" })];
    expect(seedOrder(list).map((p) => p._id)).toEqual(["a", "b", "c"]);
  });
});

describe("scores", () => {
  it("accepts only a finished best-of series", () => {
    expect(scoreProblem(2, 1, 3)).toBeUndefined();
    expect(scoreProblem(1, 0, 1)).toBeUndefined();
    expect(scoreProblem(1, 1, 3)).toBe("draw");
    expect(scoreProblem(1, 0, 3)).toBe("short");
    expect(scoreProblem(3, 0, 3)).toBe("too-many");
    expect(scoreProblem(NaN, 0, 3)).toBe("number");
  });

  it("reads the stream link as http(s) only", () => {
    expect(streamUrlOk("https://twitch.tv/x")).toBe(true);
    expect(streamUrlOk("http://twitch.tv/x")).toBe(false);
    expect(streamUrlOk("javascript:alert(1)")).toBe(false);
    expect(streamUrlOk("not a link")).toBe(false);
  });

  it("counts down in digits", () => {
    expect(countdown(65_000)).toBe("01:05");
    expect(countdown(3_725_000)).toBe("1:02:05");
    expect(countdown(2 * 86_400_000 + 1000)).toBe("2d 00:00:01");
    expect(countdown(-5)).toBe("00:00");
  });
});

describe("the editor", () => {
  const good = () => ({ ...blankDraft(NOW), name: "Spring cup", game: "Rocket League" });

  it("starts with a draft that only needs a name and a game", () => {
    expect(draftProblem(blankDraft(NOW), NOW)).toBe("name");
    expect(draftProblem({ ...blankDraft(NOW), name: "x" }, NOW)).toBe("game");
    expect(draftProblem(good(), NOW)).toBeUndefined();
  });

  it("checks every limit of the contract", () => {
    expect(draftProblem({ ...good(), name: "x".repeat(65) }, NOW)).toBe("name");
    expect(draftProblem({ ...good(), teamSize: "11" }, NOW)).toBe("team-size");
    expect(draftProblem({ ...good(), maxParticipants: "1" }, NOW)).toBe("participants");
    expect(draftProblem({ ...good(), maxParticipants: "1025" }, NOW)).toBe("participants");
    expect(draftProblem({ ...good(), closesAt: new Date(good().startsAt.getTime() + 1) }, NOW)).toBe("dates-order");
    expect(draftProblem({ ...good(), checkinMinutes: "4" }, NOW)).toBe("checkin");
    expect(draftProblem({ ...good(), checkin: false, checkinMinutes: "4" }, NOW)).toBeUndefined();
    expect(draftProblem({ ...good(), format: "GroupsKnockout", groupCount: "33" }, NOW)).toBe("groups");
    expect(draftProblem({ ...good(), format: "GroupsKnockout", groupAdvance: "5" }, NOW)).toBe("advance");
    // the backend's rule: at least two players per group (count * 2 <= places)
    expect(draftProblem({ ...good(), format: "GroupsKnockout", groupCount: "8", groupAdvance: "2", maxParticipants: "16" }, NOW)).toBeUndefined();
    expect(draftProblem({ ...good(), format: "GroupsKnockout", groupCount: "9", groupAdvance: "1", maxParticipants: "16" }, NOW)).toBe("groups-too-many");
    expect(draftProblem({ ...good(), rules: "x".repeat(4001) }, NOW)).toBe("rules");
    expect(draftProblem({ ...good(), prize: "x".repeat(201) }, NOW)).toBe("prize");
    expect(draftProblem({ ...good(), accountAge: "3651" }, NOW)).toBe("account-age");
    expect(draftProblem({ ...good(), noShow: "61" }, NOW)).toBe("no-show");
  });

  it("refuses a new start in the past, keeps an old one while editing", () => {
    const past = { ...good(), opensAt: new Date("2026-11-01"), closesAt: new Date("2026-11-02"), startsAt: new Date("2026-11-03") };
    expect(draftProblem(past, NOW)).toBe("starts-past");
    expect(draftProblem(past, NOW, false)).toBeUndefined();
  });

  it("sends the contract's field names", () => {
    const body = createBody({ ...good(), format: "GroupsKnockout", checkin: false, finalBestOf: 0, announceChannel: "C1", prize: "  Badge " });
    expect(body).toMatchObject({
      name: "Spring cup",
      game_name: "Rocket League",
      format: "GroupsKnockout",
      team_size: 1,
      max_participants: 16,
      checkin_minutes: 0,
      best_of: { default: 1 },
      groups: { count: 4, advance: 2 },
      region: "All",
      prize: "Badge",
      eligibility: { members_only: true, min_account_age_days: 0, approval_required: false },
      public: false,
      announce_channel: "C1",
      no_show_minutes: 10,
    });
    expect(body).not.toHaveProperty("participant_role");
    // commentary off is "not sent": the API wants 1 or 2 commentators whenever it is
    expect(body).not.toHaveProperty("commentary");
  });

  it("patches only what changed, and removes a cleared channel", () => {
    const t = { ...createBody(good()), game: { name: "Rocket League" }, _id: "T", server: "S", creator: "u", referees: [], status: "Registration", created_at: "", announce_channel: "C1", groups: null } as unknown as Tournament;
    const before = draftOf(t);
    expect(editBody(before, { ...before, name: "New name", announceChannel: "" })).toEqual({ name: "New name", remove: ["AnnounceChannel"] });
    const commented = { ...before, commentary: true, commentators: ["u1"] };
    expect(editBody(commented, { ...commented, commentary: false })).toEqual({ remove: ["Commentary"] });
    expect(editBody(before, commented)).toEqual({ commentary: { enabled: true, commentators: ["u1"] } });
  });
});

describe("brackets", () => {
  it("reads every spelling of a group", () => {
    expect(bracketOf({ Group: { index: 2 } })).toEqual({ kind: "Group", index: 2 });
    expect(bracketOf({ Group: 3 })).toEqual({ kind: "Group", index: 3 });
    expect(bracketOf("Group1")).toEqual({ kind: "Group", index: 1 });
    expect(bracketOf("Losers")).toEqual({ kind: "Losers" });
    expect(bracketOf("GrandFinal")).toEqual({ kind: "GrandFinal" });
  });

  it("splits a tournament's matches into its parts and rounds", () => {
    const s = sectionsOf([
      match("w2", 1, 0),
      match("w1", 0, 1),
      match("w0", 0, 0),
      match("l0", 0, 0, { bracket: "Losers" }),
      match("gf", 0, 0, { bracket: "GrandFinal" }),
      match("g1", 0, 0, { bracket: { Group: { index: 1 } } }),
      match("g0", 0, 0, { bracket: { Group: { index: 0 } } }),
    ]);
    expect(s.winners.map((r) => r.matches.map((m) => m._id))).toEqual([["w0", "w1"], ["w2"]]);
    expect(s.losers).toHaveLength(1);
    expect(s.grandFinal.map((m) => m._id)).toEqual(["gf"]);
    expect(s.groups.map((g) => g.index)).toEqual([0, 1]);
  });

  it("names the last rounds", () => {
    expect([0, 1, 2, 3].map((i) => roundName(i, 4))).toEqual([{ kind: "round", n: 1 }, { kind: "quarter" }, { kind: "semi" }, { kind: "final" }]);
    expect(roundName(1, 3, true)).toEqual({ kind: "round", n: 2 });
  });

  it("centres each match between the two it follows", () => {
    const rounds = sectionsOf([match("a", 0, 0), match("b", 0, 1), match("c", 0, 2), match("d", 0, 3), match("e", 1, 0), match("f", 1, 1), match("g", 2, 0)]).winners;
    const { columns, height } = treeLayout(rounds, 60, 12);
    expect(columns[0].items.map((i) => i.top)).toEqual([0, 72, 144, 216]);
    expect(columns[1].items.map((i) => i.top)).toEqual([36, 180]);
    expect(columns[2].items.map((i) => i.top)).toEqual([108]);
    expect(height).toBe(276);
    // one line from each match of a round to the next
    expect(treeLines(columns, 60, 200, 24)).toHaveLength(6);
  });

  it("keeps a round that does not halve level with the one before (losers' bracket)", () => {
    const rounds = sectionsOf([match("a", 0, 0, { bracket: "Losers" }), match("b", 0, 1, { bracket: "Losers" }), match("c", 1, 0, { bracket: "Losers" }), match("d", 1, 1, { bracket: "Losers" })]).losers;
    const { columns } = treeLayout(rounds, 60, 12);
    expect(columns[1].items.map((i) => i.top)).toEqual(columns[0].items.map((i) => i.top));
  });

  it("ranks a league by wins, then score difference, then the match between them", () => {
    const done = (id: string, a: string, b: string, sa: number, sb: number): Match => match(id, 0, 0, { a, b, status: "Done", result: { score_a: sa, score_b: sb, winner: sa > sb ? a : b, decided: "Agreed" } });
    const table = standings(["x", "y", "z", "w"], [done("1", "x", "y", 2, 0), done("2", "y", "z", 2, 1), done("3", "z", "x", 2, 1), done("4", "w", "x", 0, 2)]);
    // x: 2 wins (+3), y: 1 (−1), z: 1 (0), w: 0
    expect(table.map((r) => r.participant)).toEqual(["x", "z", "y", "w"]);
    expect(table[0]).toMatchObject({ played: 3, wins: 2, losses: 1, diff: 3 });
    // tied on wins and difference: the winner of their match goes first
    // p and q: one win each, difference 0; p beat q
    const tie = standings(["q", "p", "y", "z"], [done("5", "p", "q", 2, 1), done("6", "q", "y", 2, 1), done("7", "p", "z", 1, 2)]);
    expect(tie.map((r) => r.participant)).toEqual(["z", "p", "q", "y"]);
  });

  it("lists a group's players in the order they first play", () => {
    expect(groupMembers([match("2", 1, 0, { a: "c", b: "a" }), match("1", 0, 0, { a: "a", b: "b" })])).toEqual(["a", "b", "c"]);
  });
});

describe("the editor within a server's perks", () => {
  const good = () => ({ ...blankDraft(NOW), name: "Spring cup", game: "Chess" });
  it("holds players, team size and format to the server's caps", () => {
    const caps = { participants: 64, teamSize: 5, formats: ["SingleElimination", "RoundRobin"] as never };
    expect(draftProblem({ ...good(), maxParticipants: "65" }, NOW, true, caps)).toBe("participants");
    expect(draftProblem({ ...good(), teamSize: "6" }, NOW, true, caps)).toBe("team-size");
    expect(draftProblem({ ...good(), format: "DoubleElimination" }, NOW, true, caps)).toBe("format");
    expect(draftProblem({ ...good(), maxParticipants: "64", teamSize: "5" }, NOW, true, caps)).toBeUndefined();
  });
});

describe("review fixes (logic)", () => {
  const p = (id: string, status: string, extra: Record<string, unknown> = {}) => ({ _id: id, tournament: "T", server: "S", name: id, captain: id, members: [id], invited: [], status, created_at: "2026-12-01T00:00:00Z", ...extra }) as never;
  it("roles come from the permission or the server's flags, not from creating it", () => {
    const t = { _id: "T", server: "S", creator: "me", referees: ["ref"] } as unknown as Tournament;
    expect(rolesOf(t, "me", false)).toEqual({ organiser: false, referee: false });
    expect(rolesOf(t, "ref", false)).toEqual({ organiser: false, referee: true });
    expect(rolesOf({ ...t, viewer: { organiser: true, referee: true } }, "me", false)).toEqual({ organiser: true, referee: true });
    expect(rolesOf({ ...t, viewer: { organiser: false, referee: true } }, "x", false)).toEqual({ organiser: false, referee: true });
    expect(rolesOf(t, "x", true)).toEqual({ organiser: true, referee: true });
  });
  it("an entry disqualified before the start frees its place", () => {
    const list = [p("a", "Registered"), p("b", "CheckedIn"), p("c", "Disqualified"), p("d", "Disqualified", { seed: 4 }), p("e", "Eliminated"), p("w", "Waitlisted")];
    expect(placesTaken(list)).toBe(3);
    expect(placesTaken(list, true)).toBe(4);
    expect(waitlistCount(list)).toBe(1);
  });
  it("tells an incomplete team from one waiting for approval", () => {
    expect(pendingReason(p("a", "Pending", { members: ["a"] }), 3)).toBe("incomplete");
    expect(pendingReason(p("a", "Pending", { members: ["a", "b", "c"] }), 3)).toBe("approval");
    expect(pendingReason(p("a", "Pending"), 1)).toBe("approval");
    expect(pendingReason(p("a", "Registered"), 3)).toBeUndefined();
  });
  it("names groups past Z as AA, AB …", () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(groupLetter)).toEqual(["A", "B", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]);
  });
  it("a team name is up to 32 characters", () => {
    expect(LIMITS.teamName).toBe(32);
  });
  it("works out the no-show time as the backend does", () => {
    const t = { starts_at: "2026-12-10T18:00:00Z", round_days: null, no_show_minutes: 10 };
    const m = { ready_at: "2026-12-10T18:05:00Z", scheduled_at: null, bracket: "Winners", round: 1 } as never;
    expect(noShowAt(t, m)).toBe(Date.parse("2026-12-10T18:15:00Z"));
    // an agreed time later than ready: the wait starts then
    expect(noShowAt(t, { ...(m as object), scheduled_at: "2026-12-11T20:00:00Z" } as never)).toBe(Date.parse("2026-12-11T20:10:00Z"));
    // league with round days and no agreed time: the end of the round
    const league = { ...t, round_days: 2 };
    expect(noShowAt(league, { ready_at: "2026-12-10T18:00:00Z", scheduled_at: null, bracket: "League", round: 1 } as never)).toBe(Date.parse("2026-12-12T18:10:00Z"));
    expect(noShowAt(t, { ...(m as object), ready_at: null } as never)).toBeUndefined();
  });
});

describe("the review pass (logic)", () => {
  const m = (id: string, extra: Partial<Match> = {}): Match => ({ _id: id, tournament: "T1", bracket: "Winners", round: 0, position: 0, best_of: 1, a: "A", b: "B", status: "Done", reports: {}, ...extra });
  it("lets a decided match be set again only while what it fed is undecided", () => {
    const done = m("M1", { next_win: { match: "M2", slot: "a" }, next_lose: { match: "M3", slot: "a" } });
    expect(canSetResult(m("M0", { status: "Disputed" }), [])).toBe(true);
    expect(canSetResult(done, [m("M2", { status: "Pending" }), m("M3", { status: "Ready" })])).toBe(true);
    expect(canSetResult(done, [m("M2", { status: "Pending" }), m("M3")])).toBe(false);
  });
  it("counts invitations as the server does", () => {
    expect(invitesAllowed(5, 1)).toBe(6);
    expect(invitesAllowed(2, 2)).toBe(2);
    expect(invitesAllowed(20, 1)).toBe(10);
    const p = { _id: "P", tournament: "T1", server: "S1", name: "F", captain: "c", members: ["c"], invited: [], substitutes: ["s1"], invited_substitutes: ["me"], status: "Registered", created_at: "" } as Participant;
    expect(substituteSeats(p)).toBe(2);
    expect(mySubstituteInvitations([p, { ...p, _id: "Q", status: "Withdrawn" }], "me").map((x) => x._id)).toEqual(["P"]);
    expect(mySubstituteInvitations([p], undefined)).toEqual([]);
  });
});
