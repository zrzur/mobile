/**
 * The pure parts of applications (proposal 0011): reading the API's shapes,
 * the questions of a form as an editable list (they are stored as a
 * `Modal`, the bots' and ticket forms' model), who may apply now and why
 * not, votes, and the limits a server's level allows (proposal 0007).
 * Nothing here draws or asks the network, so all of it is unit-tested.
 */
import type { ComponentBlock, Modal } from "@/chat/interactions/types";
import { lockedByLevel, type ServerPerks } from "@/ui/server/perks";

import type { Application, ApplicationForm, ApplicationsSettings, ApplicationStatus, FormChanges } from "./types";

// ----- limits (proposal 0011 "Limits"; the numbers come from the server's perks) -----

export type AppLimitKey = "application_forms" | "application_questions" | "application_roles";

/** The contract's own maximums (Level 3): the perks may only lower them */
export const MOST: Record<AppLimitKey, number> = { application_forms: 20, application_questions: 25, application_roles: 10 };

/** Text and number bounds of the contract (backend validation) */
export const BOUNDS = {
  title: 64,
  description: 1000,
  label: 45,
  /** the panel button's words (default "Apply") */
  panelLabel: 40,
  hint: 100,
  option: 100,
  options: { min: 2, max: 10 },
  reason: 500,
  note: 500,
  cooldown: { min: 0, max: 90 },
  pending: { min: 1, max: 1000, default: 50 },
  age: { min: 0, max: 3650 },
  reviewerRoles: 10,
  text: 4000,
} as const;

type Perks = ServerPerks | null | undefined;
const perkRecord = (p: Perks) => (p ?? {}) as Record<string, unknown>;

/** A number limit: the perk, else the contract's maximum */
export function appLimit(p: Perks, key: AppLimitKey): number {
  const v = perkRecord(p)[key];
  return typeof v === "number" && v >= 0 ? Math.min(v, MOST[key]) : MOST[key];
}

/** Reviewer votes and private notes (Level 3): missing means allowed (the server refuses if not) */
export function votesAllowed(p: Perks): boolean {
  const v = perkRecord(p).application_votes;
  return typeof v === "boolean" ? v : true;
}

/** Show the Level 3 hint where the server's level keeps a limit lower than the most there is */
export function limitHinted(p: Perks, key: AppLimitKey): boolean {
  return lockedByLevel(p) && appLimit(p, key) < MOST[key];
}

// ----- reading the API's shapes ---------------------------------------------

const rec = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** A form as the API sends it, with every list present */
export function readForm(raw: unknown): ApplicationForm | undefined {
  const o = rec(raw);
  if (!o || !str(o._id)) return undefined;
  const modal = rec(o.form);
  return {
    ...(o as unknown as ApplicationForm),
    title: str(o.title) ?? "",
    form: { custom_id: str(modal?.custom_id) ?? "za:form", title: str(modal?.title) ?? str(o.title) ?? "", components: (Array.isArray(modal?.components) ? modal.components : []) as ComponentBlock[] },
    roles_on_accept: strings(o.roles_on_accept),
    reviewer_roles: strings(o.reviewer_roles),
    open: o.open === true,
    max_pending: typeof o.max_pending === "number" ? o.max_pending : BOUNDS.pending.default,
  };
}

const STATUSES: ApplicationStatus[] = ["Pending", "Accepted", "Refused", "Withdrawn"];

/** The status as a name ("Pending", or `{ type: "Pending" }`) */
export function readStatus(raw: unknown): ApplicationStatus {
  const name = typeof raw === "string" ? raw : str(rec(raw)?.type);
  return STATUSES.includes(name as ApplicationStatus) ? (name as ApplicationStatus) : "Pending";
}

/** An application as the API sends it */
export function readApplication(raw: unknown): Application | undefined {
  const o = rec(raw);
  if (!o || !str(o._id) || !str(o.server)) return undefined;
  return {
    ...(o as unknown as Application),
    title: str(o.title) ?? "",
    status: readStatus(o.status),
    answers: (Array.isArray(o.answers) ? o.answers : [])
      .map(rec)
      .filter((a): a is Record<string, unknown> => !!a && typeof a.question === "string")
      .map((a) => ({ question: a.question as string, label: str(a.label) ?? "", value: str(a.value) ?? "" })),
  };
}

