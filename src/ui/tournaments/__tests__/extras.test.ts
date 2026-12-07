import { i18n } from "@lingui/core";

import { addSubstitute, cloneTournament, fetchMvp, register, removeSubstitute, scheduleMatch, swapPlayer, vetoStep, voteMvp, withdrawInvite } from "../api";
import { blankDraft, createBody, draftOf, draftProblem, editBody, newQuestionId, roundWindow, schedulable, vetoMaps, vetoMapsOf, vetoRemaining, vetoTurn } from "../logic";
import { getMatches, getParticipants, getTournament, keepMatch, keepParticipant, resetTournamentStore } from "../store";
import type { Tournament } from "../types";

jest.mock("@/client/ClientProvider", () => ({ useClient: () => ({}) }));

/*
 * "What Discord communities ask for" (proposal 0006): registration
 * questions and the rules, the map veto, league match times, Run again,
 * the MVP vote and substitutes.
 */

const NOW = new Date("2026-12-01T12:00:00Z");
const good = () => ({ ...blankDraft(NOW), name: "Cup", game: "Valorant" });

const client = { api: { baseURL: "https://api.test", config: { headers: { "X-Session-Token": "tok" } } } } as never;
type Call = { url: string; method: string; body?: unknown };
let calls: Call[] = [];
let answers: { status?: number; body?: unknown }[] = [];

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(() => {
  calls = [];
  answers = [];
  resetTournamentStore();
  global.fetch = jest.fn(async (url: string, init: { method: string; body?: string }) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
    const next = answers.shift() ?? {};
    const status = next.status ?? 200;
    return { ok: status < 400, status, text: async () => (next.body === undefined ? "" : JSON.stringify(next.body)) };
  }) as never;
});

describe("registration questions and the rules (editor)", () => {
  it("checks the questions and that rules exist to accept", () => {
    expect(draftProblem({ ...good(), questions: [{ id: "q1", label: " ", required: true }] }, NOW)).toBe("questions");
    expect(draftProblem({ ...good(), questions: [{ id: "q1", label: "x".repeat(49), required: true }] }, NOW)).toBe("questions");
    const six = Array.from({ length: 6 }, (_, i) => ({ id: `q${i}`, label: "Rank", required: false }));
    expect(draftProblem({ ...good(), questions: six }, NOW)).toBe("questions");
    expect(draftProblem({ ...good(), rulesAcceptance: true }, NOW)).toBe("rules-acceptance");
    expect(draftProblem({ ...good(), rulesAcceptance: true, rules: "Be kind" }, NOW)).toBeUndefined();
  });

  it("sends them when set, and turns them off on PATCH by sending them empty", () => {
    const d = { ...good(), rules: "Be kind", rulesAcceptance: true, questions: [{ id: "q1", label: " In-game name ", required: true }] };
    const body = createBody(d);
    expect(body.questions).toEqual([{ id: "q1", label: "In-game name", required: true }]);
    expect(body.rules_acceptance).toBe(true);
    expect(createBody(good())).not.toHaveProperty("questions");
    expect(createBody(good())).not.toHaveProperty("rules_acceptance");
    expect(editBody(d, { ...d, questions: [], rulesAcceptance: false })).toEqual({ questions: [], rules_acceptance: false });
  });

  it("gives each new question a free id", () => {
    expect(newQuestionId([])).toBe("q1");
    expect(newQuestionId([{ id: "q1", label: "", required: false }, { id: "q3", label: "", required: false }])).toBe("q2");
  });
});

describe("map veto and days per round (editor)", () => {
  it("reads one map per line", () => {
    expect(vetoMapsOf(" Ascent \n\nBind\r\nHaven ")).toEqual(["Ascent", "Bind", "Haven"]);
  });

  it("needs enough different maps for the bans and the longest series", () => {
    const veto = { ...good(), veto: true, vetoBans: "2", bestOf: 1 as const, finalBestOf: 3 as const };
    expect(draftProblem({ ...veto, vetoMaps: "Ascent\nBind\nHaven\nLotus" }, NOW)).toBe("veto");
    expect(draftProblem({ ...veto, vetoMaps: "Ascent\nBind\nHaven\nLotus\nSplit" }, NOW)).toBeUndefined();
    expect(draftProblem({ ...veto, vetoMaps: "Ascent\nascent\nHaven\nLotus\nSplit" }, NOW)).toBe("veto");
    expect(draftProblem({ ...veto, vetoBans: "7", vetoMaps: "a\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk" }, NOW)).toBe("veto");
  });

  it("asks days per round only of league and group play", () => {
    expect(draftProblem({ ...good(), roundDays: "20" }, NOW)).toBeUndefined();
    expect(createBody({ ...good(), roundDays: "3" })).not.toHaveProperty("round_days");
    expect(draftProblem({ ...good(), format: "RoundRobin", roundDays: "15" }, NOW)).toBe("round-days");
    expect(createBody({ ...good(), format: "RoundRobin", roundDays: "3" }).round_days).toBe(3);
  });

  it("sends the veto, removes it and the days when turned off, and reads them back", () => {
    const d = { ...good(), format: "RoundRobin" as const, veto: true, vetoMaps: "Ascent\nBind\nHaven", vetoBans: "1", roundDays: "2", repeatWeekly: true };
    expect(createBody(d)).toMatchObject({ veto: { maps: ["Ascent", "Bind", "Haven"], bans: 1 }, round_days: 2, repeat_weekly: true });
    expect(editBody(d, { ...d, veto: false, roundDays: "", repeatWeekly: false })).toEqual({ remove: ["Veto", "RoundDays"], repeat_weekly: false });
    const t = { ...createBody(d), game: { name: "Valorant" }, best_of: { default: 1 }, eligibility: { members_only: true, min_account_age_days: 0, approval_required: false } } as unknown as Tournament;
    expect(draftOf(t)).toMatchObject({ veto: true, vetoMaps: "Ascent\nBind\nHaven", vetoBans: "1", roundDays: "2", repeatWeekly: true });
  });
});

