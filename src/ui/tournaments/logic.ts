/**
 * Pure helpers of Zrzur Tournaments (proposal 0006): which list a
 * tournament is in, who you are in it, the editor's checks, the bracket's
 * columns and the league table. No React, no client: unit tested.
 */
import { Permission } from "@/sdk/permissions";

import type { BestOf, Match, MatchBracket, Participant, Tournament, TournamentChanges, TournamentField, TournamentFormat, TournamentQuestion, TournamentRegion, TournamentStatus, TournamentVeto } from "./types";

// ----- the contract's limits -------------------------------------------------

export const LIMITS = {
  name: 64,
  game: 48,
  teamSize: [1, 10],
  participants: [2, 1024],
  checkin: [5, 180],
  groups: [2, 32],
  advance: [1, 4],
  rules: 4000,
  prize: 200,
  accountAge: [0, 3650],
  noShow: [5, 60],
  dqReason: 500,
  teamName: 32,
  commentators: 2,
  questions: 5,
  questionLabel: 48,
  answer: 100,
  vetoMaps: [2, 15],
  vetoMap: 32,
  vetoBans: [0, 6],
  roundDays: [1, 14],
  substitutes: 2,
} as const;

export const FORMATS: TournamentFormat[] = ["SingleElimination", "DoubleElimination", "RoundRobin", "GroupsKnockout"];
export const REGIONS: TournamentRegion[] = ["All", "Gulf", "Levant", "Egypt", "Maghreb"];
export const BEST_OF: BestOf[] = [1, 3, 5, 7];

// ----- lists -------------------------------------------------------------------

export type ListTab = "upcoming" | "live" | "finished";

/** The list a tournament shows in: before it starts, while it runs, after */
export function listTab(status: TournamentStatus): ListTab {
  if (status === "Running") return "live";
  if (status === "Finished" || status === "Cancelled") return "finished";
  return "upcoming";
}

/** Order inside a list: upcoming and live soonest first, finished latest first */
export function compareTournaments(a: Tournament, b: Tournament): number {
  const diff = Date.parse(a.starts_at) - Date.parse(b.starts_at);
  return listTab(a.status) === "finished" ? -diff : diff;
}

/** Registration is open right now (the status, and the window when it is known) */
export function registrationOpen(t: Tournament, now: number): boolean {
  if (t.status !== "Registration") return false;
  const closes = Date.parse(t.registration_closes_at);
  return Number.isNaN(closes) || now < closes;
}

/** Whether the server's members still see a tournament (drafts only for organisers) */
export function visibleTo(t: Tournament, organiser: boolean): boolean {
  return t.status !== "Draft" || organiser;
}

// ----- who you are -----------------------------------------------------------

/** Whether a server permission value makes an organiser: Manage tournaments, Manage server or Administrator (as the backend) */
export function hasManageTournaments(permission: bigint | number | undefined | null): boolean {
  if (permission === undefined || permission === null) return false;
  const bits = BigInt(permission);
  const has = (bit: bigint) => (bits & bit) === bit;
  return has(Permission.ManageTournaments) || has(Permission.ManageServer) || has(Permission.Administrator);
}

export type Roles = { organiser: boolean; referee: boolean };

/**
 * Organiser and referee: the server's own word (TournamentView's flags, kept
 * on the tournament) or the permission; a referee by the list too. Creating
 * a tournament gives no lasting right of its own (the backend's rule).
 */
export function rolesOf(t: Tournament, me: string | undefined, canManage: boolean): Roles {
  const organiser = canManage || !!t.viewer?.organiser;
  return { organiser, referee: organiser || !!t.viewer?.referee || (!!me && (t.referees ?? []).includes(me)) };
}

const GONE: Participant["status"][] = ["Withdrawn"];

/** Your entry (as a player, a team member or a captain), not a withdrawn one */
export function myEntry(participants: Participant[], me: string | undefined): Participant | undefined {
  if (!me) return undefined;
  return participants.find((p) => !GONE.includes(p.status) && (p.captain === me || p.members.includes(me)));
}

/** Teams that invited you and that you have not joined */
export function myInvitations(participants: Participant[], me: string | undefined): Participant[] {
  if (!me) return [];
  return participants.filter((p) => !GONE.includes(p.status) && p.invited.includes(me) && !p.members.includes(me));
}

