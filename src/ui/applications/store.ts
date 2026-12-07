/**
 * What the phone knows of applications (proposal 0011): each server's forms
 * and settings, the applications a reviewer or the applicant has seen, and
 * the applicant's own list. Filled from the REST routes (api.ts) and kept
 * current by the gateway's ApplicationUpdate, which goes to the reviewers
 * and the applicant. The SDK on npm does not know these events, so the
 * client's raw `event` stream is read here (as tournaments and the
 * interactions store do).
 */
import { useSyncExternalStore } from "react";

import { readPerksEvent } from "@/ui/server/perks";

import { newestFirst, oldestFirst, readApplication, readForm, readSettings, readStatus } from "./logic";
import type { Applicant, Application, ApplicationForm, ApplicationsSettings } from "./types";

const forms = new Map<string, ApplicationForm>();
const loadedForms = new Set<string>();
const applications = new Map<string, Application>();
/** servers whose review list was fetched once */
const loadedReview = new Set<string>();
/** the applicant's own list was fetched once */
let loadedMine = false;
/** each server's settings (null: never set, so off) */
const settings = new Map<string, ApplicationsSettings | null>();
/** what one may do with a server's forms (GET /forms: `manager`, `reviews`) */
const access = new Map<string, { manager: boolean; reviews: string[] }>();
/** pending applications of the forms one reviews, per server (the menu's counter) */
const pending = new Map<string, number>();
/** applicants as lists and views carry them, by user id */
const applicants = new Map<string, Applicant>();
let me: string | undefined;
/** a form someone asked to fill in (the panel message's Apply button) */
let applyIntent: { server: string; form: string } | undefined;

let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version++;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ----- writes ------------------------------------------------------------------

/** Who "my applications" belong to (the signed-in person) */
export function setSelf(id: string | undefined) {
  if (me === id) return;
  me = id;
  emit();
}

export function keepForm(raw: unknown, quiet = false): ApplicationForm | undefined {
  const form = readForm(raw);
  if (!form) return undefined;
  forms.set(form._id, { ...forms.get(form._id), ...form });
  if (!quiet) emit();
  return form;
}

/** A server's forms as fetched: forms it no longer lists go */
export function keepServerForms(server: string, list: unknown[]) {
  const kept = list.map((raw) => keepForm(raw, true)).filter((f): f is ApplicationForm => !!f);
  const ids = new Set(kept.map((f) => f._id));
  for (const [id, f] of forms) if (f.server === server && !ids.has(id)) forms.delete(id);
  loadedForms.add(server);
  emit();
  return kept;
}

export function forgetForm(id: string) {
  forms.delete(id);
  emit();
}

export function keepApplication(raw: unknown, quiet = false): Application | undefined {
  const app = readApplication(raw);
  if (!app) return undefined;
  const known = applications.get(app._id);
  // a list answer may leave out the reviewers' parts: keep what was known
  applications.set(app._id, { ...known, ...app, votes: app.votes ?? known?.votes, notes: app.notes ?? known?.notes });
  if (!quiet) emit();
  return app;
}

export function keepApplications(list: unknown[], loaded?: { review?: string; mine?: boolean }) {
  const kept = list.map((raw) => keepApplication(raw, true)).filter((a): a is Application => !!a);
  if (loaded?.review) loadedReview.add(loaded.review);
  if (loaded?.mine) loadedMine = true;
  emit();
  return kept;
}

export function patchApplication(id: string, data: Partial<Application>) {
  const known = applications.get(id);
  if (!known) return;
  applications.set(id, { ...known, ...data });
  emit();
}

export function forgetApplication(id: string) {
  applications.delete(id);
  emit();
}

export function keepAccess(server: string, value: { manager: boolean; reviews: string[] }) {
  access.set(server, value);
  emit();
}

export function keepPending(server: string, count: number) {
  if (pending.get(server) === count) return;
  pending.set(server, count);
  emit();
}

/** Keep the people a list or a view names (`users`, `members`, or one `user` and `member`) */
export function keepApplicants(users: unknown[], members: unknown[]) {
  for (const raw of users) {
    const u = raw as Applicant["user"];
    if (u && typeof u._id === "string") applicants.set(u._id, { ...applicants.get(u._id), user: u });
  }
  for (const raw of members) {
    const m = raw as Applicant["member"];
    const id = m?._id?.user;
    if (m && typeof id === "string") applicants.set(id, { ...applicants.get(id), member: m });
  }
  emit();
}

