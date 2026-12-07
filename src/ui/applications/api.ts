/**
 * The application routes (proposal 0011, "API"). The SDK's API drops query
 * parameters of routes missing from its route table, so the requests are
 * built here with the same base address and session headers (as
 * tournaments and Discover do). Every answer is kept in the store; a
 * failure throws the server's error body, which `describeError` reads like
 * any other.
 */
import { ApiError } from "@zrzur/sdk";
import type { Client } from "@zrzur/sdk/solid";

import { queryString } from "@/ui/discover/logic";

import { readSettings } from "./logic";
import type { ModalFieldValue } from "@/chat/interactions/types";

import { forgetApplication, forgetForm, getApplication, keepAccess, keepApplicants, keepApplication, keepApplications, keepForm, keepPending, keepServerForms, keepSettings } from "./store";
import type { Application, ApplicationForm, ApplicationsSettings, ApplicationStatus, FormChanges } from "./types";

type RawApi = { baseURL: string; config: { headers?: Record<string, string> } };
type Query = Record<string, string | number | boolean | undefined>;
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export async function request<T>(client: Client, method: Method, path: string, query: Query = {}, body?: unknown): Promise<T> {
  const api = client.api as unknown as RawApi;
  const response = await fetch(`${api.baseURL}${path}${queryString(query as never)}`, {
    method,
    headers: { ...(api.config.headers ?? {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      // not JSON: the plain text stays the error
    }
    // the SDK's own error, so describeError reads the server's type and body like any other
    const body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : { type: response.status === 404 ? "NotFound" : "Unknown", error: text };
    const retry = Number(response.headers?.get?.("retry-after"));
    throw new ApiError(response.status, method, path, body, Number.isFinite(retry) && retry > 0 ? retry * 1000 : undefined);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

/** A list answer: the array itself, or `{ <name>: [...] }` */
function listOf(answer: unknown, name: string): unknown[] {
  if (Array.isArray(answer)) return answer;
  const inner = answer && typeof answer === "object" ? (answer as Record<string, unknown>)[name] : undefined;
  return Array.isArray(inner) ? inner : [];
}

/** One object answer: itself, or `{ <name>: {...} }` */
function oneOf(answer: unknown, name: string): unknown {
  if (!answer || typeof answer !== "object") return undefined;
  if (typeof (answer as { _id?: unknown })._id === "string") return answer;
  const inner = (answer as Record<string, unknown>)[name];
  return inner && typeof inner === "object" && typeof (inner as { _id?: unknown })._id === "string" ? inner : undefined;
}

// `member_applications`: `/servers/<id>/applications` is the bot platform's
// installed apps (settings/server/Apps.tsx), a different feature
const base = (server: string) => `/servers/${encodeURIComponent(server)}/member_applications`;
const formPath = (server: string, form: string) => `${base(server)}/forms/${encodeURIComponent(form)}`;
const appPath = (server: string, id: string) => `${base(server)}/${encodeURIComponent(id)}`;

/**
 * Keep what an answer about one application carries: the application (as
 * itself, or an ApplicationView `{ application, user, member, reviewer }`)
 * and its applicant. Returns the application and whether you review it.
 */
function keepView(answer: unknown): { application?: Application; reviewer?: boolean } {
  const o = answer && typeof answer === "object" ? (answer as Record<string, unknown>) : undefined;
  if (!o) return {};
  keepApplicants(o.user ? [o.user] : [], o.member ? [o.member] : []);
  return { application: keepApplication(oneOf(answer, "application")), reviewer: typeof o.reviewer === "boolean" ? o.reviewer : undefined };
}

/** Keep the application an answer carries; without one, fetch it again */
async function keptApplication(client: Client, server: string, id: string, answer: unknown): Promise<Application | undefined> {
  const kept = keepView(answer).application;
  if (kept) return kept;
  return (await fetchApplication(client, server, id)).application;
}

// ----- forms -------------------------------------------------------------------

/**
 * A server's forms as you see them (members: the open ones), with whether
 * you manage them and which you review (ApplicationFormList).
 */
export async function fetchForms(client: Client, server: string): Promise<ApplicationForm[]> {
  const answer = await request<unknown>(client, "GET", `${base(server)}/forms`);
  const o = answer && typeof answer === "object" && !Array.isArray(answer) ? (answer as Record<string, unknown>) : {};
  keepAccess(server, { manager: o.manager === true, reviews: Array.isArray(o.reviews) ? (o.reviews as unknown[]).filter((r): r is string => typeof r === "string") : [] });
  return keepServerForms(server, listOf(answer, "forms"));
}

export async function createForm(client: Client, server: string, body: FormChanges): Promise<ApplicationForm | undefined> {
  const answer = await request(client, "POST", `${base(server)}/forms`, {}, body);
  const kept = keepForm(oneOf(answer, "form"));
  if (!kept) await fetchForms(client, server);
  return kept;
}

export async function editForm(client: Client, server: string, form: string, body: FormChanges): Promise<ApplicationForm | undefined> {
  const answer = await request(client, "PATCH", formPath(server, form), {}, body);
  const kept = keepForm(oneOf(answer, "form"));
  if (!kept) await fetchForms(client, server);
  return kept;
}

export async function deleteForm(client: Client, server: string, form: string): Promise<void> {
  await request(client, "DELETE", formPath(server, form));
  forgetForm(form);
}

/** Post (or post again) the form's panel message, with its Apply button (`label`, default "Apply"), in a channel */
export async function postPanel(client: Client, server: string, form: string, channel: string, label?: string): Promise<void> {
  const answer = await request(client, "POST", `${formPath(server, form)}/panel`, {}, label ? { channel, label } : { channel });
  if (!keepForm(oneOf(answer, "form"))) await fetchForms(client, server);
}

/** Apply: the filled-in form, by field custom id (the same values a bot's form sends) */
export async function apply(client: Client, server: string, form: string, answers: ModalFieldValue[]): Promise<Application | undefined> {
  const answer = await request(client, "POST", `${formPath(server, form)}/apply`, {}, { answers });
  return keepView(answer).application;
}

// ----- applications ------------------------------------------------------------

export type ReviewQuery = { form?: string; status?: ApplicationStatus; after?: string; limit?: number };

/**
 * A server's applications for reviewers (filters, and paging by `after`),
 * with the applicants and the pending count (ApplicationList).
 */
export async function fetchReview(client: Client, server: string, query: ReviewQuery = {}): Promise<Application[]> {
  const answer = await request<unknown>(client, "GET", base(server), query);
  const o = answer && typeof answer === "object" && !Array.isArray(answer) ? (answer as Record<string, unknown>) : {};
  keepApplicants(Array.isArray(o.users) ? o.users : [], Array.isArray(o.members) ? o.members : []);
  if (typeof o.pending === "number") keepPending(server, o.pending);
  return keepApplications(listOf(answer, "applications"), { review: server });
}

/** One application, its applicant, and whether you review it (ApplicationView) */
export async function fetchApplication(client: Client, server: string, id: string): Promise<{ application?: Application; reviewer?: boolean }> {
  return keepView(await request(client, "GET", appPath(server, id)));
}

export async function vote(client: Client, server: string, id: string, choice: "Yes" | "No") {
  return keptApplication(client, server, id, await request(client, "POST", `${appPath(server, id)}/vote`, {}, { vote: choice }));
}

export async function addNote(client: Client, server: string, id: string, text: string) {
  return keptApplication(client, server, id, await request(client, "POST", `${appPath(server, id)}/notes`, {}, { text }));
}

/** Accept (gives the form's roles) or refuse; the reason is optional and goes to the applicant */
export async function decide(client: Client, server: string, id: string, outcome: "accept" | "refuse", reason?: string) {
  const text = reason?.trim();
  return keptApplication(client, server, id, await request(client, "POST", `${appPath(server, id)}/${outcome}`, {}, text ? { reason: text } : {}));
}

/** The applicant withdraws a pending application */
export async function withdraw(client: Client, server: string, id: string): Promise<void> {
  const known = getApplication(id);
  const answer = await request(client, "DELETE", appPath(server, id));
  if (!keepView(answer).application) {
    if (known) keepApplication({ ...known, status: "Withdrawn" });
    else forgetApplication(id);
  }
}

/** The signed-in person's applications, every server, newest first (paging by `before` = the last id) */
export async function fetchMine(client: Client, before?: string, limit?: number): Promise<Application[]> {
  const answer = await request(client, "GET", "/users/@me/applications", { before, limit });
  // the answer may carry the forms beside the applications (their titles)
  for (const form of listOf(answer, "forms")) keepForm(form, true);
  return keepApplications(listOf(answer, "applications"), { mine: true });
}

// ----- settings ----------------------------------------------------------------

/** A server's settings, read from GET /servers/<id> (the SDK drops them) */
export async function fetchSettings(client: Client, server: string): Promise<ApplicationsSettings | null> {
  const raw = await request<Record<string, unknown> | undefined>(client, "GET", `/servers/${encodeURIComponent(server)}`);
  const value = readSettings(raw?.applications);
  keepSettings(server, value);
  return value;
}

/** Change the settings with PATCH /servers/<id> (field `applications`) */
export async function saveSettings(client: Client, server: string, applications: ApplicationsSettings): Promise<ApplicationsSettings | null> {
  const answer = await request<Record<string, unknown> | undefined>(client, "PATCH", `/servers/${encodeURIComponent(server)}`, {}, { applications });
  const value = answer && "applications" in answer ? readSettings(answer.applications) : applications;
  keepSettings(server, value);
  return value;
}
