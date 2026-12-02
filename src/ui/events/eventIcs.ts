/**
 * An event as a calendar file (.ics) the phone's calendar opens (web:
 * events/eventLinks.ts, the calendar part).
 */

// ---------------------------------------------------------------- calendar

/** Escape a text value of a calendar file (RFC 5545, 3.3.11) */
function icsText(text: string) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Lines of a calendar file are at most 75 bytes; longer ones are folded */
function fold(line: string) {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    // a continued line starts with a space, which counts
    if (size + bytes > 75) {
      out.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += bytes;
  }
  out.push(current);
  return out.join("\r\n");
}

function two(n: number) {
  return String(n).padStart(2, "0");
}

/** 20261120T180000Z */
function utcStamp(date: Date) {
  return (
    `${date.getUTCFullYear()}${two(date.getUTCMonth() + 1)}${two(date.getUTCDate())}` +
    `T${two(date.getUTCHours())}${two(date.getUTCMinutes())}${two(date.getUTCSeconds())}Z`
  );
}

/** 20261120T190000 as the clock shows it in a time zone; undefined if unknown */
function localStamp(date: Date, timeZone: string): string | undefined {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(date);
    const of = (type: string) =>
      parts.find((part) => part.type === type)?.value ?? "00";
    return `${of("year")}${of("month")}${of("day")}T${of("hour")}${of("minute")}${of("second")}`;
  } catch {
    return undefined;
  }
}

const RRULE: Record<string, string> = {
  Daily: "FREQ=DAILY",
  Weekly: "FREQ=WEEKLY",
  EveryTwoWeeks: "FREQ=WEEKLY;INTERVAL=2",
  Monthly: "FREQ=MONTHLY",
};

/**
 * The event as a calendar file (.ics) that phone and desktop calendars
 * import. A repeating event keeps its local time in the organiser's time
 * zone, as the server does; nothing about who comes is in the file.
 * @param event The event
 * @param place Where it is, in words (a channel's name or the outside place)
 * @param url A link that opens the event
 * @param now When the file is made
 */
export function eventIcs(
  event: {
    _id: string;
    title: string;
    description?: string | null;
    starts_at: string;
    ends_at?: string | null;
    repeat?: string | null;
    status?: string | null;
    time_zone?: string | null;
  },
  place: string | undefined,
  url: string,
  now = new Date(),
): string {
  const start = new Date(event.starts_at);
  // calendars want an end: without one, an hour
  const end = event.ends_at
    ? new Date(event.ends_at)
    : new Date(start.getTime() + 3600_000);
  const rule = event.repeat ? RRULE[event.repeat] : undefined;
  const zone = rule ? event.time_zone : undefined;
  const localStart = zone ? localStamp(start, zone) : undefined;
  const localEnd = zone ? localStamp(end, zone) : undefined;
  const local = !!(zone && localStart && localEnd);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Zrzur//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event._id}@zrzur`,
    `DTSTAMP:${utcStamp(now)}`,
    local ? `DTSTART;TZID=${zone}:${localStart}` : `DTSTART:${utcStamp(start)}`,
    local ? `DTEND;TZID=${zone}:${localEnd}` : `DTEND:${utcStamp(end)}`,
    `SUMMARY:${icsText(event.title)}`,
  ];
  const description = [event.description?.trim(), url]
    .filter(Boolean)
    .join("\n\n");
  lines.push(`DESCRIPTION:${icsText(description)}`);
  if (place) lines.push(`LOCATION:${icsText(place)}`);
  lines.push(`URL:${url}`);
  if (rule) lines.push(`RRULE:${rule}`);
  if (event.status === "Cancelled") lines.push("STATUS:CANCELLED");
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** A file name a calendar file can have on every system */
export function icsFileName(title: string) {
  const clean = title
    .normalize("NFKC")
    // control characters are not allowed in file names on any system
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return `${clean || "event"}.ics`;
}
