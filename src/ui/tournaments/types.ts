/**
 * Zrzur Tournaments as the API sends them (docs/proposals/0006-tournaments.md,
 * "Data" and "API"; backend: crates/core/models/src/v0/tournaments.rs). The
 * SDK on npm (2.2.0) has no tournament types yet: they live here until it
 * does. Field names and enum spellings follow the API exactly.
 */

export type TournamentFormat = "SingleElimination" | "DoubleElimination" | "RoundRobin" | "GroupsKnockout";
export type TournamentStatus = "Draft" | "Registration" | "CheckIn" | "Running" | "Finished" | "Cancelled";
export type TournamentRegion = "All" | "Gulf" | "Levant" | "Egypt" | "Maghreb";
export type BestOf = 1 | 3 | 5 | 7;

export type TournamentFile = { _id: string; tag?: string; filename?: string; content_type?: string };

export type Tournament = {
  _id: string;
  server: string;
  creator: string;
  name: string;
  game: { name: string; icon?: TournamentFile | null };
  format: TournamentFormat;
  /** 1 = solo */
  team_size: number;
  max_participants: number;
  registration_opens_at: string;
  registration_closes_at: string;
  starts_at: string;
  /** 0 = no check-in, else 5–180 */
  checkin_minutes: number;
  best_of: { default: BestOf; final?: BestOf | null };
  groups?: { count: number; advance: number } | null;
  rules?: string;
  region: TournamentRegion;
  prize?: string;
  eligibility: { members_only: boolean; min_account_age_days: number; approval_required: boolean };
  public: boolean;
  announce_channel?: string | null;
  referees: string[];
  participant_role?: string | null;
  champion_role?: string | null;
  status: TournamentStatus;
  /** a participant id */
  champion?: string | null;
  no_show_minutes: number;
  /** seeds come from the organiser's order; else drawn at random at the start */
  manual_seeding?: boolean;
  /** category of the match rooms and the commentary room */
  room_category?: string | null;
  /** the commentary room (proposal 0006, "Commentary room") */
  commentary?: Commentary | null;
  /** the commentary voice channel, while it exists */
  commentary_channel?: string | null;
  ended_at?: string | null;
  created_at: string;
  updated_at?: string;
  /** Discover adds the server's name and icon (DiscoverTournament) */
  server_name?: string;
  server_icon?: TournamentFile | null;
  /** entries with a place, when an answer counts them (TournamentView, DiscoverTournament) */
  participant_count?: number;
  /** entries on the waiting list, when an answer counts them */
  waitlist_count?: number;
  /** Discover: the server's level features it (shown first) */
  featured?: boolean;
};

/** GET /<t>, POST and PATCH answer a tournament with what you may do there */
export type TournamentView = { tournament: Tournament; registered: number; waitlisted: number; entry?: Participant | null; organiser: boolean; referee: boolean };

/** One row of GET /discover/tournaments */
export type DiscoverTournament = { tournament: Tournament; server_name: string; server_icon?: TournamentFile | null; registered: number; featured?: boolean };

/**
 * One or two commentators talk in a voice channel, the audience listens and
 * writes in its chat. The channel is the tournament's `commentary_channel`.
 */
export type Commentary = { enabled: boolean; commentators: string[]; match?: string | null };

export type ParticipantStatus = "Pending" | "Registered" | "Waitlisted" | "CheckedIn" | "Eliminated" | "Disqualified" | "Withdrawn";

export type Participant = {
  _id: string;
  tournament: string;
  server: string;
  /** the team's name, or the player's */
  name: string;
  captain: string;
  members: string[];
  invited: string[];
  status: ParticipantStatus;
  approved?: boolean;
  waitlist_at?: string | null;
  checked_in_at?: string | null;
  seed?: number | null;
  /** group (groups → knockout, 0-based), once it started */
  group?: number | null;
  dq_reason?: string | null;
  created_at: string;
};

/**
 * Which part of a bracket a match is in. Unit variants come as strings; a
 * group carries its index (`{ Group: { index } }` from serde, also read as
 * `{ Group: n }` or `"Group0"`).
 */
export type MatchBracket = "Winners" | "Losers" | "GrandFinal" | "League" | { Group: { index: number } | number } | string;

export type MatchStatus = "Pending" | "Ready" | "Running" | "Disputed" | "Done";
export type ResultDecision = "Agreed" | "Referee" | "NoShow" | "Bye" | "Disqualified";

export type MatchReport = { score_a: number; score_b: number; evidence: string[]; by: string; at: string };

export type MatchLink = { match: string; slot: "a" | "b" | "A" | "B" | string };

export type Match = {
  _id: string;
  tournament: string;
  bracket: MatchBracket;
  round: number;
  position: number;
  best_of: BestOf;
  /** participant ids */
  a?: string | null;
  b?: string | null;
  next_win?: MatchLink | null;
  next_lose?: MatchLink | null;
  status: MatchStatus;
  reports: { a?: MatchReport | null; b?: MatchReport | null };
  result?: { score_a: number; score_b: number; winner: string; decided: ResultDecision } | null;
  ready_at?: string | null;
  ready_a?: boolean;
  ready_b?: boolean;
  text_channel?: string | null;
  voice_channel?: string | null;
  stream_url?: string | null;
  updated_at?: string;
};

export type TournamentLogEntry = { _id: string; tournament: string; actor: string; action: string; target?: string | null; reason?: string | null; at: string };

/** POST /state `{ to }` */
export type StateChange = "open" | "checkin" | "start" | "finish" | "cancel";

/** Fields PATCH can remove (`remove: [...]`) */
export type TournamentField = "GameIcon" | "Prize" | "AnnounceChannel" | "ParticipantRole" | "ChampionRole" | "Groups" | "Commentary";

/** What POST and PATCH take: every field of the contract a person sets */
export type TournamentChanges = {
  name?: string;
  game_name?: string;
  /** id of an uploaded icon (tag `icons`) */
  game_icon?: string;
  format?: TournamentFormat;
  team_size?: number;
  max_participants?: number;
  registration_opens_at?: string;
  registration_closes_at?: string;
  starts_at?: string;
  checkin_minutes?: number;
  best_of?: { default: BestOf; final?: BestOf };
  groups?: { count: number; advance: number };
  rules?: string;
  region?: TournamentRegion;
  prize?: string;
  eligibility?: { members_only: boolean; min_account_age_days: number; approval_required: boolean };
  public?: boolean;
  announce_channel?: string;
  participant_role?: string;
  champion_role?: string;
  no_show_minutes?: number;
  referees?: string[];
  commentary?: { enabled: boolean; commentators: string[]; match?: string };
  /** PATCH only: fields to remove */
  remove?: TournamentField[];
};

/** GET /discover/tournaments/summary */
export type DiscoverSummary = { starting_today: number; open_registration: number; live_now: number };

/** One tournament someone took part in (GET /users/<user>/tournaments) */
export type ProfileEntry = { tournament: Tournament; participant: Participant; champion: boolean };

/** Newest first; trophies are the tournaments won (also among `entries` when on the page) */
export type ProfileTournaments = { entries: ProfileEntry[]; trophies: ProfileEntry[] };

/**
 * A server's tournament settings (proposal 0006, "Turning it on"): off by
 * default; changed with PATCH /servers/<server> `{ tournaments }`, and the
 * ServerUpdate event carries it.
 */
export type TournamentSettings = {
  enabled: boolean;
  announce_channel?: string | null;
  participant_role?: string | null;
  champion_role?: string | null;
  referees: string[];
  public_by_default: boolean;
};
