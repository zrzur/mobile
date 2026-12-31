import type { Team, TeamDraft, TeamDraftProblem, TeamLookDraft, TeamMember, TeamRole } from "./types";

/** The proposal's free values; the server's `perks` win when it sends them */
export const FREE = { members: 10, cocaptains: 1, questions: 1, teamsPerUser: 3 };
/** What the captain's Feather raises them to (the proposal's Plus values) */
export const PLUS = { members: 50, cocaptains: 5, questions: 3 };
export const LIMITS = { name: 32, description: 500, games: 5, game: 64, message: 300, answer: 300, note: 200, question: 100, reason: 200 };

/** Colours offered for a tag (as a role's) */
export const TAG_COLOURS = ["#E0195F", "#FF7AA8", "#C2337A", "#F27488", "#F5B84B", "#55DCC8", "#3FB37F", "#64A9FF", "#8E8CF8", "#B5B6BD"];

// the regions of tournaments (proposal 0006), as the web app
export const REGIONS = ["Gulf", "Levant", "Egypt", "Maghreb"] as const;
export const LANGUAGES = ["ar", "en", "de", "fr", "es", "ru", "zh", "tr"];

/** 2 to 4 capitals, Arabic letters or digits */
export const TAG_PATTERN = /^[A-Z0-9ء-ي٠-٩]{2,4}$/u;

export const normaliseTag = (value: string) => value.replace(/\s+/g, "").toUpperCase().slice(0, 4);

/** How many members the team may have now */
export const memberCap = (team?: Pick<Team, "perks">) => team?.perks?.team_members ?? FREE.members;

/**
 * The largest logo the team may upload, in bytes, from `perks.team_logo_size`
 * (free 1 MB). Undefined when the server does not say, or says 0 (no limit
 * beyond the upload limit): then only the server decides, as before.
 */
export function logoSizeCap(team?: Pick<Team, "perks">): number | undefined {
  const max = team?.perks?.team_logo_size;
  return typeof max === "number" && Number.isFinite(max) && max > 0 ? max : undefined;
}

/** Whether a picked logo is over the cap (an unknown size passes; the server checks it) */
export const logoTooLarge = (size: number | undefined, cap: number | undefined) => cap !== undefined && size !== undefined && size > cap;

/** Whether the captain's Plus counts for the team now */
export const teamHasPlus = (team?: Pick<Team, "perks">) => !!team?.perks?.plus;

export function draftProblem(draft: TeamDraft): TeamDraftProblem | undefined {
  const name = draft.name.trim();
  if (name.length < 2 || name.length > LIMITS.name) return "name";
  if (!TAG_PATTERN.test(draft.tag)) return "tag";
  if (draft.description.length > LIMITS.description) return "description";
  if (draft.games.length > LIMITS.games) return "games";
  return undefined;
}

/** POST /teams takes the base fields only */
export function createBody(draft: TeamDraft) {
  const description = draft.description.trim();
  return {
    name: draft.name.trim(),
    tag: draft.tag,
    ...(description ? { description } : {}),
    games: draft.games.map((g) => g.trim()).filter(Boolean),
    ...(draft.region ? { region: draft.region } : {}),
    languages: draft.languages,
  };
}

/** Captains and co-captains invite and answer applications */
export const canRecruit = (role?: TeamRole) => role === "Captain" || role === "CoCaptain";

const RANK: Record<TeamRole, number> = { Captain: 0, CoCaptain: 1, Member: 2 };
const when = (value?: string | number) => (value === undefined ? 0 : typeof value === "number" ? value : Date.parse(value) || 0);

/** The captain first, then co-captains, then by who came first */
export function sortMembers<T extends Pick<TeamMember, "role" | "joined_at">>(members: T[]): T[] {
  return [...members].sort((a, b) => RANK[a.role] - RANK[b.role] || when(a.joined_at) - when(b.joined_at));
}

