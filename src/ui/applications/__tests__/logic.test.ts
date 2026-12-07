import {
  appLimit,
  applyButtonForm,
  blankQuestion,
  blockers,
  daysBetween,
  draftProblem,
  fieldCount,
  formBody,
  formDraft,
  limitHinted,
  modalOf,
  moveItem,
  oldestFirst,
  previewForm,
  questionCount,
  questionProblem,
  questionsOf,
  readApplication,
  readForm,
  readSettings,
  readStatus,
  tally,
  ulidTime,
  votesAllowed,
  wholeNumber,
} from "../logic";
import type { Application, ApplicationForm } from "../types";

jest.mock("@/client/ClientProvider", () => ({ useClient: () => ({}) }));

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-07T12:00:00Z");

const MODAL = {
  custom_id: "za:form",
  title: "Staff",
  components: [
    { type: "Field", label: "Your age", component: { type: "TextInput", custom_id: "age", style: "Short", required: true } },
    { type: "Field", label: "Why us?", description: "A few lines", component: { type: "TextInput", custom_id: "why", style: "Paragraph", required: false } },
    { type: "Field", label: "Time zone", component: { type: "RadioGroup", custom_id: "tz", options: [{ label: "Gulf", value: "o1" }, { label: "Levant", value: "o2" }], required: true } },
    { type: "Field", label: "Games", component: { type: "CheckboxGroup", custom_id: "games", options: [{ label: "A", value: "o1" }, { label: "B", value: "o2" }], min_values: 0 } },
    { type: "Field", label: "I read the rules", component: { type: "Checkbox", custom_id: "rules" } },
  ],
};

const FORM: ApplicationForm = readForm({ _id: "F1", server: "S1", title: "Staff", form: MODAL, max_pending: 50, open: true, created_at: "", updated_at: "" })!;

const app = (over: Partial<Application>): Application => ({ _id: "A1", form: "F1", server: "S1", user: "me", title: "Staff", answers: [], status: "Pending", created_at: "2026-12-01T00:00:00Z", ...over });

describe("reading the API", () => {
  it("fills a form's lists and defaults", () => {
    const form = readForm({ _id: "F", server: "S", title: "T", form: { components: [] } })!;
    expect(form.roles_on_accept).toEqual([]);
    expect(form.reviewer_roles).toEqual([]);
    expect(form.open).toBe(false);
    expect(form.max_pending).toBe(50);
    expect(form.form.custom_id).toBe("za:form");
    expect(readForm({ title: "no id" })).toBeUndefined();
  });

  it("reads statuses and applications", () => {
    expect(readStatus("Refused")).toBe("Refused");
    expect(readStatus({ type: "Accepted" })).toBe("Accepted");
    expect(readStatus("Odd")).toBe("Pending");
    const a = readApplication({ _id: "A", form: "F", server: "S", user: "u", status: "Accepted", answers: [{ question: "q", label: "Q", value: "yes" }, { label: "no id" }] })!;
    expect(a.answers).toEqual([{ question: "q", label: "Q", value: "yes" }]);
    expect(a.title).toBe("");
  });

  it("reads settings, null when never set", () => {
    expect(readSettings(undefined)).toBeNull();
    expect(readSettings({ enabled: true, reviewer_roles: ["r"], log_channel: "c" })).toEqual({ enabled: true, reviewer_roles: ["r"], log_channel: "c" });
    expect(readSettings({ enabled: true })).toEqual({ enabled: true, reviewer_roles: [] });
  });
});

