/**
 * Turn a channel's messages into list rows the way the web app does:
 * a new group (avatar + name) starts on another author, 7 minutes or more
 * apart, a different masquerade, a system message, a reply, an
 * interaction, an official author, or a new day (which also gets a
 * divider). Everything else is a "tail" without avatar and name.
 */

export type MessageMeta = {
  id: string;
  authorId?: string;
  createdAt: number;
  masquerade?: string;
  system?: boolean;
  reply?: boolean;
  interaction?: boolean;
  official?: boolean;
  /** from someone the reader blocked: folded into a "# blocked messages" row (web: Messages.tsx) */
  blocked?: boolean;
  /** from someone the reader ignores: folded into a "# ignored messages" row they can open */
  ignored?: boolean;
};

export type ChatRow =
  | { kind: "start" }
  | { kind: "date"; key: string; at: number }
  | { kind: "unread" }
  | { kind: "blocked"; key: string; count: number }
  | { kind: "ignored"; key: string; count: number; ids: string[]; shown: boolean }
  | { kind: "message"; id: string; tail: boolean };

const GROUP_GAP = 7 * 60 * 1000;

function sameDay(a: number, b: number) {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

/**
 * @param lastReadId The last message the reader had read: a "New" divider
 *   goes above the first message after it (web: Messages.tsx), and that
 *   message starts a new group.
 * @param shownIgnored Messages of ignored people the reader asked to see
 *   (client/ignored): a run with one of them is shown under its row.
 */
export function buildRows(messages: MessageMeta[], atStart: boolean, lastReadId?: string, shownIgnored?: ReadonlySet<string>): ChatRow[] {
  const rows: ChatRow[] = [];
  if (atStart) rows.push({ kind: "start" });
  let prev: MessageMeta | undefined;
  let unreadPlaced = !lastReadId;
  /** the time of the message before, blocked ones included (a new day still gets its divider) */
  let lastAt: number | undefined;
  /** a run of messages from ignored people, not yet placed */
  let run: MessageMeta[] = [];

  const pushMessage = (m: MessageMeta, fresh: boolean) => {
    const tail =
      !fresh &&
      !!prev &&
      prev.authorId === m.authorId &&
      m.createdAt - prev.createdAt < GROUP_GAP &&
      (prev.masquerade ?? "") === (m.masquerade ?? "") &&
      !prev.system &&
      !m.system &&
      !m.reply &&
      !m.interaction &&
      !m.official;
    rows.push({ kind: "message", id: m.id, tail });
    prev = m;
  };

  /** One row for the run; under it its messages, when shown (web: IgnoredMessage) */
  const placeRun = () => {
    if (!run.length) return;
    const ids = run.map((m) => m.id);
    const shown = !!shownIgnored && ids.some((id) => shownIgnored.has(id));
    rows.push({ kind: "ignored", key: `ignored-${ids[0]}`, count: ids.length, ids, shown });
    prev = undefined;
    if (shown) run.forEach((m, i) => pushMessage(m, i === 0));
    // the next message starts a new group
    prev = undefined;
    run = [];
  };

  for (const m of messages) {
    const newDay = lastAt === undefined || !sameDay(lastAt, m.createdAt);
    const unread = !unreadPlaced && m.id > lastReadId!;
    // a run ends at another kind of message, a new day or the "New" divider
    if (!m.ignored || m.blocked || newDay || unread) placeRun();
    if (newDay && (lastAt !== undefined || atStart)) {
      rows.push({ kind: "date", key: `date-${m.id}`, at: m.createdAt });
    }
    if (unread) {
      unreadPlaced = true;
      rows.push({ kind: "unread" });
    }
    lastAt = m.createdAt;
    if (m.blocked) {
      // a run of blocked messages is one row; the next message starts a new group
      const last = rows[rows.length - 1];
      if (last?.kind === "blocked") last.count++;
      else rows.push({ kind: "blocked", key: `blocked-${m.id}`, count: 1 });
      prev = undefined;
      continue;
    }
    if (m.ignored) {
      run.push(m);
      continue;
    }
    pushMessage(m, unread || newDay);
  }
  placeRun();
  return rows;
}
