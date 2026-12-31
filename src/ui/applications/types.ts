/**
 * Applications (proposal 0011, "التقديمات"): forms a server opens for people
 * to apply (staff, a team, a partner programme, verification), and the
 * applications reviewers accept or refuse. The installed SDK does not know
 * these objects, so the API's own shapes (backend models
 * `server_applications.rs`) are kept here.
 *
 * A form's questions are a `Modal`, the same form model bots and ticket
 * forms use (short and long text, choices, menus, a check box), so the
 * phone fills them in with the same sheet (chat/interactions).
 */
import type { Modal } from "@/chat/interactions/types";

export type ApplicationRequirements = {
  /** the account is at least this many days old (0–3650) */
  min_account_age_days?: number;
  /** a member for at least this many days (0–3650) */
  min_member_days?: number;
  /** holds one of these roles; none: anyone */
  roles_any?: string[];
};

export type ApplicationForm = {
  _id: string;
  server: string;
  /** 1–64 characters */
  title: string;
  /** what the form is for, its rules (up to 1000 characters) */
  description?: string;
  /** the questions */
  form: Modal;
  roles_on_accept?: string[];
  /** none: the server's reviewer roles */
  reviewer_roles?: string[];
  requirements?: ApplicationRequirements;
  /** days a refused person waits before applying again (0–90) */
  cooldown_days?: number;
  /** pending applications the form holds at once (1–1000) */
  max_pending: number;
  open: boolean;
  /** the message people apply from */
  panel?: { channel: string; message: string };
  created_at: string;
  updated_at: string;
};

export type ApplicationStatus = "Pending" | "Accepted" | "Refused" | "Withdrawn";

/** One answer, as it was shown when the person applied */
export type ApplicationAnswer = {
  /** the form field's custom id */
  question: string;
  /** the field's label when the person applied */
  label: string;
  /** the answer as shown: text, choices by their labels, mentions */
  value: string;
};

export type ApplicationVote = { user: string; vote: "Yes" | "No"; at: string };

export type ApplicationNote = { user: string; text: string; at: string };

export type Application = {
  _id: string;
  form: string;
  server: string;
  /** the person who applied */
  user: string;
  /** the form's title when they applied */
  title: string;
  answers: ApplicationAnswer[];
  status: ApplicationStatus;
  /** reviewers only */
  decided_by?: string;
  /** why it was accepted or refused, as the reviewer wrote it */
  reason?: string;
  /** reviewers only */
  votes?: ApplicationVote[];
  /** reviewers only */
  notes?: ApplicationNote[];
  created_at: string;
  decided_at?: string;
};

/** A server's applications settings (`PATCH /servers/<id>`, field `applications`) */
export type ApplicationsSettings = {
  enabled: boolean;
  /** roles that review every form naming no reviewer roles of its own */
  reviewer_roles?: string[];
  /** text channel told about new and decided applications */
  log_channel?: string;
};

/** The forms of a server as one person sees them (GET /forms) */
export type FormList = {
  forms: ApplicationForm[];
  /** may change the forms (Manage server) */
  manager: boolean;
  /** forms whose applications this person reviews */
  reviews: string[];
};

/** An applicant as a list or a view carries them (only the fields read here) */
export type Applicant = {
  user?: { _id: string; username?: string; display_name?: string; avatar?: { _id: string } | null };
  member?: { _id: { server: string; user: string }; joined_at?: string; roles?: string[]; nickname?: string };
};

/** The body of a new or changed form */
export type FormChanges = {
  title?: string;
  /** an empty text removes it */
  description?: string;
  form?: Modal;
  roles_on_accept?: string[];
  reviewer_roles?: string[];
  requirements?: ApplicationRequirements;
  cooldown_days?: number;
  max_pending?: number;
  open?: boolean;
};
