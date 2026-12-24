/**
 * Teams (proposal 0008; backend contract in the teams branch): a team of
 * players across servers, with a short tag shown beside its members' names.
 */
export type TeamRole = "Captain" | "CoCaptain" | "Member";
export type TeamRequestKind = "Invite" | "Application";
export type TeamRequestStatus = "Pending" | "Accepted" | "Refused" | "Withdrawn";

export type TeamFile = { _id: string; tag?: string; content_type?: string } | string;

export type TeamPerks = {
  plus?: boolean;
  team_members?: number;
  team_cocaptains?: number;
  team_banner?: boolean;
  team_animated_logo?: boolean;
  /** The largest logo in bytes (0 = only the upload limit) */
  team_logo_size?: number;
  team_questions?: number;
  team_featured?: boolean;
  teams_per_user?: number;
};

export type TeamRecord = {
  tournaments: number;
  wins: number;
  matches_won: number;
  matches_lost: number;
};

export type TeamTrophy = {
  tournament: string;
  server: string;
  placed: number;
  at?: string | number;
  /** the tournament's name, when the server sends it */
  name?: string;
  tournament_name?: string;
  server_name?: string;
};

export type Team = {
  _id: string;
  name: string;
  tag: string;
  logo?: TeamFile | null;
  banner?: TeamFile | null;
  tag_colour?: string | null;
  description?: string | null;
  games: string[];
  region?: string | null;
  languages: string[];
  captain: string;
  recruiting: { open: boolean; games: string[]; note?: string | null; questions: string[] };
  record: TeamRecord;
  trophies: TeamTrophy[];
  member_count?: number;
  /** the team chat (a group): only members get it */
  chat?: string | null;
  featured?: boolean;
  perks?: TeamPerks;
  created_at?: string | number;
};

export type TeamMember = { team: string; user: string; role: TeamRole; joined_at?: string | number };

export type TeamRequest = {
  _id: string;
  team: string;
  user: string;
  kind: TeamRequestKind;
  by: string;
  message?: string | null;
  answers: string[];
  status: TeamRequestStatus;
  reason?: string | null;
  created_at?: string | number;
  expires_at?: string | number;
};

/** A user as the team routes send it (only what the screens read) */
export type TeamUser = { _id: string; username?: string; display_name?: string | null; avatar?: TeamFile | null };

/** The draft of a new team */
export type TeamDraft = {
  name: string;
  tag: string;
  description: string;
  games: string[];
  region?: string;
  languages: string[];
};

export type TeamDraftProblem = "name" | "tag" | "description" | "games";

/** A picture picked from the library, or "remove" to clear the one there */
export type PickedPicture = { uri: string; name: string; type: string; size?: number } | "remove";

/** The edit form's looks and recruiting */
export type TeamLookDraft = {
  logo?: PickedPicture;
  banner?: PickedPicture;
  tagColour: string;
  open: boolean;
  note: string;
  questions: string[];
};
