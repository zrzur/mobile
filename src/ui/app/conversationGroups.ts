/**
 * The Messages list in small groups (Miller: a handful at a time, not every
 * conversation at once): what waits for you, who is doing something right
 * now, the past 30 days, and everything older folded behind one button.
 * The order inside a group is the list's own (newest first).
 */

export type ConversationGroup = "unread" | "active" | "recent" | "older";

/** What the grouping needs to know about one conversation */
export type ConversationFacts = {
  id: string;
  /** something new in it (a dot or a count) */
  unread: boolean;
  /** a DM whose person is playing, listening or watching something now */
  active: boolean;
  /** its last message (or its creation), ms */
  at: number;
};

export type ConversationEntry =
  | { kind: "label"; key: string; group: ConversationGroup }
  | { kind: "row"; key: string; id: string }
  | { kind: "older"; key: string; count: number; open: boolean };

export const RECENT_DAYS = 30;
const DAY = 86_400_000;

export function groupOf(c: ConversationFacts, now: number): ConversationGroup {
  if (c.unread) return "unread";
  if (c.active) return "active";
  if (now - c.at <= RECENT_DAYS * DAY) return "recent";
  return "older";
}

/**
 * The entries to draw: a label over each group that has something, the rows,
 * and the "older" button. Older conversations stay folded unless `showOlder`,
 * or unless there is nothing newer (a list of only old chats is not hidden).
 */
export function groupConversations(items: readonly ConversationFacts[], now: number, showOlder: boolean): ConversationEntry[] {
  const groups: Record<ConversationGroup, string[]> = { unread: [], active: [], recent: [], older: [] };
  for (const c of items) groups[groupOf(c, now)].push(c.id);
  const out: ConversationEntry[] = [];
  for (const group of ["unread", "active", "recent"] as const) {
    if (!groups[group].length) continue;
    out.push({ kind: "label", key: `label:${group}`, group });
    for (const id of groups[group]) out.push({ kind: "row", key: id, id });
  }
  const older = groups.older;
  if (!older.length) return out;
  if (!out.length) {
    // nothing newer: the old ones are the list
    for (const id of older) out.push({ kind: "row", key: id, id });
    return out;
  }
  out.push({ kind: "older", key: "older", count: older.length, open: showOlder });
  if (showOlder) for (const id of older) out.push({ kind: "row", key: id, id });
  return out;
}
