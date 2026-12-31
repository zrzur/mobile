import { act, renderHook } from "@testing-library/react-native";

import { getPerks, resetPerks } from "@/ui/server/perks";

import {
  applyApplicationEvent,
  attachApplications,
  closeApplyForm,
  getApplication,
  getForm,
  getSettings,
  keepApplication,
  keepForm,
  openApplyForm,
  readApplicationEvent,
  resetApplicationsStore,
  setSelf,
  useApplyIntent,
  useMyApplications,
  useReviewList,
} from "../store";

jest.mock("@/client/ClientProvider", () => ({ useClient: () => ({}) }));

const APP = { _id: "A1", form: "F1", server: "S1", user: "U1", title: "Staff", answers: [], status: "Pending", created_at: "2026-12-07T10:00:00Z" };
const FORM = { _id: "F1", server: "S1", title: "Staff", form: { custom_id: "za:form", title: "Staff", components: [] }, max_pending: 50, open: true };

beforeEach(() => {
  resetApplicationsStore();
  resetPerks();
});

describe("gateway events", () => {
  it("reads ApplicationUpdate { server, application }", () => {
    const event = readApplicationEvent({ type: "ApplicationUpdate", server: "S1", application: APP });
    expect(event).toMatchObject({ kind: "application", id: "A1", full: { status: "Pending" } });
    applyApplicationEvent(event!);
    expect(getApplication("A1")?.title).toBe("Staff");
  });

  it("reads a form update sent as the form itself, and a form delete", () => {
    const update = readApplicationEvent({ type: "ApplicationFormUpdate", ...FORM });
    expect(update).toMatchObject({ kind: "form", id: "F1", full: { title: "Staff" } });
    applyApplicationEvent(update!);
    expect(getForm("F1")?.open).toBe(true);
    applyApplicationEvent(readApplicationEvent({ type: "ApplicationFormDelete", id: "F1", server: "S1" })!);
    expect(getForm("F1")).toBeUndefined();
  });

  it("ignores other events", () => {
    expect(readApplicationEvent({ type: "Message" })).toBeUndefined();
    expect(readApplicationEvent(null)).toBeUndefined();
  });

  it("follows the server's settings and perks from Ready and ServerUpdate", () => {
    let listener: (raw: unknown) => void = () => undefined;
    attachApplications({ events: { on: (_: string, l: (raw: unknown) => void) => (listener = l) } });
    listener({ type: "Ready", servers: [{ _id: "S1", applications: { enabled: true } }, { _id: "S2" }] });
    expect(getSettings("S1")).toEqual({ enabled: true, reviewer_roles: [] });
    expect(getSettings("S2")).toBeNull();
    listener({ type: "ServerUpdate", id: "S1", data: {}, clear: ["Applications"] });
    expect(getSettings("S1")).toBeNull();
    listener({ type: "ServerUpdate", id: "S1", data: { perks: { level: 3, limits: { application_forms: 20 } } } });
    expect(getPerks("S1")).toMatchObject({ level: 3, application_forms: 20 });
  });
});

describe("lists", () => {
  it("shows your own applications newest first", async () => {
    setSelf("me");
    keepApplication({ ...APP, _id: "A1", user: "me", created_at: "2026-12-01T00:00:00Z" });
    keepApplication({ ...APP, _id: "A2", user: "me", created_at: "2026-12-05T00:00:00Z" });
    keepApplication({ ...APP, _id: "A3", user: "other" });
    const { result } = await renderHook(() => useMyApplications());
    expect(result.current.map((a) => a._id)).toEqual(["A2", "A1"]);
  });

  it("filters the review list and keeps it oldest first", async () => {
    keepApplication({ ...APP, _id: "A2", created_at: "2026-12-06T00:00:00Z" });
    keepApplication({ ...APP, _id: "A1", created_at: "2026-12-05T00:00:00Z" });
    keepApplication({ ...APP, _id: "A3", status: "Refused" });
    keepForm(FORM);
    const { result } = await renderHook(() => useReviewList("S1", { status: "Pending" }));
    expect(result.current.map((a) => a._id)).toEqual(["A1", "A2"]);
  });

  it("opens and closes the apply sheet's form", async () => {
    const { result } = await renderHook(() => useApplyIntent());
    expect(result.current).toBeUndefined();
    await act(async () => openApplyForm("S1", "F1"));
    expect(result.current).toEqual({ server: "S1", form: "F1" });
    await act(async () => closeApplyForm());
    expect(result.current).toBeUndefined();
  });
});