/** Teams that asked you to be their substitute (while the tournament is not over) */
export function mySubstituteInvitations(participants: Participant[], me: string | undefined): Participant[] {
  if (!me) return [];
  return participants.filter((p) => !GONE.includes(p.status) && p.status !== "Disqualified" && !!p.invited_substitutes?.includes(me));
}

/**
 * Pending invitations a team may have (as the server counts): the free
 * places and two spare, for someone who does not answer, at most 10
 */
export function invitesAllowed(teamSize: number, members: number): number {
  return Math.min(Math.max(0, teamSize - members) + 2, 10);
}

/** Substitutes and invitations to be one: together at most `LIMITS.substitutes` */
export function substituteSeats(p: Participant): number {
  return (p.substitutes?.length ?? 0) + (p.invited_substitutes?.length ?? 0);
}

/**
 * Whether a referee may still set a match's result (as the web app does): a
 * match not decided yet always; a decided one only while the matches it fed
 * (its winner's and its loser's next) are not decided. The server says
 * `decided` when one of them has started or been reported in the meantime.
 */
export function canSetResult(match: Match, matches: Match[]): boolean {
  if (match.status !== "Done") return true;
  const fed = [match.next_win?.match, match.next_lose?.match].filter((id): id is string => !!id);
  return fed.every((id) => matches.find((m) => m._id === id)?.status !== "Done");
}

/** Your place on the waiting list (1 = next in), by the time each entry joined it */
export function waitlistPosition(participants: Participant[], id: string): number | undefined {
  const waiting = participants
    .filter((p) => p.status === "Waitlisted")
    .sort((a, b) => Date.parse(a.waitlist_at ?? a.created_at) - Date.parse(b.waitlist_at ?? b.created_at));
  const index = waiting.findIndex((p) => p._id === id);
  return index < 0 ? undefined : index + 1;
}

/** Entries that take (or wait for) a place: everything but withdrawn and refused */
export function activeEntries(participants: Participant[]): Participant[] {
  return participants.filter((p) => p.status !== "Withdrawn");
}

/**
 * Places taken: registered, checked in, and the ones out of the bracket. An
 * entry disqualified before the start freed its place (as the backend
 * counts): only a seeded one, once it started, still holds it.
 */
export function placesTaken(participants: Participant[], started = false): number {
  return participants.filter((p) => p.status === "Registered" || p.status === "CheckedIn" || p.status === "Eliminated" || (p.status === "Disqualified" && started && p.seed != null)).length;
}

/** Entries on the waiting list */
export function waitlistCount(participants: Participant[]): number {
  return participants.filter((p) => p.status === "Waitlisted").length;
}

/** Why an entry is pending: a team still short of players, or waiting for an organiser */
export function pendingReason(p: Participant, teamSize: number): "incomplete" | "approval" | undefined {
  if (p.status !== "Pending") return undefined;
  return teamSize > 1 && p.members.length < teamSize ? "incomplete" : "approval";
}