/** The server's settings, or null when they were never set (so off) */
export function readSettings(raw: unknown): ApplicationsSettings | null {
  const o = rec(raw);
  if (!o) return null;
  const log = str(o.log_channel);
  return { enabled: o.enabled === true, reviewer_roles: strings(o.reviewer_roles), ...(log ? { log_channel: log } : {}) };
}

// ----- the questions as an editable list ---------------------------------------

/**
 * One question in the editor. Kinds, as the form model has them: a short or
 * a long text, one choice (radio buttons), several choices (check boxes),
 * and a single check box to confirm something ("I have read the rules").
 */
export type QuestionKind = "short" | "paragraph" | "one" | "many" | "confirm";

export type QuestionDraft = {
  id: string;
  /** `kept`: a block the phone does not edit (a menu, a text line made on the web), saved as it was */
  kind: QuestionKind | "kept";
  /** the block of a `kept` question */
  block?: ComponentBlock;
  label: string;
  /** a line under the label */
  hint: string;
  required: boolean;
  /** the choices of `one` and `many` */
  options: string[];
};

export const newQuestionId = (seed: number = Date.now(), salt: number = Math.random()) => `q${seed.toString(36)}${Math.floor(salt * 1e6).toString(36)}`;

export function blankQuestion(kind: QuestionKind, id: string = newQuestionId()): QuestionDraft {
  return { id, kind, label: "", hint: "", required: kind !== "confirm", options: kind === "one" || kind === "many" ? ["", ""] : [] };
}

/** A form's questions as the editor's list (text lines and unknown fields are left out) */
export function questionsOf(modal: Modal | undefined): QuestionDraft[] {
  const out: QuestionDraft[] = [];
  (modal?.components ?? []).forEach((block, index) => {
    const kept = (label: string, id: string) => out.push({ id, kind: "kept", block, label, hint: "", required: false, options: [] });
    if (block?.type === "Text") return kept(block.content, `text-${index}`);
    if (block?.type !== "Field") return kept("", `block-${index}`);
    const c = block.component;
    const base = { label: block.label ?? "", hint: block.description ?? "" };
    switch (c?.type) {
      case "TextInput":
        out.push({ id: c.custom_id, kind: c.style === "Paragraph" ? "paragraph" : "short", ...base, required: c.required ?? true, options: [] });
        break;
      case "RadioGroup":
        out.push({ id: c.custom_id, kind: "one", ...base, required: c.required ?? true, options: c.options.map((o) => o.label) });
        break;
      case "CheckboxGroup":
        out.push({ id: c.custom_id, kind: "many", ...base, required: (c.min_values ?? ((c.required ?? true) ? 1 : 0)) > 0, options: c.options.map((o) => o.label) });
        break;
      case "Checkbox":
        out.push({ id: c.custom_id, kind: "confirm", ...base, required: false, options: [] });
        break;
      default:
        kept(block.label ?? "", (c as { custom_id?: string })?.custom_id ?? `block-${index}`);
    }
  });
  return out;
}

/** The questions that count against `application_questions` (fields; text lines do not count) */
export const fieldCount = (questions: QuestionDraft[]) => questions.filter((q) => q.kind !== "kept" || q.block?.type === "Field").length;

/** The number of questions a form asks (what `application_questions` counts) */
export const questionCount = (modal: Modal | undefined) => (modal?.components ?? []).filter((b) => b?.type === "Field").length;

/** The editor's list as the form model the API stores */
export function modalOf(title: string, questions: QuestionDraft[]): Modal {
  return {
    custom_id: "za:form",
    // the server sets the form model's title to the form's, at most 45 characters
    title: title.trim().slice(0, BOUNDS.label),
    components: questions.map((q): ComponentBlock => {
      if (q.kind === "kept" && q.block) return q.block;
      const options = q.options.map((label, i) => ({ label: label.trim(), value: `o${i + 1}` }));
      const component =
        q.kind === "short" || q.kind === "paragraph"
          ? { type: "TextInput" as const, custom_id: q.id, style: q.kind === "paragraph" ? ("Paragraph" as const) : ("Short" as const), required: q.required, max_length: q.kind === "paragraph" ? BOUNDS.text : 400 }
          : q.kind === "one"
            ? { type: "RadioGroup" as const, custom_id: q.id, options, required: q.required }
            : q.kind === "many"
              ? { type: "CheckboxGroup" as const, custom_id: q.id, options, required: q.required, min_values: q.required ? 1 : 0, max_values: options.length }
              : { type: "Checkbox" as const, custom_id: q.id, default: false };
      return { type: "Field", label: q.label.trim(), ...(q.hint.trim() ? { description: q.hint.trim() } : {}), component };
    }),
  };
}

