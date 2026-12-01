/**
 * `<t:SECONDS>` or `<t:SECONDS:FORMAT>` in a message (web
 * markdown/plugins/timestampFormat.ts): a moment shown in the reader's own
 * time zone and language. FORMAT is one letter:
 *
 * - `t` short time (16:20), `T` long time (16:20:30)
 * - `d` short date (20/04/2021), `D` long date (20 April 2021)
 * - `f` date and time (the default), `F` with the weekday
 * - `s` short date and time (20/04/2021 16:20), `S` with seconds
 * - `R` relative (in 2 hours, 3 days ago)
 *
 * The web formats with dayjs (en is en-gb); the phone uses Intl with the
 * same locale choice (chat/time.ts dateLocale), in the device's time zone.
 */
import { useSyncExternalStore } from "react";

import { dateLocale, dateTimeFormat, intlLocale, relativeTimeFormat } from "../time";

export const TIMESTAMP_FORMATS = ["t", "T", "d", "D", "f", "F", "s", "S", "R"] as const;
export type TimestampFormat = (typeof TIMESTAMP_FORMATS)[number];

/** The largest moment a JavaScript date can hold, in seconds */
const MAX_SECONDS = 8_640_000_000_000 / 1000;

/** Seconds from a message, or undefined when they are not a real moment */
export function timestampSeconds(text: string): number | undefined {
  if (!/^[0-9]{1,16}$/.test(text)) return undefined;
  const seconds = Number(text);
  return Number.isSafeInteger(seconds) && seconds <= MAX_SECONDS ? seconds : undefined;
}

/** The format letter, or the default for a missing or unknown one */
export function timestampFormat(letter: string | undefined): TimestampFormat {
  return (TIMESTAMP_FORMATS as readonly string[]).includes(letter ?? "") ? (letter as TimestampFormat) : "f";
}

const fmt = (locale: string, options: Intl.DateTimeFormatOptions) => dateTimeFormat(dateLocale(locale), options);

const TIME: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
const TIME_SECONDS: Intl.DateTimeFormatOptions = { ...TIME, second: "2-digit" };
const SHORT_DATE: Intl.DateTimeFormatOptions = { year: "numeric", month: "2-digit", day: "2-digit" };
const LONG_DATE: Intl.DateTimeFormatOptions = { year: "numeric", month: "long", day: "numeric" };

/** dayjs fromNow's steps (relativeTime thresholds), written with Intl */
export function relativeMoment(ms: number, now: number, locale: string): string {
  const diff = ms - now;
  const abs = Math.abs(diff);
  const sec = abs / 1000;
  const min = sec / 60;
  const hour = min / 60;
  const day = hour / 24;
  const rtf = relativeTimeFormat(intlLocale(locale), { numeric: "auto" });
  const sign = diff < 0 ? -1 : 1;
  const out = (value: number, unit: Intl.RelativeTimeFormatUnit) => rtf.format(sign * Math.max(1, Math.round(value)), unit);
  if (sec < 45) return relativeTimeFormat(intlLocale(locale), { numeric: "always" }).format(sign * Math.max(1, Math.round(sec)), "second");
  if (min < 45) return out(min, "minute");
  if (hour < 22) return out(hour, "hour");
  if (day < 26) return out(day, "day");
  if (day < 320) return out(day / 30.4, "month");
  return out(day / 365, "year");
}

/** The text a timestamp shows, in the reader's language and time zone */
export function formatTimestamp(seconds: number, format: TimestampFormat, locale: string, now = Date.now()): string {
  const date = new Date(seconds * 1000);
  switch (format) {
    case "t":
      return fmt(locale, TIME).format(date);
    case "T":
      return fmt(locale, TIME_SECONDS).format(date);
    case "d":
      return fmt(locale, SHORT_DATE).format(date);
    case "D":
      return fmt(locale, LONG_DATE).format(date);
    case "F":
      return fmt(locale, { weekday: "long", ...LONG_DATE, ...TIME }).format(date);
    case "s":
      return `${fmt(locale, SHORT_DATE).format(date)} ${fmt(locale, TIME).format(date)}`;
    case "S":
      return `${fmt(locale, SHORT_DATE).format(date)} ${fmt(locale, TIME_SECONDS).format(date)}`;
    case "R":
      return relativeMoment(date.getTime(), now, locale);
    default:
      return fmt(locale, { ...LONG_DATE, ...TIME }).format(date);
  }
}

/** The full moment, read out and shown on a tap (the web's tooltip) */
export function timestampTitle(seconds: number, locale: string): string {
  return formatTimestamp(seconds, "F", locale);
}

/*
 * One clock for every relative timestamp on screen: it ticks every 30 s
 * while at least one is shown and stops when the last one goes away.
 */
let tick = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => {
    tick += 1;
    for (const l of listeners) l();
  }, 30_000);
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}
const noop = () => () => {};
const read = () => tick;

/** Re-render with the shared clock (only when `on`, for relative times) */
export function useRelativeClock(on: boolean): number {
  return useSyncExternalStore(on ? subscribe : noop, read, read);
}

/** For tests: whether the shared clock runs */
export function relativeClockRunning() {
  return timer !== undefined;
}