/** A group's letter: A … Z, then AA, AB … */
export function groupLetter(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/** The side of a match you play on, as captain (or the solo player) */
export function mySide(match: Pick<Match, "a" | "b">, participants: Participant[], me: string | undefined): "a" | "b" | undefined {
  if (!me) return undefined;
  const entry = participants.find((p) => (p._id === match.a || p._id === match.b) && (p.captain === me || (p.members.length === 1 && p.members[0] === me)));
  if (!entry) return undefined;
  return entry._id === match.a ? "a" : "b";
}

/** The side of a match you play on as any member of the team */
export function memberSide(match: Pick<Match, "a" | "b">, participants: Participant[], me: string | undefined): "a" | "b" | undefined {
  if (!me) return undefined;
  const entry = participants.find((p) => (p._id === match.a || p._id === match.b) && (p.captain === me || p.members.includes(me)));
  if (!entry) return undefined;
  return entry._id === match.a ? "a" : "b";
}

/** Whether a captain may report a score now */
export function canReport(match: Match): boolean {
  return (match.status === "Ready" || match.status === "Running" || match.status === "Disputed") && !!match.a && !!match.b;
}

/** Wins needed in a best-of series */
export const winsNeeded = (bestOf: number) => Math.floor(bestOf / 2) + 1;

/** A score that can end a best-of series: one side has the wins, the other fewer */
export function scoreProblem(a: number, b: number, bestOf: number): "number" | "draw" | "too-many" | "short" | undefined {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return "number";
  if (a === b) return "draw";
  const need = winsNeeded(bestOf);
  if (Math.max(a, b) > need || a + b > bestOf) return "too-many";
  if (Math.max(a, b) < need) return "short";
  return undefined;
}

/** A score field's text as a whole number (empty and junk: NaN) */
export function scoreNumber(text: string): number {
  const digits = text.trim();
  return /^\d{1,3}$/.test(digits) ? Number(digits) : NaN;
}

// ----- countdown -------------------------------------------------------------

/** Check-in closes when the tournament starts */
export function checkinOpen(t: Tournament, now: number): boolean {
  return t.status === "CheckIn" && now < Date.parse(t.starts_at);
}

/** "1:02:03" (or "2d 01:02:03"); digits only, the same in every language */
export function countdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  if (days) return `${days}d ${two(h)}:${two(m)}:${two(s)}`;
  return h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

// ----- the editor ------------------------------------------------------------

export type Draft = {
  name: string;
  game: string;
  gameIcon?: string;
  format: TournamentFormat;
  teamSize: string;
  maxParticipants: string;
  opensAt: Date;
  closesAt: Date;
  startsAt: Date;
  checkin: boolean;
  checkinMinutes: string;
  bestOf: BestOf;
  finalBestOf: BestOf | 0;
  groupCount: string;
  groupAdvance: string;
  rules: string;
  region: TournamentRegion;
  prize: string;
  membersOnly: boolean;
  accountAge: string;
  approval: boolean;
  public: boolean;
  announceChannel: string;
  participantRole: string;
  championRole: string;
  noShow: string;
  commentary: boolean;
  commentators: string[];
  questions: TournamentQuestion[];
  rulesAcceptance: boolean;
  veto: boolean;
  /** one map per line */
  vetoMaps: string;
  vetoBans: string;
  /** league and group play; "" = no rounds by days */
  roundDays: string;
  repeatWeekly: boolean;
};

export type DraftProblem =
  | "name"
  | "format"
  | "game"
  | "team-size"
  | "participants"
  | "dates-order"
  | "starts-past"
  | "checkin"
  | "groups"
  | "advance"
  | "groups-too-many"
  | "rules"
  | "prize"
  | "account-age"
  | "no-show"
  | "commentators"
  | "questions"
  | "rules-acceptance"
  | "veto"
  | "round-days";

const int = (text: string) => (/^\d{1,5}$/.test(text.trim()) ? Number(text.trim()) : NaN);
const within = (n: number, [lo, hi]: readonly [number, number]) => Number.isInteger(n) && n >= lo && n <= hi;

/** A new tournament's starting values: registration now, start in a week */
export function blankDraft(now = new Date()): Draft {
  const hour = 60 * 60_000;
  const start = new Date(Math.ceil((now.getTime() + 7 * 24 * hour) / hour) * hour);
  return {
    name: "",
    game: "",
    format: "SingleElimination",
    teamSize: "1",
    maxParticipants: "16",
    opensAt: new Date(Math.ceil(now.getTime() / (15 * 60_000)) * 15 * 60_000),
    closesAt: new Date(start.getTime() - hour),
    startsAt: start,
    checkin: true,
    checkinMinutes: "30",
    bestOf: 1,
    finalBestOf: 3,
    groupCount: "4",
    groupAdvance: "2",
    rules: "",
    region: "All",
    prize: "",
    membersOnly: true,
    accountAge: "0",
    approval: false,
    public: false,
    announceChannel: "",
    participantRole: "",
    championRole: "",
    noShow: "10",
    commentary: false,
    commentators: [],
    questions: [],
    rulesAcceptance: false,
    veto: false,
    vetoMaps: "",
    vetoBans: "2",
    roundDays: "",
    repeatWeekly: false,
  };
}

/** The editor's values of a tournament that exists */
export function draftOf(t: Tournament): Draft {
  return {
    name: t.name,
    game: t.game.name,
    gameIcon: t.game.icon?._id,
    format: t.format,
    teamSize: String(t.team_size),
    maxParticipants: String(t.max_participants),
    opensAt: new Date(t.registration_opens_at),
    closesAt: new Date(t.registration_closes_at),
    startsAt: new Date(t.starts_at),
    checkin: t.checkin_minutes > 0,
    checkinMinutes: String(t.checkin_minutes || 30),
    bestOf: t.best_of.default,
    finalBestOf: t.best_of.final ?? 0,
    groupCount: String(t.groups?.count ?? 4),
    groupAdvance: String(t.groups?.advance ?? 2),
    rules: t.rules ?? "",
    region: t.region,
    prize: t.prize ?? "",
    membersOnly: t.eligibility.members_only,
    accountAge: String(t.eligibility.min_account_age_days),
    approval: t.eligibility.approval_required,
    public: t.public,
    announceChannel: t.announce_channel ?? "",
    participantRole: t.participant_role ?? "",
    championRole: t.champion_role ?? "",
    noShow: String(t.no_show_minutes),
    commentary: !!t.commentary?.enabled,
    commentators: [...(t.commentary?.commentators ?? [])],
    questions: (t.questions ?? []).map((q) => ({ ...q })),
    rulesAcceptance: !!t.rules_acceptance,
    veto: !!t.veto,
    vetoMaps: (t.veto?.maps ?? []).join("\n"),
    vetoBans: String(t.veto?.bans ?? 2),
    roundDays: t.round_days ? String(t.round_days) : "",
    repeatWeekly: !!t.repeat_weekly,
  };
}

/** The maps of the veto field: one per line, trimmed, empty lines left out */
export function vetoMapsOf(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((m) => m.trim())
    .filter(Boolean);
}

/** A question id not taken yet (`q1`, `q2`…) */
export function newQuestionId(questions: TournamentQuestion[]): string {
  let n = 1;
  while (questions.some((q) => q.id === `q${n}`)) n++;
  return `q${n}`;
}

/** Days per round apply to league and group play only */
export const roundsByDays = (format: TournamentFormat) => format === "RoundRobin" || format === "GroupsKnockout";

/**
 * The first thing in the way of saving, in the form's order; undefined when
 * the draft can be sent. `startChanged`: a start already in the past may be
 * kept while editing, not set anew.
 */
export type Caps = { participants: number; teamSize: number; commentators?: number; formats?: TournamentFormat[] };

/** The contract's own maximums (a server's perks may set lower ones) */
export const CONTRACT_CAPS: Caps = { participants: LIMITS.participants[1], teamSize: LIMITS.teamSize[1], commentators: LIMITS.commentators };

export function draftProblem(d: Draft, now: Date, startChanged = true, caps: Caps = CONTRACT_CAPS): DraftProblem | undefined {
  const name = d.name.trim();
  if (!name || name.length > LIMITS.name) return "name";
  const game = d.game.trim();
  if (!game || game.length > LIMITS.game) return "game";
  if (!within(int(d.teamSize), [LIMITS.teamSize[0], caps.teamSize])) return "team-size";
  const max = int(d.maxParticipants);
  if (!within(max, [LIMITS.participants[0], caps.participants])) return "participants";
  if (caps.formats && !caps.formats.includes(d.format)) return "format";
  if (!(d.opensAt < d.closesAt && d.closesAt <= d.startsAt)) return "dates-order";
  if (startChanged && d.startsAt <= now) return "starts-past";
  if (d.checkin && !within(int(d.checkinMinutes), LIMITS.checkin)) return "checkin";
  if (d.format === "GroupsKnockout") {
    const count = int(d.groupCount);
    const advance = int(d.groupAdvance);
    if (!within(count, LIMITS.groups)) return "groups";
    if (!within(advance, LIMITS.advance)) return "advance";
    // every group needs at least two players (the backend's rule)
    if (count * 2 > max) return "groups-too-many";
  }
  if (d.rules.length > LIMITS.rules) return "rules";
  if (d.prize.trim().length > LIMITS.prize) return "prize";
  if (!within(int(d.accountAge), LIMITS.accountAge)) return "account-age";
  if (!within(int(d.noShow), LIMITS.noShow)) return "no-show";
  if (d.commentary && (!d.commentators.length || d.commentators.length > (caps.commentators ?? LIMITS.commentators))) return "commentators";
  if (d.questions.length > LIMITS.questions || d.questions.some((q) => !q.label.trim() || [...q.label.trim()].length > LIMITS.questionLabel)) return "questions";
  if (d.rulesAcceptance && !d.rules.trim()) return "rules-acceptance";
  if (d.veto) {
    const maps = vetoMapsOf(d.vetoMaps);
    const bans = int(d.vetoBans);
    const longest = Math.max(d.bestOf, d.finalBestOf || 0);
    const unique = new Set(maps.map((m) => m.toLowerCase())).size === maps.length;
    if (!within(maps.length, LIMITS.vetoMaps) || !unique || maps.some((m) => [...m].length > LIMITS.vetoMap) || !within(bans, LIMITS.vetoBans) || maps.length < bans + longest) return "veto";
  }
  if (roundsByDays(d.format) && d.roundDays.trim() && !within(int(d.roundDays), LIMITS.roundDays)) return "round-days";
  return undefined;
}

/** The body of POST (everything) from a checked draft */
export function createBody(d: Draft): TournamentChanges {
  const body: TournamentChanges = {
    name: d.name.trim(),
    game_name: d.game.trim(),
    format: d.format,
    team_size: int(d.teamSize),
    max_participants: int(d.maxParticipants),
    registration_opens_at: d.opensAt.toISOString(),
    registration_closes_at: d.closesAt.toISOString(),
    starts_at: d.startsAt.toISOString(),
    checkin_minutes: d.checkin ? int(d.checkinMinutes) : 0,
    best_of: d.finalBestOf ? { default: d.bestOf, final: d.finalBestOf } : { default: d.bestOf },
    rules: d.rules,
    region: d.region,
    eligibility: { members_only: d.membersOnly, min_account_age_days: int(d.accountAge), approval_required: d.approval },
    public: d.public,
    no_show_minutes: int(d.noShow),
  };
  if (d.gameIcon) body.game_icon = d.gameIcon;
  // the API wants 1 or 2 commentators whenever commentary is sent: off is "not sent" (PATCH: removed)
  if (d.commentary) body.commentary = { enabled: true, commentators: d.commentators };
  if (d.prize.trim()) body.prize = d.prize.trim();
  if (d.format === "GroupsKnockout") body.groups = { count: int(d.groupCount), advance: int(d.groupAdvance) };
  if (d.announceChannel) body.announce_channel = d.announceChannel;
  if (d.participantRole) body.participant_role = d.participantRole;
  if (d.championRole) body.champion_role = d.championRole;
  if (d.questions.length) body.questions = d.questions.map((q) => ({ id: q.id, label: q.label.trim(), required: q.required }));
  if (d.rulesAcceptance) body.rules_acceptance = true;
  if (d.veto) body.veto = { maps: vetoMapsOf(d.vetoMaps), bans: int(d.vetoBans) };
  if (roundsByDays(d.format) && d.roundDays.trim()) body.round_days = int(d.roundDays);
  if (d.repeatWeekly) body.repeat_weekly = true;
  return body;
}

/** The body of PATCH: only what changed; a cleared field goes in `remove` */
export function editBody(before: Draft, d: Draft): TournamentChanges {
  const all = createBody(d);
  const old = createBody(before);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(all)) {
    if (JSON.stringify(value) !== JSON.stringify((old as Record<string, unknown>)[key])) out[key] = value;
  }
  const remove: TournamentField[] = [];
  const removable: [keyof TournamentChanges, TournamentField][] = [
    ["game_icon", "GameIcon"],
    ["prize", "Prize"],
    ["announce_channel", "AnnounceChannel"],
    ["participant_role", "ParticipantRole"],
    ["champion_role", "ChampionRole"],
    ["groups", "Groups"],
    ["commentary", "Commentary"],
    ["veto", "Veto"],
    ["round_days", "RoundDays"],
  ];
  for (const [key, field] of removable) if (old[key] !== undefined && all[key] === undefined) remove.push(field);
  // lists and switches are sent empty or off rather than removed
  if (old.questions && !all.questions) out.questions = [];
  if (old.rules_acceptance && !all.rules_acceptance) out.rules_acceptance = false;
  if (old.repeat_weekly && !all.repeat_weekly) out.repeat_weekly = false;
  if (remove.length) out.remove = remove;
  return out as TournamentChanges;
}

