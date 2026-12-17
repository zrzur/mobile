/**
 * Server tickets settings (web: settings/server/TicketsSettings.tsx), the
 * pure part: the draft, its checks and the body `PATCH /servers/{id}` takes.
 * The SDK on the phone (2.0.0) does not carry `Server.tickets` yet, so the
 * page reads the server's own answer and sends the field itself.
 */

export type TicketType = { id: string; name: string; staff_roles: string[] };

/**
 * What the server keeps. The phone edits only some of it; everything else
 * (rooms, limits, rules, forms, welcome and designed messages, the bot, a
 * kind's emoji, words, category and form, made on the web) rides along
 * untouched, because a save replaces the whole `tickets` field.
 */
export type TicketsSettings = {
  enabled?: boolean;
  category?: string | null;
  staff_roles?: string[] | null;
  message?: string | null;
  label?: string | null;
  types?: ({ id: string; name: string; staff_roles?: string[] | null } & Record<string, unknown>)[] | null;
} & Record<string, unknown>;

/** The rules (web TicketRules): names, limits, who opens, closing, log, bot */
export type TicketRulesDraft = {
  /** A new ticket's channel name: {number}, {user}, {kind}; empty: ticket-0042 */
  name_format: string;
  /** Open tickets a member may have, 1-5 */
  max_open: number;
  /** New tickets a member may open in an hour, 1-10 */
  per_hour: number;
  /** Only these roles open tickets; none: everyone */
  open_roles: string[];
  /** Where closed tickets move to; empty: they stay */
  closed_category: string;
  /** Where the server notes openings, takings and closings; empty: no log */
  log_channel: string;
  staff_close_only: boolean;
  no_rating: boolean;
  /** The bot connected to tickets; empty: none */
  bot: string;
};

export type TicketsDraft = {
  category: string;
  staff_roles: string[];
  message: string;
  label: string;
  types: TicketType[];
} & TicketRulesDraft;

export const MAX_OPEN = 5;
export const MAX_PER_HOUR = 10;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const count = (value: unknown, fallback: number, max: number) => (typeof value === "number" && value >= 1 ? Math.min(value, max) : fallback);

/** At most five kinds of ticket, and ten roles per list (web and server) */
export const MAX_TYPES = 5;
export const MAX_ROLES = 10;

export function draftOf(tickets: TicketsSettings | undefined | null): TicketsDraft {
  return {
    category: tickets?.category ?? "",
    staff_roles: [...(tickets?.staff_roles ?? [])],
    message: tickets?.message ?? "",
    label: tickets?.label ?? "",
    types: (tickets?.types ?? []).map((type) => ({ id: type.id, name: type.name, staff_roles: [...(type.staff_roles ?? [])] })),
    name_format: text(tickets?.name_format),
    // 0 or none: the server's own defaults, one open and three an hour
    max_open: count(tickets?.max_open, 1, MAX_OPEN),
    per_hour: count(tickets?.per_hour, 3, MAX_PER_HOUR),
    open_roles: Array.isArray(tickets?.open_roles) ? [...(tickets.open_roles as string[])] : [],
    closed_category: text(tickets?.closed_category),
    log_channel: text(tickets?.log_channel),
    staff_close_only: tickets?.staff_close_only === true,
    no_rating: tickets?.no_rating === true,
    bot: text(tickets?.bot),
  };
}

/** A ticket channel's name as the server makes it (backend tickets.rs format_name, web sampleName) */
export function sampleName(format: string, kind: string, user: string) {
  if (!format.trim()) return "ticket-0042";
  const name = format
    .replaceAll("{number}", "0042")
    .replaceAll("{user}", user)
    .replaceAll("{kind}", kind)
    .split(/\s+/)
    .filter(Boolean)
    .join("-")
    .toLowerCase()
    .slice(0, 32);
  return name.replace(/-/g, "") ? name : "ticket-0042";
}

export function sameDraft(a: TicketsDraft, b: TicketsDraft): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Every kind needs a name before saving */
export function typesReady(draft: TicketsDraft): boolean {
  return draft.types.every((type) => type.name.trim().length > 0);
}

/** Add or remove a role; a full list stays as it is */
export function toggleRole(list: string[], id: string): string[] {
  if (list.includes(id)) return list.filter((role) => role !== id);
  return list.length < MAX_ROLES ? [...list, id] : list;
}

/** A new kind's id (the server keeps it; unique within the server) */
export function newTypeId(now = Date.now(), random = Math.random()): string {
  return now.toString(36) + random.toString(36).slice(2, 8);
}

/**
 * The `tickets` field of `PATCH /servers/{id}`. The server replaces the whole
 * field, so what the phone does not edit is sent back as stored (`stored`):
 * without it a save from the phone wiped the settings made on the web.
 * `opened` and `panels` are the server's to keep and are left out.
 */
export function ticketsBody(enabled: boolean, draft: TicketsDraft, stored?: TicketsSettings | null) {
  const { opened: _opened, panels: _panels, types: storedTypes, ...rest } = stored ?? {};
  const before = new Map((storedTypes ?? []).map((type) => [type.id, type]));
  const body: Record<string, unknown> = {
    ...rest,
    enabled,
    category: draft.category || undefined,
    staff_roles: draft.staff_roles,
    message: draft.message.trim() || undefined,
    label: draft.label.trim() || undefined,
    types: draft.types.map((type) => ({ ...(before.get(type.id) ?? {}), id: type.id, name: type.name.trim(), staff_roles: type.staff_roles })),
    name_format: draft.name_format.trim() || undefined,
    max_open: draft.max_open,
    per_hour: draft.per_hour,
    open_roles: draft.open_roles,
    closed_category: draft.closed_category || undefined,
    log_channel: draft.log_channel || undefined,
    staff_close_only: draft.staff_close_only,
    no_rating: draft.no_rating,
    bot: draft.bot || undefined,
  };
  // null from the server means "not set": send nothing rather than null
  for (const key of Object.keys(body)) if (body[key] === null) delete body[key];
  return body;
}