describe("questions as an editable list", () => {
  it("reads every kind the phone edits", () => {
    const list = questionsOf(MODAL as never);
    expect(list.map((q) => [q.id, q.kind, q.required])).toEqual([
      ["age", "short", true],
      ["why", "paragraph", false],
      ["tz", "one", true],
      ["games", "many", false],
      ["rules", "confirm", false],
    ]);
    expect(list[1].hint).toBe("A few lines");
    expect(list[2].options).toEqual(["Gulf", "Levant"]);
    expect(questionCount(MODAL as never)).toBe(5);
  });

  it("writes them back as the form model", () => {
    const modal = modalOf(" Staff ", questionsOf(MODAL as never));
    expect(modal.custom_id).toBe("za:form");
    expect(modal.title).toBe("Staff");
    const [age, why, tz, games, rules] = modal.components as { label: string; description?: string; component: Record<string, unknown> }[];
    expect(age.component).toMatchObject({ type: "TextInput", custom_id: "age", style: "Short", required: true });
    expect(why).toMatchObject({ label: "Why us?", description: "A few lines", component: { style: "Paragraph", required: false } });
    expect(tz.component).toMatchObject({ type: "RadioGroup", options: [{ label: "Gulf", value: "o1" }, { label: "Levant", value: "o2" }] });
    expect(games.component).toMatchObject({ type: "CheckboxGroup", min_values: 0, max_values: 2 });
    expect(rules.component).toEqual({ type: "Checkbox", custom_id: "rules", default: false });
  });

  it("keeps blocks it does not edit (menus, text lines) where they were", () => {
    const modal = {
      custom_id: "za:form",
      title: "T",
      components: [
        { type: "Text", content: "Read this first" },
        { type: "Field", label: "Pick a role", component: { type: "RoleSelect", custom_id: "role" } },
        { type: "Field", label: "Name", component: { type: "TextInput", custom_id: "name", style: "Short" } },
      ],
    };
    const list = questionsOf(modal as never);
    expect(list.map((q) => q.kind)).toEqual(["kept", "kept", "short"]);
    expect(fieldCount(list)).toBe(2);
    expect(modalOf("T", list).components.slice(0, 2)).toEqual(modal.components.slice(0, 2));
    expect(questionProblem(list[0])).toBeUndefined();
  });

  it("says what keeps a question from being saved", () => {
    expect(questionProblem({ ...blankQuestion("short", "q"), label: " " })).toBe("label");
    expect(questionProblem({ ...blankQuestion("one", "q"), label: "Pick", options: ["A"] })).toBe("options");
    expect(questionProblem({ ...blankQuestion("one", "q"), label: "Pick", options: ["A", " "] })).toBe("option");
    expect(questionProblem({ ...blankQuestion("many", "q"), label: "Pick", options: ["A", "a"] })).toBe("duplicate");
    expect(questionProblem({ ...blankQuestion("many", "q"), label: "Pick", options: ["A", "B"] })).toBeUndefined();
  });

  it("moves a question within the list", () => {
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
});

describe("the form draft", () => {
  const limits = { questions: 5, roles: 1 };

  it("checks the title, the questions and the server's limits", () => {
    const d = formDraft(FORM);
    expect(draftProblem(d, limits)).toBeUndefined();
    expect(draftProblem({ ...d, title: "" }, limits)).toEqual({ kind: "title" });
    expect(draftProblem({ ...d, questions: [] }, limits)).toEqual({ kind: "questions" });
    expect(draftProblem({ ...d, questions: [...d.questions, { ...blankQuestion("short", "x"), label: "6th" }] }, limits)).toEqual({ kind: "tooManyQuestions", max: 5 });
    expect(draftProblem({ ...d, roles_on_accept: ["a", "b"] }, limits)).toEqual({ kind: "tooManyRoles", max: 1 });
    expect(draftProblem({ ...d, cooldown_days: "91" }, limits)).toEqual({ kind: "number", field: "cooldown_days", min: 0, max: 90 });
    expect(draftProblem({ ...d, max_pending: "0" }, limits)).toMatchObject({ field: "max_pending" });
  });

  it("previews the draft as an applicant sees it, and keeps the form model's title to 45 characters", () => {
    const d = { ...formDraft(FORM), title: "T".repeat(60), description: " ", cooldown_days: "3" };
    const preview = previewForm("S1", d, FORM);
    expect(preview).toMatchObject({ _id: "F1", server: "S1", title: "T".repeat(60), cooldown_days: 3, open: true });
    expect(preview.description).toBeUndefined();
    expect(preview.form.title).toHaveLength(45);
    expect(questionCount(preview.form)).toBe(5);
    expect(previewForm("S1", formDraft(undefined))._id).toBe("preview");
  });

  it("reads numbers typed in Arabic-Indic digits", () => {
    expect(wholeNumber("٣٠")).toBe(30);
    expect(wholeNumber("۱۲")).toBe(12);
    expect(wholeNumber("1.5")).toBeUndefined();
    expect(wholeNumber("")).toBeUndefined();
  });

  it("makes the body the API takes", () => {
    const body = formBody({ ...formDraft(FORM), title: " Staff ", description: " Hi ", min_member_days: "٧", roles_any: ["r"] });
    expect(body).toMatchObject({ title: "Staff", description: "Hi", requirements: { min_account_age_days: 0, min_member_days: 7, roles_any: ["r"] }, cooldown_days: 0, max_pending: 50, open: true });
    expect((body.form?.components ?? []).length).toBe(5);
  });
});

describe("who may apply now", () => {
  const me = { accountCreated: NOW - 400 * DAY, joinedAt: NOW - 40 * DAY, roles: ["member"] };

  it("lets a person in who meets every rule", () => {
    expect(blockers(FORM, me, [], NOW)).toEqual([]);
  });

  it("names each rule that is not met", () => {
    const form = { ...FORM, open: false, requirements: { min_account_age_days: 500, min_member_days: 60, roles_any: ["vip"] } };
    expect(blockers(form, me, [], NOW).map((b) => b.kind)).toEqual(["closed", "accountAge", "memberAge", "roles"]);
  });

  it("knows a pending application and the cooldown after a refusal", () => {
    expect(blockers(FORM, me, [app({})], NOW)).toEqual([{ kind: "pending" }]);
    const refused = app({ status: "Refused", decided_at: new Date(NOW - 2 * DAY).toISOString() });
    expect(blockers({ ...FORM, cooldown_days: 7 }, me, [refused], NOW)).toEqual([{ kind: "cooldown", until: NOW + 5 * DAY }]);
    expect(blockers({ ...FORM, cooldown_days: 1 }, me, [refused], NOW)).toEqual([]);
    // another form's application does not count
    expect(blockers(FORM, me, [app({ form: "F2" })], NOW)).toEqual([]);
  });
});

describe("limits from the server's perks (proposal 0007)", () => {
  it("uses the perk, capped at the contract's most", () => {
    expect(appLimit(undefined, "application_forms")).toBe(20);
    expect(appLimit({ application_forms: 1 } as never, "application_forms")).toBe(1);
    expect(appLimit({ application_questions: 99 } as never, "application_questions")).toBe(25);
  });

  it("hints at Level 3 only below level 3 and below the most", () => {
    expect(limitHinted({ level: 0, application_forms: 1 } as never, "application_forms")).toBe(true);
    expect(limitHinted({ level: 3, application_forms: 20 } as never, "application_forms")).toBe(false);
    expect(limitHinted(null, "application_forms")).toBe(false);
  });

  it("reads the votes perk, allowed when missing", () => {
    expect(votesAllowed(undefined)).toBe(true);
    expect(votesAllowed({ application_votes: false } as never)).toBe(false);
  });
});

describe("small helpers", () => {
  it("counts votes", () => {
    expect(tally([{ user: "a", vote: "Yes", at: "" }, { user: "me", vote: "No", at: "" }], "me")).toEqual({ yes: 1, no: 1, mine: "No" });
    expect(tally(undefined, "me")).toEqual({ yes: 0, no: 0, mine: undefined });
  });

  it("reads the panel button's form", () => {
    expect(applyButtonForm("za:apply:01FORM")).toBe("01FORM");
    expect(applyButtonForm("za:apply:")).toBeUndefined();
    expect(applyButtonForm("zt:open")).toBeUndefined();
    expect(applyButtonForm(undefined)).toBeUndefined();
  });

  it("orders the review list oldest first", () => {
    expect(oldestFirst([app({ _id: "B", created_at: "2026-12-02" }), app({ _id: "A", created_at: "2026-12-01" })]).map((a) => a._id)).toEqual(["A", "B"]);
  });

  it("reads an id's time and counts whole days", () => {
    expect(ulidTime("01ARZ3NDEKTSV4RRFFQ69G5FAV")).toBe(1469922850259);
    expect(ulidTime("short")).toBeUndefined();
    expect(daysBetween(NOW - 3.5 * DAY, NOW)).toBe(3);
  });
});