// ----- brackets --------------------------------------------------------------

export type BracketPart = { kind: "Winners" | "Losers" | "GrandFinal" | "League" | "Group"; index?: number };

/** Read a match's bracket, whichever way the API spells a group */
export function bracketOf(b: MatchBracket): BracketPart {
  if (typeof b === "string") {
    const group = /^Group\s*\{?\s*(?:index\s*[:=]\s*)?(\d+)\s*\}?$/i.exec(b);
    if (group) return { kind: "Group", index: Number(group[1]) };
    if (b === "Winners" || b === "Losers" || b === "GrandFinal" || b === "League") return { kind: b };
    return { kind: "Winners" };
  }
  if (b && typeof b === "object") {
    const raw = (b as { Group?: unknown }).Group ?? (b as { group?: unknown }).group;
    const index = typeof raw === "number" ? raw : raw && typeof raw === "object" ? Number((raw as { index?: unknown }).index) : NaN;
    return { kind: "Group", index: Number.isFinite(index) ? index : 0 };
  }
  return { kind: "Winners" };
}

export type Round = { round: number; matches: Match[] };

/** Matches of one part, cut into rounds (in order), each in bracket position order */
export function roundsOf(matches: Match[]): Round[] {
  const byRound = new Map<number, Match[]>();
  for (const m of matches) byRound.set(m.round, [...(byRound.get(m.round) ?? []), m]);
  return [...byRound.entries()].sort(([a], [b]) => a - b).map(([round, list]) => ({ round, matches: list.sort((x, y) => x.position - y.position) }));
}

