import {
  attachIgnored,
  forgetIgnored,
  ignoredUsers,
  ignoreUser,
  isIgnored,
  isIgnoredConversation,
  shownIgnoredRuns,
  takeIgnored,
  toggleIgnoredRun,
  unignoreUser,
} from "../ignored";

type Listener = (value?: unknown) => void;

function fakeClient(answers: Record<string, unknown>) {
  const on: Record<string, Listener[]> = {};
  const calls: string[] = [];
  const answer = (method: string) => (path: string) => {
    calls.push(`${method} ${path}`);
    return Promise.resolve(answers[`${method} ${path}`]);
  };
  const client = {
    api: { get: answer("GET"), put: answer("PUT"), delete: answer("DELETE") },
    on: (name: string, fn: Listener) => (on[name] ??= []).push(fn),
    events: { on: (name: string, fn: Listener) => (on[`events:${name}`] ??= []).push(fn) },
  };
  const emit = (name: string, value?: unknown) => on[name]?.forEach((fn) => fn(value));
  return { client: client as never, calls, emit };
}

const flush = () => new Promise((done) => setTimeout(done, 0));

beforeEach(() => forgetIgnored());

describe("the ignored list", () => {
  it("takes the server's answer and keeps what was known on anything else", () => {
    takeIgnored({ users: ["B", "C"] });
    expect(ignoredUsers()).toEqual(["B", "C"]);
    takeIgnored(undefined);
    takeIgnored({ error: "x" });
    expect(isIgnored("B")).toBe(true);
    expect(isIgnored("A")).toBe(false);
    expect(isIgnored(undefined)).toBe(false);
  });

  it("quiets a direct message with someone ignored, never a group", () => {
    takeIgnored({ users: ["B"] });
    expect(isIgnoredConversation({ type: "DirectMessage", recipientIds: new Set(["me", "B"]) })).toBe(true);
    expect(isIgnoredConversation({ type: "DirectMessage", recipientIds: new Set(["me", "C"]) })).toBe(false);
    expect(isIgnoredConversation({ type: "Group", recipientIds: new Set(["me", "B"]) })).toBe(false);
  });

  it("ignores and stops ignoring through the API", async () => {
    const { client, calls } = fakeClient({ "PUT /users/B/ignore": { users: ["B"] }, "DELETE /users/B/ignore": { users: [] } });
    await ignoreUser(client, "B");
    expect(isIgnored("B")).toBe(true);
    await unignoreUser(client, "B");
    expect(isIgnored("B")).toBe(false);
    expect(calls).toEqual(["PUT /users/B/ignore", "DELETE /users/B/ignore"]);
  });

  it("reads the list on every Ready and follows other sessions", async () => {
    const { client, emit } = fakeClient({ "GET /users/@me/ignored": { users: ["B"] } });
    attachIgnored(client);
    emit("ready");
    await flush();
    expect(ignoredUsers()).toEqual(["B"]);
    emit("events:event", { type: "IgnoredUpdate", users: ["C"] });
    expect(ignoredUsers()).toEqual(["C"]);
    emit("events:event", { type: "Message", users: ["D"] });
    expect(ignoredUsers()).toEqual(["C"]);
  });

  it("opens a folded run and folds it again; a new account starts empty", () => {
    toggleIgnoredRun(["m1", "m2"], false);
    expect([...shownIgnoredRuns()]).toEqual(["m1", "m2"]);
    toggleIgnoredRun(["m1", "m2"], true);
    expect(shownIgnoredRuns().size).toBe(0);
    takeIgnored({ users: ["B"] });
    toggleIgnoredRun(["m3"], false);
    forgetIgnored();
    expect(ignoredUsers()).toEqual([]);
    expect(shownIgnoredRuns().size).toBe(0);
  });
});
