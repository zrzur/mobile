import { loadNote, localNoteKey, saveNote, writeLocalNote } from "../noteSync";

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: jest.fn(async (k: string) => data.get(k) ?? null),
    set: jest.fn(async (k: string, v: string) => void data.set(k, v)),
    remove: jest.fn(async (k: string) => void data.delete(k)),
  };
}

const key = localNoteKey("me", "them");

it("shows the account's note and drops the old phone copy", async () => {
  const store = memory({ [key]: "old" });
  const api = { get: jest.fn(async () => ({ note: "kept" })), put: jest.fn() };
  expect(await loadNote(api, store, "me", "them")).toEqual({ note: "kept", synced: true });
  expect(api.get).toHaveBeenCalledWith("/users/them/note");
  expect(store.data.has(key)).toBe(false);
  expect(api.put).not.toHaveBeenCalled();
});

it("moves a phone note to the account once", async () => {
  const store = memory({ [key]: "from the phone" });
  const api = { get: jest.fn(async () => ({ note: "" })), put: jest.fn(async (_p: string, b?: object) => b) };
  expect(await loadNote(api, store, "me", "them")).toEqual({ note: "from the phone", synced: true });
  expect(api.put).toHaveBeenCalledWith("/users/them/note", { note: "from the phone" });
  expect(store.data.has(key)).toBe(false);
});

it("keeps the note on the phone when the server has no notes", async () => {
  const store = memory({ [key]: "here" });
  const api = { get: jest.fn(async () => Promise.reject(new Error("404"))), put: jest.fn() };
  expect(await loadNote(api, store, "me", "them")).toEqual({ note: "here", synced: false });
  await writeLocalNote(store, key, "  ");
  expect(store.data.has(key)).toBe(false);
});

it("saves at most 256 characters", async () => {
  const api = { get: jest.fn(), put: jest.fn(async () => undefined) };
  const long = "x".repeat(300);
  expect(await saveNote(api, "a/b", long)).toBe(long);
  expect(api.put).toHaveBeenCalledWith("/users/a%2Fb/note", { note: "x".repeat(256) });
});