export type BracketSections = {
  winners: Round[];
  losers: Round[];
  grandFinal: Match[];
  league: Round[];
  groups: { index: number; rounds: Round[]; matches: Match[] }[];
};

/** A tournament's matches by part of the bracket */
export function sectionsOf(matches: Match[]): BracketSections {
  const parts = { Winners: [] as Match[], Losers: [] as Match[], GrandFinal: [] as Match[], League: [] as Match[] };
  const groups = new Map<number, Match[]>();
  for (const m of matches) {
    const part = bracketOf(m.bracket);
    if (part.kind === "Group") groups.set(part.index ?? 0, [...(groups.get(part.index ?? 0) ?? []), m]);
    else parts[part.kind].push(m);
  }
  return {
    winners: roundsOf(parts.Winners),
    losers: roundsOf(parts.Losers),
    grandFinal: parts.GrandFinal.sort((a, b) => a.round - b.round || a.position - b.position),
    league: roundsOf(parts.League),
    groups: [...groups.entries()].sort(([a], [b]) => a - b).map(([index, list]) => ({ index, rounds: roundsOf(list), matches: list })),
  };
}

/** What a round of an elimination tree is called: the last ones by name, the rest by number */
export type RoundName = { kind: "final" } | { kind: "semi" } | { kind: "quarter" } | { kind: "round"; n: number };

