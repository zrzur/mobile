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
  /**
   * Past the server's history days (perk `tournament_history_days`): only the
   * summary, standings and trophies are kept, not the matches, log or votes.
   * Sent only when true.
   */
  archived?: boolean;
  /** asked when registering (up to 5) */
  questions?: TournamentQuestion[];
  /** registering needs "I accept the rules" */
  rules_acceptance?: boolean;
  /** map veto before each match */
  veto?: TournamentVeto | null;
  /** league and group play: days per round (1–14) */
  round_days?: number | null;
  /** the next edition is made a week later (Level 3) */
  repeat_weekly?: boolean;
  copied_from?: string | null;
  next_edition?: string | null;
  /** most valuable player as voted (a user id) */
  mvp?: string | null;
  mvp_closed?: boolean;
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
  /** what GET /<t> said you are here (TournamentView's flags; kept across gateway updates) */
  viewer?: { organiser: boolean; referee: boolean };
};

/** GET /<t>, POST and PATCH answer a tournament with what you may do there */
export type TournamentView = { tournament: Tournament; registered: number; waitlisted: number; entry?: Participant | null; organiser: boolean; referee: boolean };

/** One row of GET /discover/tournaments */
export type DiscoverTournament = { tournament: Tournament; server_name: string; server_icon?: TournamentFile | null; registered: number; waitlisted?: number; featured?: boolean };

/**
 * One or two commentators talk in a voice channel, the audience listens and
 * writes in its chat. The channel is the tournament's `commentary_channel`.
 */
export type Commentary = {
  enabled: boolean;
  commentators: string[];
  match?: string | null;
  /** when the current broadcast started */
  on_air_since?: string | null;
  /**
   * when the room closes, while on air on a limited server: the free time
   * (`tournament_commentary_hours`) is per server per day (UTC)
   */
  closes_at?: string | null;
  /** set when the room closed; cleared when it is opened again */
  closed_at?: string | null;
  /** why it closed (with `closed_at`) */
  closed_reason?: CommentaryClosedReason | null;
};

/**
 * Why a commentary room closed: the server's hours for the UTC day are used
 * up, the instance had too many rooms on air, an organiser switched it off,
 * or the tournament is over
 */
export type CommentaryClosedReason = "DailyLimit" | "InstanceBusy" | "Organiser" | "TournamentOver";

/** A table row of GET /<t>/matches `standings` (the difference is score_for − score_against) */
export type StandingRow = { participant: string; played: number; wins: number; losses: number; diff: number };

/** A registration question (id 1–32, label 1–48 characters) */
export type TournamentQuestion = { id: string; label: string; required: boolean };
/** An answer (up to 100 characters) */
export type TournamentAnswer = { question: string; value: string };

/** Captains ban in turn (side a first), then pick as many maps as the series has games; the last map left is the decider */
export type TournamentVeto = { maps: string[]; bans: number };
export type VetoAction = "Ban" | "Pick" | "Decider";
export type VetoStep = { slot?: "a" | "b" | null; action: VetoAction; map: string };

/** A match time one side proposed */
export type MatchProposal = { at: string; slot: "a" | "b" };

/** GET and POST /<t>/mvp */
export type TournamentMvp = { counts: { user: string; votes: number }[]; mine?: string | null; closes_at: string; mvp?: string | null };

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
  /** seen by the captain, organisers and referees */
  answers?: TournamentAnswer[];
  rules_accepted_at?: string | null;
  /** up to 2 substitutes of a team (user ids) */
  substitutes?: string[];
  /**
   * people asked to be a substitute who have not answered yet (they count
   * toward the 2); seen by the team, organisers, referees and the invited
   */
  invited_substitutes?: string[];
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
  veto?: VetoStep[];
  /** league and group play: the agreed time */
  scheduled_at?: string | null;
  proposal?: MatchProposal | null;
  updated_at?: string;
};

export type TournamentLogEntry = { _id: string; tournament: string; actor: string; action: string; target?: string | null; reason?: string | null; at: string };

/** POST /state `{ to }` */
export type StateChange = "open" | "checkin" | "start" | "finish" | "cancel";

/** Fields PATCH can remove (`remove: [...]`) */
export type TournamentField = "GameIcon" | "Prize" | "AnnounceChannel" | "ParticipantRole" | "ChampionRole" | "Groups" | "Commentary" | "Veto" | "RoundDays";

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
  questions?: TournamentQuestion[];
  rules_acceptance?: boolean;
  veto?: TournamentVeto;
  round_days?: number;
  repeat_weekly?: boolean;
  /** PATCH only: fields to remove */
  remove?: TournamentField[];
};

/** GET /discover/tournaments/summary */
export type DiscoverSummary = { starting_today: number; open_registration: number; live_now: number };

/** One tournament someone took part in (GET /users/<user>/tournaments) */
export type ProfileEntry = { tournament: Tournament; participant: Participant; champion: boolean; mvp?: boolean };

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
