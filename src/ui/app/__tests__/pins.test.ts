import { groupConversations } from "../conversationGroups";
import { cleanPins, PINS_MAX, togglePinList } from "../pinRules";

describe("pins", () => {
  it("keeps distinct, non-empty ids, at most PINS_MAX", () => {
    expect(cleanPins(["a", "a", "", 3, "b"])).toEqual(["a", "b"]);
    expect(cleanPins("nope")).toEqual([]);
    expect(cleanPins(Array.from({ length: 30 }, (_, i) => `c${i}`))).toHaveLength(PINS_MAX);
  });
  it("pins at the end, unpins, and refuses a 21st pin unless a gone one makes room", () => {
    expect(togglePinList(["a"], "b")).toEqual(["a", "b"]);
    expect(togglePinList(["a", "b"], "a")).toEqual(["b"]);
    const full = Array.from({ length: PINS_MAX }, (_, i) => `c${i}`);
    expect(togglePinList(full, "new")).toBeNull();
    expect(togglePinList(full, "new", (id) => id !== "c3")).toHaveLength(PINS_MAX);
  });
  it("puts pinned conversations first, in pin order, whatever their age", () => {
    const now = Date.UTC(2026, 11, 13);
    const items = [
      { id: "new", unread: false, at: now },
      { id: "old", unread: false, at: now - 90 * 86_400_000 },
      { id: "unread", unread: true, at: now },
    ];
    const entries = groupConversations(items, now, false, ["old", "new"]);
    expect(entries.map((e) => (e.kind === "row" ? e.id : `${e.kind}:${"group" in e ? e.group : ""}`))).toEqual([
      "label:pinned",
      "old",
      "new",
      "label:unread",
      "unread",
    ]);
  });
});