export function roundName(index: number, total: number, losers = false): RoundName {
  if (losers) return index === total - 1 ? { kind: "final" } : { kind: "round", n: index + 1 };
  const fromEnd = total - 1 - index;
  if (fromEnd === 0) return { kind: "final" };
  if (fromEnd === 1) return { kind: "semi" };
  if (fromEnd === 2) return { kind: "quarter" };
  return { kind: "round", n: index + 1 };
}

export type TreeColumn = { round: number; items: { match: Match; top: number }[] };

/**
 * Where each match card sits in a tree drawn column by round: the first
 * round stacked, each later match centred between the two it follows (or
 * level with the one before when a round does not halve, as in a losers'
 * bracket). Returns the columns and the height the tree needs.
 */
export function treeLayout(rounds: Round[], card: number, gap: number): { columns: TreeColumn[]; height: number } {
  const columns: TreeColumn[] = [];
  let previous: number[] = [];
  let height = 0;
  for (const [r, round] of rounds.entries()) {
    const count = round.matches.length;
    let tops: number[];
    if (r === 0 || !previous.length) tops = round.matches.map((_, i) => i * (card + gap));
    else if (previous.length === count * 2) tops = round.matches.map((_, i) => (previous[2 * i] + previous[2 * i + 1]) / 2);
    else if (previous.length === count) tops = [...previous];
    else {
      // an uneven round: spread over the height so far
      const span = Math.max(height, count * (card + gap) - gap);
      const step = count > 1 ? (span - card) / (count - 1) : 0;
      tops = round.matches.map((_, i) => (count > 1 ? i * step : (span - card) / 2));
    }
    columns.push({ round: round.round, items: round.matches.map((match, i) => ({ match, top: tops[i] })) });
    previous = tops;
    height = Math.max(height, ...tops.map((t) => t + card));
  }
  return { columns, height };
}