export function keepSettings(server: string, value: ApplicationsSettings | null) {
  settings.set(server, value);
  emit();
}

/** Open a form's sheet over whatever page is showing (ApplyHost draws it) */
export function openApplyForm(server: string, form: string) {
  applyIntent = { server, form };
  emit();
}

export function closeApplyForm() {
  applyIntent = undefined;
  emit();
}

export function useApplyIntent() {
  return useStore(() => applyIntent);
}

/** For tests and a new session: forget everything the last one saw */
export function resetApplicationsStore() {
  forms.clear();
  loadedForms.clear();
  applications.clear();
  loadedReview.clear();
  loadedMine = false;
  settings.clear();
  access.clear();
  pending.clear();
  applicants.clear();
  // `me` stays: the signed-in person is set apart (setSelf), and a new session sets it again
  applyIntent = undefined;
  emit();
}

// ----- reads -------------------------------------------------------------------

export const getForm = (id: string) => forms.get(id);
export const getApplication = (id: string) => applications.get(id);
export const getSettings = (server: string) => settings.get(server);
export const getServerForms = (server: string) => [...forms.values()].filter((f) => f.server === server);
export const getAccess = (server: string) => access.get(server);

/**
 * Arrays handed to React keep their identity while nothing in them changed
 * (useSyncExternalStore compares snapshots by reference).
 */
const memo = new Map<string, { version: number; value: unknown[] }>();
function stable<T>(key: string, compute: () => T[]): T[] {
  const hit = memo.get(key);
  if (hit && hit.version === version) return hit.value as T[];
  const value = compute();
  const same = hit && hit.value.length === value.length && value.every((v, i) => v === hit.value[i]);
  const kept = same ? (hit.value as T[]) : value;
  memo.set(key, { version, value: kept });
  return kept;
}

function useStore<T>(read: () => T): T {
  return useSyncExternalStore(subscribe, read, read);
}

export function useSettings(server: string | undefined): ApplicationsSettings | null | undefined {
  return useStore(() => (server ? settings.get(server) : undefined));
}

/** A server's forms, in the order they were made */
export function useServerForms(server: string | undefined): ApplicationForm[] {
  return useStore(() => (server ? stable(`forms:${server}`, () => getServerForms(server).sort((a, b) => a._id.localeCompare(b._id))) : NO_FORMS));
}

export function useFormsLoaded(server: string | undefined): boolean {
  return useStore(() => !!server && loadedForms.has(server));
}

export function useForm(id: string | undefined): ApplicationForm | undefined {
  return useStore(() => (id ? forms.get(id) : undefined));
}

export function useApplication(id: string | undefined): Application | undefined {
  return useStore(() => (id ? applications.get(id) : undefined));
}

/** A server's applications for review, oldest first as the server pages them (optionally one form and one status) */
export function useReviewList(server: string, filter: { form?: string; status?: Application["status"] }): Application[] {
  return useStore(() =>
    stable(`review:${server}:${filter.form ?? ""}:${filter.status ?? ""}`, () =>
      oldestFirst([...applications.values()].filter((a) => a.server === server && (!filter.form || a.form === filter.form) && (!filter.status || a.status === filter.status))),
    ),
  );
}

export function useReviewLoaded(server: string): boolean {
  return useStore(() => loadedReview.has(server));
}

/** The signed-in person's own applications, newest first */
export function useMyApplications(): Application[] {
  return useStore(() => stable(`mine:${me ?? ""}`, () => newestFirst([...applications.values()].filter((a) => !!me && a.user === me))));
}

export function useMineLoaded(): boolean {
  return useStore(() => loadedMine);
}

/** Pending applications a reviewer has to decide (the server's count, else those seen) */
export function usePendingCount(server: string | undefined): number {
  return useStore(() => {
    if (!server) return 0;
    const told = pending.get(server);
    return told ?? [...applications.values()].filter((a) => a.server === server && a.status === "Pending" && a.user !== me).length;
  });
}

/** What one may do with a server's forms: undefined until the forms were fetched */
export function useAccess(server: string | undefined): { manager: boolean; reviews: string[] } | undefined {
  return useStore(() => (server ? access.get(server) : undefined));
}

/** The applicant as the review list or view carried them */
export function useApplicant(user: string | undefined): Applicant | undefined {
  return useStore(() => (user ? applicants.get(user) : undefined));
}

const NO_FORMS: ApplicationForm[] = [];

// ----- the gateway -------------------------------------------------------------

const obj = (v: unknown): Record<string, unknown> | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

