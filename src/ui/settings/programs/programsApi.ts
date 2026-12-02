/**
 * Badge programs people apply for (web: settings/user/badges/programsApi.ts):
 * Zrzur Partner, Verified Server, Verified Bot Developer and Content
 * Creator. The SDK pin does not carry these routes yet, so they are typed
 * here from the backend contract (`/badges/programs/*`,
 * `/badges/applications/*`). Applying is open only while the server reports
 * `badge_applications` (off by default). Nothing here draws anything.
 */
import type { Client } from "@zrzur/sdk/solid";

export type ProgramId = "partner" | "verified_server" | "verified_bot" | "content_creator";

/** The badge each program leads to, as the catalogue names it */
export const PROGRAM_BADGE: Record<ProgramId, string> = {
  partner: "partner",
  // the server's mark: Verified Server Owner is cancelled (owner, 2026-11-24)
  verified_server: "server_verified",
  verified_bot: "verified_bot_developer",
  content_creator: "content_creator",
};

/** Whether this server lets people apply from the app (`GET /` features) */
export function applicationsOpen(client: Pick<Client, "configuration"> | undefined): boolean {
  const features = client?.configuration?.features as { badge_applications?: boolean } | undefined;
  return features?.badge_applications === true;
}

/** Whether server settings shows the Verified Server section: the owner only, while applications are open */
export function showsVerifiedServer(owner: boolean, open: boolean): boolean {
  return open && owner;
}

/** Content Creator: platforms, named in plain text (never a logo) */
export const CREATOR_PLATFORMS = ["youtube", "tiktok", "twitch", "instagram", "x", "kick", "facebook", "other"] as const;
export type CreatorPlatform = (typeof CREATOR_PLATFORMS)[number];

/** Content Creator: kinds of content (a genre is never a reason to refuse) */
export const CREATOR_CATEGORIES = ["education", "technology", "gaming", "livestream", "tutorials", "creative", "comedy", "art", "film", "commentary", "other"] as const;
export type CreatorCategory = (typeof CREATOR_CATEGORIES)[number];

/** Content Creator: the one channel or profile an application is about */
export type CreatorChannel = {
  platform: CreatorPlatform;
  platform_name?: string;
  url: string;
  category: CreatorCategory;
  works: string[];
  schedule?: string;
};

/** The program behind a badge, if people apply for it */
export function programOf(badge: string): ProgramId | undefined {
  return (Object.keys(PROGRAM_BADGE) as ProgramId[]).find((program) => PROGRAM_BADGE[program] === badge);
}

export type ProgramCheck = {
  code: string;
  /** missing: a person checks it */
  met?: boolean;
  value?: number;
  needed?: number;
};

export type ProgramEligibility = {
  program: ProgramId;
  target_id: string;
  checks: ProgramCheck[];
  can_apply: boolean;
  blocked?: string;
  blocked_until?: number;
};

export type ProgramTarget = { id: string; name: string; kind: "server" | "bot" };

export type ApplicationStatus = "Draft" | "Submitted" | "InReview" | "MoreInfo" | "Approved" | "Refused" | "Withdrawn" | "Ended";

export type BadgeApplication = {
  _id: string;
  program: ProgramId;
  target_id: string;
  target_name?: string;
  status: ApplicationStatus;
  exception: boolean;
  statement: string;
  links: string[];
  authorized: boolean;
  ownership?: {
    method: "dns" | "website" | "profile";
    domain: string;
    record_name: string;
    file_url: string;
    expires_at: number;
    verified_at?: number;
  };
  creator?: CreatorChannel;
  checks: ProgramCheck[];
  created_at: number;
  submitted_at?: number;
  decided_at?: number;
  reasons: string[];
  note?: string;
  reapply_after?: number;
  appeal_until?: number;
  appeal?: { status: "Open" | "Upheld" | "Rejected"; created_at: number; decided_at?: number; reasons: string[]; note?: string };
  next_review_at?: number;
  improve_until?: number;
  ended_at?: number;
  end_reason?: string;
  evidence: { _id: string; kind: "link" | "note"; text: string; created_at: number }[];
};

type RawApi = {
  get(path: string, params?: object): Promise<unknown>;
  post(path: string, body?: object): Promise<unknown>;
  patch(path: string, body?: object): Promise<unknown>;
};

const raw = (client: Client) => client.api as unknown as RawApi;

