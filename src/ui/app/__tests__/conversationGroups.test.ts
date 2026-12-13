import { groupConversations, groupOf, RECENT_DAYS } from "../conversationGroups";

const NOW = Date.UTC(2026, 11, 13);
const DAY = 86_400_000;
const c = (id: string, days: number, extra: { unread?: boolean; active?: boolean } = {}) => ({ id, at: NOW - days * DAY, unread: !!extra.unread, active: !!extra.active });

describe("Messages groups", () => {
  it("puts unread first, then active, then the past month", () => {
    expect(groupOf(c("a", 90, { unread: true, active: true }), NOW)).toBe("unread");
    expect(groupOf(c("b", 90, { active: true }), NOW)).toBe("active");
    expect(groupOf(c("c", RECENT_DAYS), NOW)).toBe("recent");
    expect(groupOf(c("d", RECENT_DAYS + 1), NOW)).toBe("older");
  });

  it("labels only groups that have something and folds the older ones", () => {
    const list = [c("r1", 1), c("u1", 2, { unread: true }), c("o1", 60), c("a1", 70, { active: true }), c("o2", 80)];
    const entries = groupConversations(list, NOW, false);
    expect(entries.map((e) => (e.kind === "row" ? e.id : e.kind === "label" ? `#${e.group}` : `+${e.count}`))).toEqual(["#unread", "u1", "#active", "a1", "#recent", "r1", "+2"]);
  });

  it("opens the older ones on request, keeping their order", () => {
    const entries = groupConversations([c("r1", 1), c("o1", 60), c("o2", 80)], NOW, true);
    expect(entries.map((e) => e.key)).toEqual(["label:recent", "r1", "older", "o1", "o2"]);
    expect(entries.find((e) => e.kind === "older")).toMatchObject({ open: true, count: 2 });
  });

  it("shows a list of only old conversations without a fold", () => {
    expect(groupConversations([c("o1", 60), c("o2", 80)], NOW, false).map((e) => e.key)).toEqual(["o1", "o2"]);
  });

  it("is empty for no conversations", () => {
    expect(groupConversations([], NOW, false)).toEqual([]);
  });
});