describe("the veto's turns (like the server's veto.rs)", () => {
  const veto = { maps: ["Ascent", "Bind", "Haven", "Lotus", "Split"], bans: 2 };
  const m = (steps: { slot?: "a" | "b"; action: "Ban" | "Pick" | "Decider"; map: string }[], best_of: 1 | 3 = 3) => ({ best_of, veto: steps });

  it("bans first, side a first, then picks in turn", () => {
    expect(vetoTurn(veto, m([]))).toEqual({ slot: "a", action: "Ban" });
    expect(vetoTurn(veto, m([{ slot: "a", action: "Ban", map: "Bind" }]))).toEqual({ slot: "b", action: "Ban" });
    const twoBans = [
      { slot: "a" as const, action: "Ban" as const, map: "Bind" },
      { slot: "b" as const, action: "Ban" as const, map: "Split" },
    ];
    expect(vetoTurn(veto, m(twoBans))).toEqual({ slot: "a", action: "Pick" });
    expect(vetoRemaining(veto, m(twoBans))).toEqual(["Ascent", "Haven", "Lotus"]);
  });

  it("ends when every game has a map, the decider included", () => {
    const done = [
      { slot: "a" as const, action: "Ban" as const, map: "Bind" },
      { slot: "b" as const, action: "Ban" as const, map: "Split" },
      { slot: "a" as const, action: "Pick" as const, map: "Ascent" },
      { slot: "b" as const, action: "Pick" as const, map: "Haven" },
      { action: "Decider" as const, map: "Lotus" },
    ];
    expect(vetoTurn(veto, m(done))).toBeUndefined();
    expect(vetoMaps(m(done))).toEqual(["Ascent", "Haven", "Lotus"]);
  });
});

describe("league match times", () => {
  it("knows which matches get a time and the days of their round", () => {
    expect(schedulable({ bracket: "League" })).toBe(true);
    expect(schedulable({ bracket: { Group: { index: 1 } } })).toBe(true);
    expect(schedulable({ bracket: "Winners" })).toBe(false);
    expect(roundWindow({ round_days: 3, starts_at: "2026-12-10T18:00:00Z" }, { round: 2 })).toEqual({ from: new Date("2026-12-13T18:00:00Z"), until: new Date("2026-12-16T18:00:00Z") });
    expect(roundWindow({ round_days: null, starts_at: "2026-12-10T18:00:00Z" }, { round: 2 })).toBeUndefined();
  });
});

describe("whole objects from events", () => {
  it("clears a left-out proposal and substitutes, and keeps answers events never carry", () => {
    const P = { _id: "P1", tournament: "T1", server: "S1", name: "Falcons", captain: "me", members: ["me"], invited: [], status: "Registered" as const, created_at: "" };
    keepParticipant({ ...P, substitutes: ["u3"], answers: [{ question: "ign", value: "F#1" }] });
    keepParticipant(P);
    expect(getParticipants("T1")[0].substitutes).toEqual([]);
    expect(getParticipants("T1")[0].answers).toEqual([{ question: "ign", value: "F#1" }]);
    const M = { _id: "M1", tournament: "T1", bracket: "League", round: 1, position: 0, best_of: 1 as const, status: "Ready" as const, reports: {} };
    keepMatch({ ...M, proposal: { at: "2026-12-10T18:00:00Z", slot: "a" } });
    keepMatch({ ...M, scheduled_at: "2026-12-10T18:00:00Z" });
    expect(getMatches("T1")[0]).toMatchObject({ proposal: null, scheduled_at: "2026-12-10T18:00:00Z" });
  });
});

