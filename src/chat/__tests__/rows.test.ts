import { buildRows, type MessageMeta } from "../rows";

const at = (h: number, m: number, day = 22) => new Date(2026, 10, day, h, m).getTime();
const msg = (id: string, author: string, time: number, extra: Partial<MessageMeta> = {}): MessageMeta => ({
  id,
  authorId: author,
  createdAt: time,
  ...extra,
});

describe("message grouping", () => {
  it("groups one author's messages within seven minutes", () => {
    const rows = buildRows([msg("a", "u1", at(10, 0)), msg("b", "u1", at(10, 6)), msg("c", "u1", at(10, 14))], false);
    expect(rows).toEqual([
      { kind: "message", id: "a", tail: false },
      { kind: "message", id: "b", tail: true },
      { kind: "message", id: "c", tail: false },
    ]);
  });

  it("starts a new group for another author, a reply or a system message", () => {
    const rows = buildRows(
      [
        msg("a", "u1", at(10, 0)),
        msg("b", "u2", at(10, 1)),
        msg("c", "u2", at(10, 2), { reply: true }),
        msg("d", "u2", at(10, 3), { system: true }),
        msg("e", "u2", at(10, 4)),
      ],
      false,
    );
    expect(rows.map((r) => (r.kind === "message" ? r.tail : null))).toEqual([false, false, false, false, false]);
  });

  it("keeps different masquerades apart", () => {
    const rows = buildRows([msg("a", "bot", at(10, 0), { masquerade: "Ali" }), msg("b", "bot", at(10, 1), { masquerade: "Mona" })], false);
    expect(rows[1]).toEqual({ kind: "message", id: "b", tail: false });
  });

  it("puts a date divider between days, and the start header when the history is complete", () => {
    const rows = buildRows([msg("a", "u1", at(23, 58, 21)), msg("b", "u1", at(0, 1, 22))], true);
    expect(rows.map((r) => r.kind)).toEqual(["start", "date", "message", "date", "message"]);
    expect(rows[4]).toEqual({ kind: "message", id: "b", tail: false });
  });

  it("has no leading divider while older messages are still to load", () => {
    const rows = buildRows([msg("a", "u1", at(9, 0))], false);
    expect(rows).toEqual([{ kind: "message", id: "a", tail: false }]);
  });

  it("folds a run of blocked messages into one row, and the next message starts a group", () => {
    const rows = buildRows(
      [msg("a", "u1", at(9, 0)), { ...msg("b", "u2", at(9, 1)), blocked: true }, { ...msg("c", "u2", at(9, 2)), blocked: true }, msg("d", "u1", at(9, 3))],
      false,
    );
    expect(rows).toEqual([
      { kind: "message", id: "a", tail: false },
      { kind: "blocked", key: "blocked-b", count: 2 },
      { kind: "message", id: "d", tail: false },
    ]);
  });
});

describe("messages from ignored people", () => {
  const list = [
    msg("a", "u1", at(10, 0)),
    msg("b", "u2", at(10, 1), { ignored: true }),
    msg("c", "u2", at(10, 2), { ignored: true }),
    msg("d", "u1", at(10, 3)),
  ];

  it("folds a run into one row, and the next message starts a group", () => {
    expect(buildRows(list, false)).toEqual([
      { kind: "message", id: "a", tail: false },
      { kind: "ignored", key: "ignored-b", count: 2, ids: ["b", "c"], shown: false },
      { kind: "message", id: "d", tail: false },
    ]);
  });

  it("shows a run the reader opened under its row", () => {
    expect(buildRows(list, false, undefined, new Set(["b", "c"]))).toEqual([
      { kind: "message", id: "a", tail: false },
      { kind: "ignored", key: "ignored-b", count: 2, ids: ["b", "c"], shown: true },
      { kind: "message", id: "b", tail: false },
      { kind: "message", id: "c", tail: true },
      { kind: "message", id: "d", tail: false },
    ]);
  });

  it("ends a run at a new day and keeps the day's divider above the next run", () => {
    const rows = buildRows([msg("a", "u2", at(23, 50, 22), { ignored: true }), msg("b", "u2", at(0, 5, 23), { ignored: true })], false);
    expect(rows.map((r) => r.kind)).toEqual(["ignored", "date", "ignored"]);
  });

  it("a blocked author's message is never counted as ignored", () => {
    const rows = buildRows([msg("a", "u2", at(10, 0), { ignored: true }), msg("b", "u3", at(10, 1), { blocked: true, ignored: true })], false);
    expect(rows).toEqual([
      { kind: "ignored", key: "ignored-a", count: 1, ids: ["a"], shown: false },
      { kind: "blocked", key: "blocked-b", count: 1 },
    ]);
  });
});
