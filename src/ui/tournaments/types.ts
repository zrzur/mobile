/**
 * Zrzur Tournaments as the API sends them (docs/proposals/0006-tournaments.md,
 * "Data" and "API"). The SDK on npm (2.2.0) has no tournament types yet:
 * they live here until it does. Field names and enum spellings follow the
 * proposal exactly.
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
  created_at: string;
  updated_at?: string;
  /** the commentary room (proposal 0006, "Commentary room") */
  commentary?: Commentary | null;
  /** Discover lists may add the server's name and icon */
  server_name?: string;
  server_icon?: TournamentFile | null;
  /** lists may count the registered participants */
  participant_count?: number;
};

/**
 * One or two commentators talk in a voice channel, the audience listens and
 * writes in its chat. `channel` is the voice channel once Zrzur made it
 * (the proposal does not name the field yet; read as sent).
 */
export type Commentary = { enabled: boolean; commentators: string[]; match?: string | null; channel?: string | null };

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
  waitlist_at?: string | null;
  seed?: number | null;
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
  text_channel?: string | null;
  voice_channel?: string | null;
  stream_url?: string | null;
  updated_at?: string;
};

export type TournamentLogEntry = { _id: string; tournament: string; actor: string; action: string; target?: string | null; reason?: string | null; at: string };

/** POST /state `{ to }` */
export type StateChange = "open" | "checkin" | "start" | "finish" | "cancel";

/** What POST and PATCH take: every field of the contract a person sets */
export type TournamentChanges = {
  name?: string;
  game?: { name: string; icon?: string };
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
  announce_channel?: string | null;
  participant_role?: string | null;
  champion_role?: string | null;
  no_show_minutes?: number;
  commentary?: { enabled: boolean; commentators: string[] };
};

/** GET /discover/tournaments/summary */
export type DiscoverSummary = { starting_today: number; open_registration: number; live_now: number };

/** One line of GET /users/<user>/tournaments */
export type ProfileEntry = {
  tournament: Pick<Tournament, "_id" | "server" | "name" | "game" | "status" | "starts_at" | "format"> & Partial<Tournament>;
  participant?: Partial<Participant> | null;
  /** final place, when the server works it out */
  placement?: number | null;
};

/** A trophy: a tournament the person (or their team) won */
export type ProfileTrophy = {
  tournament: string;
  name: string;
  game?: string;
  server?: string;
  won_at?: string;
  team?: string | null;
};

export type ProfileTournaments = { entries: ProfileEntry[]; trophies: ProfileTrophy[] };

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