describe("extras routes", () => {
  const P = { _id: "P1", tournament: "T1", server: "S1", name: "Falcons", captain: "me", members: ["me", "u2"], invited: [], status: "Registered", created_at: "" };
  const M = { _id: "M1", tournament: "T1", bracket: "League", round: 1, position: 0, best_of: 1, status: "Ready", reports: {} };

  it("registers with the answers (empty ones left out) and the rules accepted", async () => {
    answers.push({ body: P });
    await register(client, "S1", "T1", " Falcons ", { answers: [{ question: "ign", value: " Falcon#1 " }, { question: "rank", value: " " }], acceptRules: true });
    expect(calls[0]).toMatchObject({ method: "POST", url: "https://api.test/servers/S1/tournaments/T1/register", body: { team_name: "Falcons", answers: [{ question: "ign", value: "Falcon#1" }], accept_rules: true } });
  });

  it("names, removes and swaps substitutes", async () => {
    answers.push({ body: { ...P, substitutes: ["u3"] } }, { body: { ...P, members: ["me", "u3"], substitutes: ["u2"] } }, { body: P });
    await addSubstitute(client, "S1", "T1", "P1", "u3");
    expect(getParticipants("T1")[0].substitutes).toEqual(["u3"]);
    await swapPlayer(client, "S1", "T1", "P1", "u2", "u3");
    expect(getParticipants("T1")[0].members).toEqual(["me", "u3"]);
    await removeSubstitute(client, "S1", "T1", "P1", "u2");
    expect(calls.map((c) => `${c.method} ${c.url.replace("https://api.test/servers/S1/tournaments/T1", "")}`)).toEqual(["POST /teams/P1/substitutes", "POST /teams/P1/swap", "DELETE /teams/P1/substitutes/u2"]);
    expect(calls[0].body).toEqual({ user: "u3" });
    expect(calls[1].body).toEqual({ out: "u2", in: "u3" });
  });

  it("takes a veto step and proposes a match time, keeping the match", async () => {
    answers.push({ body: { ...M, veto: [{ slot: "a", action: "Ban", map: "Bind" }] } }, { body: { ...M, proposal: { at: "2026-12-10T18:00:00.000Z", slot: "a" } } });
    await vetoStep(client, "S1", "T1", "M1", "Bind");
    expect(calls[0]).toMatchObject({ method: "POST", url: "https://api.test/servers/S1/tournaments/T1/matches/M1/veto", body: { map: "Bind" } });
    await scheduleMatch(client, "S1", "T1", "M1", new Date("2026-12-10T18:00:00Z"));
    expect(calls[1].body).toEqual({ at: "2026-12-10T18:00:00.000Z" });
    expect(getMatches("T1")[0].proposal?.slot).toBe("a");
  });

  it("runs a tournament again and reads the MVP vote", async () => {
    answers.push({ body: { tournament: { _id: "T2", server: "S1", name: "Cup", status: "Draft" }, registered: 0, waitlisted: 0, organiser: true, referee: true } });
    expect((await cloneTournament(client, "S1", "T1"))._id).toBe("T2");
    expect(calls[0]).toMatchObject({ method: "POST", url: "https://api.test/servers/S1/tournaments/T1/clone", body: {} });
    expect(getTournament("T2")?.status).toBe("Draft");
    answers.push({ body: { counts: [{ user: "u2", votes: 3 }], closes_at: "2026-12-12T00:00:00Z" } }, { body: { counts: [{ user: "u2", votes: 4 }], mine: "u2", closes_at: "2026-12-12T00:00:00Z" } });
    expect(await fetchMvp(client, "S1", "T1")).toEqual({ counts: [{ user: "u2", votes: 3 }], mine: null, closes_at: "2026-12-12T00:00:00Z", mvp: null });
    expect((await voteMvp(client, "S1", "T1", "u2")).mine).toBe("u2");
    expect(calls[2].body).toEqual({ user: "u2" });
  });
});

describe("the review pass: invitations", () => {
  it("withdraws or declines an invitation (204) and takes the person off the team's lists", async () => {
    keepParticipant({ _id: "P1", tournament: "T1", server: "S1", name: "Falcons", captain: "me", members: ["me"], invited: ["u2"], invited_substitutes: ["u3"], substitutes: [], status: "Pending", created_at: "2026-12-01T00:00:00Z" });
    answers.push({ status: 204 }, { status: 204 });
    await withdrawInvite(client, "S1", "T1", "P1", "u2");
    await removeSubstitute(client, "S1", "T1", "P1", "u3");
    expect(calls.map((c) => `${c.method} ${c.url.replace("https://api.test/servers/S1/tournaments/T1", "")}`)).toEqual(["DELETE /teams/P1/invites/u2", "DELETE /teams/P1/substitutes/u3"]);
    expect(getParticipants("T1")[0]).toMatchObject({ invited: [], invited_substitutes: [] });
  });
});