export const programsApi = {
  targets: (client: Client) => raw(client).get("/badges/programs/targets") as Promise<ProgramTarget[]>,
  eligibility: (client: Client, program: ProgramId, target: string, exception = false) =>
    raw(client).get(`/badges/programs/${program}/eligibility`, { target, ...(exception ? { exception: true } : {}) }) as Promise<ProgramEligibility>,
  mine: (client: Client) => raw(client).get("/badges/applications/@me") as Promise<BadgeApplication[]>,
  create: (
    client: Client,
    body: { program: ProgramId; target_id: string; exception?: boolean; statement?: string; links?: string[]; authorized?: boolean; creator?: CreatorChannel },
  ) => raw(client).post("/badges/applications", body) as Promise<BadgeApplication>,
  edit: (client: Client, id: string, body: { statement?: string; links?: string[]; authorized?: boolean; creator?: CreatorChannel }) =>
    raw(client).patch(`/badges/applications/${id}`, body) as Promise<BadgeApplication>,
  addEvidence: (client: Client, id: string, kind: "link" | "note", text: string) =>
    raw(client).post(`/badges/applications/${id}/evidence`, { kind, text }) as Promise<BadgeApplication>,
  challenge: (client: Client, id: string, method: "dns" | "website" | "profile", domain: string) =>
    raw(client).post(`/badges/applications/${id}/ownership`, { method, domain }) as Promise<{ application: BadgeApplication; value: string }>,
  verifyOwnership: (client: Client, id: string) => raw(client).post(`/badges/applications/${id}/ownership/verify`) as Promise<BadgeApplication>,
  submit: (client: Client, id: string) => raw(client).post(`/badges/applications/${id}/submit`) as Promise<BadgeApplication>,
  withdraw: (client: Client, id: string) => raw(client).post(`/badges/applications/${id}/withdraw`) as Promise<BadgeApplication>,
  appeal: (client: Client, id: string, text: string) => raw(client).post(`/badges/applications/${id}/appeal`, { text }) as Promise<BadgeApplication>,
};

/** The code of a `FailedValidation` answer from these routes, if any (the SDK's ApiError carries the body's fields) */
export function failureCode(failure: unknown): string | undefined {
  let error = failure as { type?: unknown; error?: unknown } | string | undefined;
  if (typeof error === "string") {
    try {
      error = JSON.parse(error) as { type?: unknown; error?: unknown };
    } catch {
      return undefined;
    }
  }
  return error?.type === "FailedValidation" && typeof error.error === "string" ? error.error : undefined;
}

/** Statuses after which a server can be put forward again */
export const CLOSED_STATUSES: ReadonlySet<ApplicationStatus> = new Set<ApplicationStatus>(["Withdrawn", "Refused", "Ended"]);

/** Statuses the applicant can still withdraw */
export const OPEN_STATUSES: readonly ApplicationStatus[] = ["Draft", "Submitted", "InReview", "MoreInfo"];

/** A draft, or one the team asked more of: the applicant can still change it */
export const editableStatus = (status: ApplicationStatus | undefined) => !status || status === "Draft" || status === "MoreInfo";

/** A refusal can be appealed once, within its window */
export function canAppeal(application: BadgeApplication, now = Date.now()): boolean {
  return application.status === "Refused" && !application.appeal && !!application.appeal_until && application.appeal_until > now;
}

/** Links typed one per line (or separated by spaces), without empty ones */
export function splitLines(text: string): string[] {
  return text
    .split(/\s+/)
    .map((link) => link.trim())
    .filter(Boolean);
}

/** Content Creator: the channel from the form, when platform and kind are chosen */
export function channelFrom(form: { platform: CreatorPlatform | ""; platformName: string; url: string; category: CreatorCategory | ""; works: string; schedule: string }): CreatorChannel | undefined {
  if (!form.platform || !form.category) return undefined;
  return {
    platform: form.platform,
    platform_name: form.platform === "other" ? form.platformName.trim() : undefined,
    url: form.url.trim(),
    category: form.category,
    works: splitLines(form.works),
    schedule: form.schedule.trim() || undefined,
  };
}

/** Content Creator: enough to send (the server checks it again) */
export function channelReady(channel: CreatorChannel | undefined, hasCode: boolean): boolean {
  return !!channel && channel.url.length > 0 && (channel.works.length >= 5 || !!channel.schedule) && hasCode;
}