/**
 * The lines between a tree's columns: from each match to the one it feeds
 * (by `next_win`, else the halving rule), as [x1, y1, x2, y2] in the tree's
 * own coordinates. `x` of a column is `index * (width + spacing)`.
 */
export function treeLines(columns: TreeColumn[], card: number, width: number, spacing: number): [number, number, number, number][] {
  const lines: [number, number, number, number][] = [];
  const where = new Map<string, { col: number; top: number }>();
  columns.forEach((c, col) => c.items.forEach((it) => where.set(it.match._id, { col, top: it.top })));
  columns.forEach((c, col) => {
    const next = columns[col + 1];
    if (!next) return;
    c.items.forEach((it, i) => {
      const linked = it.match.next_win?.match ? where.get(it.match.next_win.match) : undefined;
      const target = linked && linked.col === col + 1 ? linked : next.items.length * 2 === c.items.length ? { col: col + 1, top: next.items[Math.floor(i / 2)].top } : next.items.length === c.items.length ? { col: col + 1, top: next.items[i].top } : undefined;
      if (!target) return;
      const x1 = col * (width + spacing) + width;
      const x2 = (col + 1) * (width + spacing);
      lines.push([x1, it.top + card / 2, x2, target.top + card / 2]);
    });
  });
  return lines;
}

export type Standing = { participant: string; played: number; wins: number; losses: number; scored: number; conceded: number; diff: number };

/**
 * A league or group table: by wins, then score difference, then the match
 * between the two (proposal 0006, round robin). Everyone in `ids` has a row,
 * also before playing.
 */
export function standings(ids: string[], matches: Match[]): Standing[] {
  const rows = new Map<string, Standing>(ids.map((id) => [id, { participant: id, played: 0, wins: 0, losses: 0, scored: 0, conceded: 0, diff: 0 }]));
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) rows.set(id, (r = { participant: id, played: 0, wins: 0, losses: 0, scored: 0, conceded: 0, diff: 0 }));
    return r;
  };
  const headToHead = new Map<string, string>();
  for (const m of matches) {
    if (m.status !== "Done" || !m.result || !m.a || !m.b) continue;
    const a = row(m.a);
    const b = row(m.b);
    a.played++;
    b.played++;
    a.scored += m.result.score_a;
    a.conceded += m.result.score_b;
    b.scored += m.result.score_b;
    b.conceded += m.result.score_a;
    const winner = m.result.winner;
    if (winner === m.a) {
      a.wins++;
      b.losses++;
    } else if (winner === m.b) {
      b.wins++;
      a.losses++;
    }
    headToHead.set([m.a, m.b].sort().join(":"), winner);
  }
  const list = [...rows.values()].map((r) => ({ ...r, diff: r.scored - r.conceded }));
  return list.sort((x, y) => {
    if (y.wins !== x.wins) return y.wins - x.wins;
    if (y.diff !== x.diff) return y.diff - x.diff;
    const won = headToHead.get([x.participant, y.participant].sort().join(":"));
    if (won === x.participant) return -1;
    if (won === y.participant) return 1;
    return 0;
  });
}

