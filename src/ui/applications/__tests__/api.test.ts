import { ApiError } from "@zrzur/sdk";

import { addNote, apply, createForm, decide, deleteForm, editForm, fetchApplication, fetchForms, fetchMine, fetchReview, fetchSettings, postPanel, saveSettings, vote, withdraw } from "../api";
import { getAccess, getApplication, getForm, getSettings, keepApplication, resetApplicationsStore } from "../store";

jest.mock("@/client/ClientProvider", () => ({ useClient: () => ({}) }));

const client = { api: { baseURL: "https://api.test", config: { headers: { "X-Session-Token": "tok" } } } } as never;

type Call = { url: string; method: string; body?: unknown };
let calls: Call[] = [];
let answers: { status?: number; body?: unknown }[] = [];

beforeEach(() => {
  calls = [];
  answers = [];
  resetApplicationsStore();
  global.fetch = jest.fn(async (url: string, init: { method: string; body?: string }) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
    const next = answers.shift() ?? {};
    const status = next.status ?? 200;
    return { ok: status < 400, status, headers: { get: () => null }, text: async () => (next.body === undefined ? "" : JSON.stringify(next.body)) };
  }) as never;
});

const FORM = { _id: "F1", server: "S1", title: "Staff", form: { custom_id: "za:form", title: "Staff", components: [] }, max_pending: 50, open: true, created_at: "", updated_at: "" };
const APP = { _id: "A1", form: "F1", server: "S1", user: "U1", title: "Staff", answers: [], status: "Pending", created_at: "2026-12-07T10:00:00Z" };

describe("application routes", () => {
  it("lists the forms with who manages and reviews", async () => {
    answers.push({ body: { forms: [FORM], manager: false, reviews: ["F1"] } });
    await fetchForms(client, "S1");
    expect(calls[0]).toMatchObject({ url: "https://api.test/servers/S1/member_applications/forms", method: "GET" });
    expect(getForm("F1")?.title).toBe("Staff");
    expect(getAccess("S1")).toEqual({ manager: false, reviews: ["F1"] });
  });

  it("applies with the form's field values", async () => {
    answers.push({ body: APP });
    const sent = await apply(client, "S1", "F1", [{ custom_id: "age", value: "20" }]);
    expect(calls[0]).toEqual({ url: "https://api.test/servers/S1/member_applications/forms/F1/apply", method: "POST", body: { answers: [{ custom_id: "age", value: "20" }] } });
    expect(sent?._id).toBe("A1");
  });

  it("reads the review list with its query, applicants and pending count", async () => {
    answers.push({ body: { applications: [APP], users: [{ _id: "U1", username: "sara" }], members: [], pending: 3 } });
    await fetchReview(client, "S1", { status: "Pending", form: "F1", limit: 50 });
    expect(calls[0].url).toBe("https://api.test/servers/S1/member_applications?status=Pending&form=F1&limit=50");
    expect(getApplication("A1")?.status).toBe("Pending");
  });

  it("reads one application's view and whether you review it", async () => {
    answers.push({ body: { application: { ...APP, votes: [{ user: "R", vote: "Yes", at: "" }] }, reviewer: true } });
    expect(await fetchApplication(client, "S1", "A1")).toMatchObject({ reviewer: true, application: { _id: "A1" } });
    expect(getApplication("A1")?.votes).toHaveLength(1);
  });

  it("keeps the reviewers' parts when a later answer leaves them out", async () => {
    keepApplication({ ...APP, notes: [{ user: "R", text: "ok", at: "" }] });
    answers.push({ body: { application: { ...APP, status: "Accepted" }, reviewer: true } });
    await decide(client, "S1", "A1", "accept", "  ");
    expect(calls[0]).toEqual({ url: "https://api.test/servers/S1/member_applications/A1/accept", method: "POST", body: {} });
    expect(getApplication("A1")).toMatchObject({ status: "Accepted", notes: [{ text: "ok" }] });
  });

  it("refuses with the reason trimmed, and votes", async () => {
    answers.push({ body: { application: APP, reviewer: true } }, { body: { application: APP, reviewer: true } });
    await decide(client, "S1", "A1", "refuse", " Not now ");
    await vote(client, "S1", "A1", "No");
    expect(calls.map((c) => [c.url, c.body])).toEqual([
      ["https://api.test/servers/S1/member_applications/A1/refuse", { reason: "Not now" }],
      ["https://api.test/servers/S1/member_applications/A1/vote", { vote: "No" }],
    ]);
  });

  it("withdraws (204) and marks it withdrawn", async () => {
    keepApplication(APP);
    answers.push({ status: 204 });
    await withdraw(client, "S1", "A1");
    expect(calls[0]).toMatchObject({ url: "https://api.test/servers/S1/member_applications/A1", method: "DELETE" });
    expect(getApplication("A1")?.status).toBe("Withdrawn");
  });

  it("pages your own applications with `before`", async () => {
    answers.push({ body: [APP] });
    await fetchMine(client, "A9", 20);
    expect(calls[0].url).toBe("https://api.test/users/@me/applications?before=A9&limit=20");
  });

  it("posts a panel with a label only when given", async () => {
    answers.push({ body: { ...FORM, panel: { channel: "C1", message: "M1" } } }, { body: FORM });
    await postPanel(client, "S1", "F1", "C1");
    await postPanel(client, "S1", "F1", "C1", "Join the staff");
    expect(calls.map((c) => c.body)).toEqual([{ channel: "C1" }, { channel: "C1", label: "Join the staff" }]);
    expect(getForm("F1")).toBeDefined();
  });

  it("sends every server route to /member_applications, never the installed apps' /applications", async () => {
    answers.push({ body: FORM }, { body: FORM }, { status: 204 }, { body: { ...FORM, panel: { channel: "C1", message: "M1" } } }, { body: { application: APP, reviewer: true } }, { body: { application: APP, reviewer: true } });
    await createForm(client, "S1", { title: "Staff" } as never);
    await editForm(client, "S1", "F1", { open: false } as never);
    await deleteForm(client, "S1", "F1");
    await postPanel(client, "S1", "F1", "C1");
    await fetchApplication(client, "S1", "A1");
    await addNote(client, "S1", "A1", "ok");
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "POST https://api.test/servers/S1/member_applications/forms",
      "PATCH https://api.test/servers/S1/member_applications/forms/F1",
      "DELETE https://api.test/servers/S1/member_applications/forms/F1",
      "POST https://api.test/servers/S1/member_applications/forms/F1/panel",
      "GET https://api.test/servers/S1/member_applications/A1",
      "POST https://api.test/servers/S1/member_applications/A1/notes",
    ]);
  });

  it("reads and saves the server's settings", async () => {
    answers.push({ body: { _id: "S1", applications: { enabled: true, reviewer_roles: ["R"] } } }, { body: { _id: "S1", applications: { enabled: false } } });
    expect(await fetchSettings(client, "S1")).toEqual({ enabled: true, reviewer_roles: ["R"] });
    await saveSettings(client, "S1", { enabled: false, reviewer_roles: [] });
    expect(calls[1]).toEqual({ url: "https://api.test/servers/S1", method: "PATCH", body: { applications: { enabled: false, reviewer_roles: [] } } });
    expect(getSettings("S1")).toEqual({ enabled: false, reviewer_roles: [] });
  });

  it("throws the server's error as the SDK's ApiError", async () => {
    answers.push({ status: 409, body: { type: "ApplicationConflict", reason: "already_pending" } });
    const failure = await apply(client, "S1", "F1", []).catch((err: unknown) => err);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ status: 409, type: "ApplicationConflict", body: { reason: "already_pending" } });
  });
});