export type QuestionProblem = "label" | "options" | "option" | "duplicate";

/** What keeps a question from being saved */
export function questionProblem(q: QuestionDraft): QuestionProblem | undefined {
  if (q.kind === "kept") return undefined;
  if (!q.label.trim()) return "label";
  if (q.kind === "one" || q.kind === "many") {
    const filled = q.options.map((o) => o.trim());
    if (filled.length < BOUNDS.options.min) return "options";
    if (filled.some((o) => !o)) return "option";
    if (new Set(filled.map((o) => o.toLocaleLowerCase())).size !== filled.length) return "duplicate";
  }
  return undefined;
}

/** Move one item of a list up (-1) or down (+1) */
export function moveItem<T>(list: T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

// ----- the form editor's draft ---------------------------------------------------

export type FormDraft = {
  title: string;
  description: string;
  questions: QuestionDraft[];
  roles_on_accept: string[];
  reviewer_roles: string[];
  min_account_age_days: string;
  min_member_days: string;
  roles_any: string[];
  cooldown_days: string;
  max_pending: string;
  open: boolean;
};

export function formDraft(form?: ApplicationForm): FormDraft {
  return {
    title: form?.title ?? "",
    description: form?.description ?? "",
    questions: questionsOf(form?.form),
    roles_on_accept: form?.roles_on_accept ?? [],
    reviewer_roles: form?.reviewer_roles ?? [],
    min_account_age_days: String(form?.requirements?.min_account_age_days ?? 0),
    min_member_days: String(form?.requirements?.min_member_days ?? 0),
    roles_any: form?.requirements?.roles_any ?? [],
    cooldown_days: String(form?.cooldown_days ?? 0),
    max_pending: String(form?.max_pending ?? BOUNDS.pending.default),
    open: form?.open ?? true,
  };
}

/** A whole number typed in any digits (Arabic-Indic too), or undefined */
export function wholeNumber(text: string): number | undefined {
  const western = text
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  return /^\d{1,7}$/.test(western) ? Number(western) : undefined;
}

export type DraftProblem =
  | { kind: "title" }
  | { kind: "questions" }
  | { kind: "tooManyQuestions"; max: number }
  | { kind: "question"; index: number; problem: QuestionProblem }
  | { kind: "tooManyRoles"; max: number }
  | { kind: "number"; field: "min_account_age_days" | "min_member_days" | "cooldown_days" | "max_pending"; min: number; max: number };

/** The first thing that keeps a draft from being saved, within the server's limits */
export function draftProblem(d: FormDraft, limits: { questions: number; roles: number }): DraftProblem | undefined {
  if (!d.title.trim()) return { kind: "title" };
  if (!fieldCount(d.questions)) return { kind: "questions" };
  if (fieldCount(d.questions) > limits.questions) return { kind: "tooManyQuestions", max: limits.questions };
  for (let i = 0; i < d.questions.length; i++) {
    const problem = questionProblem(d.questions[i]);
    if (problem) return { kind: "question", index: i, problem };
  }
  if (d.roles_on_accept.length > limits.roles) return { kind: "tooManyRoles", max: limits.roles };
  const ranges = [
    ["min_account_age_days", BOUNDS.age],
    ["min_member_days", BOUNDS.age],
    ["cooldown_days", BOUNDS.cooldown],
    ["max_pending", BOUNDS.pending],
  ] as const;
  for (const [field, range] of ranges) {
    const n = wholeNumber(d[field]);
    if (n === undefined || n < range.min || n > range.max) return { kind: "number", field, min: range.min, max: range.max };
  }
  return undefined;
}

/** The body to create or change a form (after `draftProblem` found nothing) */
export function formBody(d: FormDraft): FormChanges {
  return {
    title: d.title.trim(),
    description: d.description.trim(),
    form: modalOf(d.title, d.questions),
    roles_on_accept: d.roles_on_accept,
    reviewer_roles: d.reviewer_roles,
    requirements: { min_account_age_days: wholeNumber(d.min_account_age_days) ?? 0, min_member_days: wholeNumber(d.min_member_days) ?? 0, roles_any: d.roles_any },
    cooldown_days: wholeNumber(d.cooldown_days) ?? 0,
    max_pending: wholeNumber(d.max_pending) ?? BOUNDS.pending.default,
    open: d.open,
  };
}

/** The draft as an applicant will see it (the editor's preview); nothing here is saved */
export function previewForm(server: string, d: FormDraft, form?: ApplicationForm): ApplicationForm {
  const body = formBody(d);
  return {
    _id: form?._id ?? "preview",
    server,
    title: body.title ?? "",
    description: body.description || undefined,
    form: body.form ?? modalOf(d.title, d.questions),
    requirements: body.requirements,
    cooldown_days: body.cooldown_days,
    max_pending: body.max_pending ?? BOUNDS.pending.default,
    open: true,
    created_at: form?.created_at ?? "",
    updated_at: form?.updated_at ?? "",
  };
}

export const sameDraft = (a: FormDraft, b: FormDraft) => JSON.stringify(a) === JSON.stringify(b);

// ----- who and when ---------------------------------------------------------

const DAY = 86_400_000;

export type Blocker =
  | { kind: "closed" }
  | { kind: "pending" }
  | { kind: "cooldown"; until: number }
  | { kind: "accountAge"; days: number }
  | { kind: "memberAge"; days: number }
  | { kind: "roles"; roles: string[] };

/**
 * Why someone may not apply to a form now, as far as the phone can tell
 * (the server checks again and has the last word): closed, a pending
 * application already there, the cooldown after a refusal, too new an
 * account or membership, or a missing role.
 */
export function blockers(form: ApplicationForm, me: { accountCreated?: number; joinedAt?: number; roles: string[] }, mine: Application[], now: number): Blocker[] {
  const out: Blocker[] = [];
  if (!form.open) out.push({ kind: "closed" });
  const own = mine.filter((a) => a.form === form._id);
  if (own.some((a) => a.status === "Pending")) out.push({ kind: "pending" });
  const cooldown = form.cooldown_days ?? 0;
  if (cooldown > 0) {
    const refused = own
      .filter((a) => a.status === "Refused")
      .map((a) => Date.parse(a.decided_at ?? a.created_at ?? ""))
      .filter(Number.isFinite);
    const last = refused.length ? Math.max(...refused) : undefined;
    if (last !== undefined && last + cooldown * DAY > now) out.push({ kind: "cooldown", until: last + cooldown * DAY });
  }
  const req = form.requirements ?? {};
  if (req.min_account_age_days && me.accountCreated !== undefined && now - me.accountCreated < req.min_account_age_days * DAY) out.push({ kind: "accountAge", days: req.min_account_age_days });
  if (req.min_member_days && me.joinedAt !== undefined && now - me.joinedAt < req.min_member_days * DAY) out.push({ kind: "memberAge", days: req.min_member_days });
  if (req.roles_any?.length && !req.roles_any.some((r) => me.roles.includes(r))) out.push({ kind: "roles", roles: req.roles_any });
  return out;
}

/** Whole days between two times (an applicant's account and membership age) */
export const daysBetween = (from: number, to: number) => Math.max(0, Math.floor((to - from) / DAY));

/** The time an id was made (ULID: the first ten characters) */
export function ulidTime(id: string): number | undefined {
  const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  if (id.length < 10) return undefined;
  let time = 0;
  for (const ch of id.slice(0, 10).toUpperCase()) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return undefined;
    time = time * 32 + v;
  }
  return time;
}

/** Votes counted: yes, no and mine */
export function tally(votes: Application["votes"], me: string | undefined) {
  const list = votes ?? [];
  return { yes: list.filter((v) => v.vote === "Yes").length, no: list.filter((v) => v.vote === "No").length, mine: list.find((v) => v.user === me)?.vote };
}

/** Newest first, by creation time then id */
export function newestFirst<T extends { _id: string; created_at?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "") || b._id.localeCompare(a._id));
}

/** Oldest first, as the review list pages (`after` = the last id) */
export function oldestFirst<T extends { _id: string; created_at?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "") || a._id.localeCompare(b._id));
}

/** The form a panel button opens (`za:apply:<form id>`), or undefined */
export function applyButtonForm(customId: string | undefined): string | undefined {
  const prefix = "za:apply:";
  return customId?.startsWith(prefix) && customId.length > prefix.length ? customId.slice(prefix.length) : undefined;
}

/** The forms a member can open now, in the order they were made */
export const openForms = (forms: ApplicationForm[]) => forms.filter((f) => f.open);