/** Participants of a group: everyone who has a match in it */
export function groupMembers(matches: Match[]): string[] {
  const ids: string[] = [];
  for (const m of [...matches].sort((a, b) => a.round - b.round || a.position - b.position)) {
    for (const id of [m.a, m.b]) if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** The match a person should look at first: theirs that is live, else their next */
export function nextMatchOf(matches: Match[], entry: string | undefined): Match | undefined {
  if (!entry) return undefined;
  const mine = matches.filter((m) => m.a === entry || m.b === entry);
  const order: Match["status"][] = ["Disputed", "Running", "Ready", "Pending"];
  for (const status of order) {
    const found = mine.filter((m) => m.status === status).sort((a, b) => a.round - b.round)[0];
    if (found) return found;
  }
  return undefined;
}

/** The seeding order the organiser sees: by seed, then by when they registered */
export function seedOrder(participants: Participant[]): Participant[] {
  return participants
    .filter((p) => p.status === "Registered" || p.status === "CheckedIn")
    .sort((a, b) => (a.seed ?? Number.MAX_SAFE_INTEGER) - (b.seed ?? Number.MAX_SAFE_INTEGER) || Date.parse(a.created_at) - Date.parse(b.created_at));
}

/** Move one item of a list (ReorderList's onMove) */
export function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** A link a person typed for the match's stream: http(s) only */
export function streamUrlOk(text: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

// ----- map veto (backend: core/database/src/models/tournaments/veto.rs) ----------

/** Maps not banned or picked yet, in the tournament's order */
export function vetoRemaining(veto: TournamentVeto, m: Pick<Match, "veto">): string[] {
  return veto.maps.filter((map) => !(m.veto ?? []).some((s) => s.map === map));
}

/** Whose turn it is and what they do (sides take turns, side a first); undefined when the veto is over */
export function vetoTurn(veto: TournamentVeto, m: Pick<Match, "veto" | "best_of">): { slot: "a" | "b"; action: "Ban" | "Pick" } | undefined {
  const steps = m.veto ?? [];
  const picked = steps.filter((s) => s.action !== "Ban").length;
  if (picked >= m.best_of || !vetoRemaining(veto, m).length) return undefined;
  return { slot: steps.length % 2 === 0 ? "a" : "b", action: steps.length < veto.bans ? "Ban" : "Pick" };
}

/** The maps of the series, in play order */
export function vetoMaps(m: Pick<Match, "veto">): string[] {
  return (m.veto ?? []).filter((s) => s.action !== "Ban").map((s) => s.map);
}

// ----- league match times ------------------------------------------------------

/** The days a league or group match is played in (`round_days` from the start), if the tournament sets them */
export function roundWindow(t: Pick<Tournament, "round_days" | "starts_at">, m: Pick<Match, "round">): { from: Date; until: Date } | undefined {
  if (!t.round_days) return undefined;
  const day = 24 * 60 * 60_000;
  const from = Date.parse(t.starts_at) + t.round_days * day * (Math.max(1, m.round) - 1);
  return { from: new Date(from), until: new Date(from + t.round_days * day) };
}

/** A match whose time is agreed between the captains (league and group play) */
export function schedulable(m: Pick<Match, "bracket">): boolean {
  const part = bracketOf(m.bracket);
  return part.kind === "League" || part.kind === "Group";
}

/**
 * When a side not here loses a ready match (the backend's no-show pass):
 * the wait starts when the match became ready, at the agreed time if later,
 * and for a league or group match with round days and no agreed time at the
 * end of its round; then `no_show_minutes`. Undefined: not ready yet.
 */
export function noShowAt(t: Pick<Tournament, "round_days" | "starts_at" | "no_show_minutes">, m: Pick<Match, "ready_at" | "scheduled_at" | "bracket" | "round">): number | undefined {
  const ready = m.ready_at ? Date.parse(m.ready_at) : Number.NaN;
  if (Number.isNaN(ready)) return undefined;
  let from = ready;
  const agreed = m.scheduled_at ? Date.parse(m.scheduled_at) : Number.NaN;
  if (!Number.isNaN(agreed)) from = Math.max(agreed, ready);
  else if (schedulable(m)) {
    const window = roundWindow(t, m);
    if (window && t.round_days) from = Math.max(window.until.getTime(), ready + t.round_days * 24 * 60 * 60_000);
  }
  return from + t.no_show_minutes * 60_000;
}
