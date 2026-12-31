/**
 * Scheduled messages (Zrzur 26.5, web scheduled/scheduledModel): the rules
 * the app checks before asking the server (which checks them again): at
 * least a minute ahead, at most `max_days_ahead` days (30 by default).
 */

export const SCHEDULE_MAX_DAYS = 30;
export const SCHEDULE_MIN_AHEAD_MS = 60_000;

export type ScheduleProblem = "past" | "far";

/** What is wrong with a time, if anything */
export function scheduleProblem(at: Date | undefined, now: Date, maxDays = SCHEDULE_MAX_DAYS): ScheduleProblem | undefined {
  if (!at || Number.isNaN(at.getTime())) return "past";
  if (at.getTime() < now.getTime() + SCHEDULE_MIN_AHEAD_MS) return "past";
  if (at.getTime() > now.getTime() + maxDays * 24 * 60 * 60_000) return "far";
  return undefined;
}

export type ScheduledMessage = {
  _id: string;
  channel: string;
  send_at: number;
  created_at: number;
  content: string;
  replies?: { id: string; mention: boolean }[];
  silent: boolean;
  state: "Pending" | "Sending" | "Failed";
  /** Error code of a refused send */
  error?: string | null;
};

/** The scheduled messages of one channel, soonest first */
export function forChannel(all: ScheduledMessage[], channelId: string): ScheduledMessage[] {
  return all.filter((m) => m.channel === channelId).sort((a, b) => a.send_at - b.send_at);
}

/** Who may schedule here (web canSchedule): people who may write, not bots, not Saved Notes */
export function canSchedule(channel: { type: string; havePermission: (p: "SendMessage") => boolean }, bot: boolean): boolean {
  return !bot && channel.type !== "SavedMessages" && channel.havePermission("SendMessage");
}