/** The file id of a logo or banner (an object or a bare id) */
export const fileId = (file?: Team["logo"]) => (!file ? undefined : typeof file === "string" ? file : file._id);

export function fileUrl(media: string | undefined, file: Team["logo"], tag: "icons" | "banners"): string | undefined {
  const id = fileId(file);
  return media && id ? `${media}/${tag}/${id}` : undefined;
}

/** Fill every field a screen reads, whatever the server left out */
export function teamOf(raw: unknown): Team {
  const t = (raw && typeof raw === "object" && "team" in (raw as object) && !("_id" in (raw as object)) ? (raw as { team: unknown }).team : raw) as Partial<Team>;
  return {
    ...t,
    _id: t._id ?? "",
    name: t.name ?? "",
    tag: t.tag ?? "",
    captain: t.captain ?? "",
    games: t.games ?? [],
    languages: t.languages ?? [],
    recruiting: { open: false, games: [], questions: [], ...(t.recruiting ?? {}) },
    record: { tournaments: 0, wins: 0, matches_won: 0, matches_lost: 0, ...(t.record ?? {}) },
    trophies: t.trophies ?? [],
  } as Team;
}

/** A list answer: the array itself, or `{ <name>: [...] }` */
export function listOf<T>(answer: unknown, name: string): T[] {
  if (Array.isArray(answer)) return answer as T[];
  const inner = answer && typeof answer === "object" ? (answer as Record<string, unknown>)[name] : undefined;
  return Array.isArray(inner) ? (inner as T[]) : [];
}

/** The edit form's looks and recruiting, from the team as it is */
export function lookDraftOf(team?: Team): TeamLookDraft {
  return {
    tagColour: team?.tag_colour ?? "",
    open: !!team?.recruiting.open,
    note: team?.recruiting.note ?? "",
    questions: [...(team?.recruiting.questions ?? [])],
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** PATCH /teams/<t>: only what changed, and `remove` for what was cleared */
export function editChanges(team: Team, draft: TeamDraft, look: TeamLookDraft, uploads: { logo?: string; banner?: string }): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const remove: string[] = [];
  const name = draft.name.trim();
  if (name !== team.name) out.name = name;
  if (draft.tag !== team.tag) out.tag = draft.tag;
  const description = draft.description.trim();
  if (description !== (team.description ?? "")) {
    if (description) out.description = description;
    else remove.push("Description");
  }
  const games = draft.games.map((g) => g.trim()).filter(Boolean);
  if (!same(games, team.games)) out.games = games;
  if ((draft.region ?? "") !== (team.region ?? "")) {
    if (draft.region) out.region = draft.region;
    else remove.push("Region");
  }
  if (!same(draft.languages, team.languages)) out.languages = draft.languages;
  if (uploads.logo) out.logo = uploads.logo;
  else if (look.logo === "remove") remove.push("Logo");
  if (uploads.banner) out.banner = uploads.banner;
  else if (look.banner === "remove") remove.push("Banner");
  if (look.tagColour !== (team.tag_colour ?? "")) {
    if (look.tagColour) out.tag_colour = look.tagColour;
    else remove.push("TagColour");
  }
  const questions = look.questions.map((q) => q.trim()).filter(Boolean);
  const note = look.note.trim();
  if (look.open !== team.recruiting.open || note !== (team.recruiting.note ?? "") || !same(questions, team.recruiting.questions)) {
    out.recruiting = { open: look.open, note, questions };
  }
  if (remove.length) out.remove = remove;
  return out;
}

/** What a leader may do to a member (proposal 0008, Roles) */
export function memberActions(me: TeamRole | undefined, them: TeamRole) {
  const captain = me === "Captain";
  return {
    promote: captain && them === "Member",
    demote: captain && them === "CoCaptain",
    handOver: captain && them !== "Captain",
    remove: them !== "Captain" && (captain || (me === "CoCaptain" && them === "Member")),
  };
}