export type ApplicationEvent =
  | { kind: "application"; id: string; full?: Application; data?: Partial<Application> }
  | { kind: "application-delete"; id: string }
  | { kind: "form"; id: string; full?: ApplicationForm; data?: Partial<ApplicationForm> }
  | { kind: "form-delete"; id: string };

/** The whole object an event carries: under its own name, as `data`, or as the event itself */
function carried(event: Record<string, unknown>, name: string, isWhole: (o: Record<string, unknown>) => boolean) {
  for (const candidate of [obj(event[name]), obj(event.data), event]) {
    if (candidate && str(candidate._id) && isWhole(candidate)) {
      const { type: _type, ...rest } = candidate;
      void _type;
      return rest;
    }
  }
  return undefined;
}

/**
 * Read one gateway event of applications, in any of the usual shapes: the
 * whole object (as itself, under its name or as `data`), or `{ id, data }`
 * with the changed fields. Other events: undefined.
 */
export function readApplicationEvent(raw: unknown): ApplicationEvent | undefined {
  const event = obj(raw);
  const type = str(event?.type);
  if (!event || !type) return undefined;
  switch (type) {
    case "ApplicationUpdate":
    case "ApplicationCreate": {
      const full = carried(event, "application", (o) => !!str(o.form) && !!str(o.user) && o.status !== undefined);
      if (full) return { kind: "application", id: full._id as string, full: readApplication(full) };
      const id = str(event.id) ?? str(event._id);
      return id ? { kind: "application", id, data: (obj(event.data) ?? {}) as Partial<Application> } : undefined;
    }
    case "ApplicationDelete": {
      const id = str(event.id) ?? str(event._id);
      return id ? { kind: "application-delete", id } : undefined;
    }
    case "ApplicationFormUpdate":
    case "ApplicationFormCreate": {
      // the form itself (its `form` field is the Modal, which has no id, so it is never taken for the whole)
      const full = carried(event, "form", (o) => !!str(o.server) && typeof o.title === "string");
      if (full) return { kind: "form", id: full._id as string, full: readForm(full) };
      const id = str(event.id) ?? str(event._id);
      return id ? { kind: "form", id, data: (obj(event.data) ?? {}) as Partial<ApplicationForm> } : undefined;
    }
    case "ApplicationFormDelete": {
      const id = str(event.id) ?? str(event._id);
      return id ? { kind: "form-delete", id } : undefined;
    }
  }
  return undefined;
}

export function applyApplicationEvent(event: ApplicationEvent) {
  switch (event.kind) {
    case "application":
      if (event.full) keepApplication(event.full);
      else if (event.data) {
        const data = event.data.status !== undefined ? { ...event.data, status: readStatus(event.data.status) } : event.data;
        patchApplication(event.id, data as Partial<Application>);
      }
      break;
    case "application-delete":
      forgetApplication(event.id);
      break;
    case "form":
      if (event.full) keepForm(event.full);
      else if (event.data && forms.has(event.id)) keepForm({ ...forms.get(event.id), ...event.data });
      break;
    case "form-delete":
      forgetForm(event.id);
      break;
  }
}

/**
 * The SDK drops a server's `applications` field: read it from the Ready
 * event's servers and from ServerUpdate (its data, or "Applications" in clear).
 */
export function readServerSettings(raw: unknown) {
  const event = obj(raw);
  if (!event) return;
  if (event.type === "Ready" && Array.isArray(event.servers)) {
    for (const server of event.servers as unknown[]) {
      const s = obj(server);
      const id = str(s?._id);
      if (s && id) settings.set(id, readSettings(s.applications));
    }
    emit();
  } else if (event.type === "ServerUpdate") {
    const id = str(event.id);
    if (!id) return;
    const data = obj(event.data);
    const cleared = Array.isArray(event.clear) && (event.clear as unknown[]).includes("Applications");
    if (data && "applications" in data) keepSettings(id, readSettings(data.applications));
    else if (cleared) keepSettings(id, null);
  }
}

const attached = new WeakSet<object>();

/** Listen to the gateway once per client */
export function attachApplications(client: object) {
  if (attached.has(client)) return;
  attached.add(client);
  const events = (client as { events?: { on: (name: "event", listener: (event: unknown) => void) => void } }).events;
  events?.on("event", (raw) => {
    readServerSettings(raw);
    readPerksEvent(raw);
    const event = readApplicationEvent(raw);
    if (event) applyApplicationEvent(event);
  });
}
