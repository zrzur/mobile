import type { Client } from "@zrzur/sdk/solid";

/**
 * Whether a server may hold a custom invite link, with its numbers against
 * the rule (web: Server.fetchVanityEligibility and vanityEligibility.ts).
 * The phone's SDK does not carry the route yet, so it is read here.
 */
export type VanityEligibility = {
  eligible: boolean;
  missing?: "Members" | "Activity" | "Both";
  members: number;
  minMembers: number;
  /** messages from members in the last `days` days */
  messages: number;
  minMessages: number;
  /** different members who wrote them */
  authors: number;
  minAuthors: number;
  days: number;
  /** when the current link stops working, if it is counting down */
  linkEndsAt?: Date;
};

type ApiEligibility = {
  eligible: boolean;
  missing?: VanityEligibility["missing"] | null;
  members: number;
  min_members: number;
  messages: number;
  min_messages: number;
  authors: number;
  min_authors: number;
  days: number;
  link_ends_at?: string | null;
};

export function hydrateEligibility(data: ApiEligibility): VanityEligibility {
  return {
    eligible: data.eligible,
    missing: data.missing ?? undefined,
    members: data.members,
    minMembers: data.min_members,
    messages: data.messages,
    minMessages: data.min_messages,
    authors: data.authors,
    minAuthors: data.min_authors,
    days: data.days,
    linkEndsAt: data.link_ends_at ? new Date(data.link_ends_at) : undefined,
  };
}

/** `GET /servers/{id}/vanity/eligibility` (needs Manage Server) */
export async function fetchVanityEligibility(client: Client, serverId: string): Promise<VanityEligibility> {
  const data = await client.api.get(`/servers/${serverId}/vanity/eligibility` as never);
  return hydrateEligibility(data as unknown as ApiEligibility);
}

type NotEligible = {
  type: "VanityNotEligible";
  missing?: string;
  members?: number;
  min_members?: number;
  messages?: number;
  min_messages?: number;
  authors?: number;
  min_authors?: number;
  days?: number;
};

function refusal(err: unknown): NotEligible | undefined {
  if (!err || typeof err !== "object") return undefined;
  const value = err as { type?: unknown; data?: unknown };
  if (value.type === "VanityNotEligible") return value as NotEligible;
  // the SDK's ApiError keeps the body under `data`
  if (value.data && typeof value.data === "object" && (value.data as { type?: unknown }).type === "VanityNotEligible") return value.data as NotEligible;
  return undefined;
}

/** The numbers a refused claim came back with, as an eligibility the panel can show; anything else gives undefined */
export function eligibilityFromError(err: unknown, previous?: VanityEligibility): VanityEligibility | undefined {
  const refused = refusal(err);
  if (!refused) return undefined;
  const missing = refused.missing === "Members" || refused.missing === "Activity" || refused.missing === "Both" ? refused.missing : "Both";
  return {
    eligible: false,
    missing,
    members: refused.members ?? previous?.members ?? 0,
    minMembers: refused.min_members ?? previous?.minMembers ?? 1000,
    messages: refused.messages ?? previous?.messages ?? 0,
    minMessages: refused.min_messages ?? previous?.minMessages ?? 100,
    authors: refused.authors ?? previous?.authors ?? 0,
    minAuthors: refused.min_authors ?? previous?.minAuthors ?? 20,
    days: refused.days ?? previous?.days ?? 30,
    linkEndsAt: previous?.linkEndsAt,
  };
}

/** Members and activity against the rule */
export function needsMet(e: VanityEligibility | undefined): { members: boolean; activity: boolean } {
  return {
    members: !!e && e.members >= e.minMembers,
    activity: !!e && e.messages >= e.minMessages && e.authors >= e.minAuthors,
  };
}
