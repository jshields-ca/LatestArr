// One way to write dates across the app (#332), in the viewer's own locale,
// and in the time zone and clock they chose in Edit profile (#496).

type DateInput = string | number | Date;

interface DatePreferences {
  timeZone?: string;
  hour12?: boolean;
}

let preferences: DatePreferences = {};

function knownTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Sets the time zone and clock every date here is written in, from the
 * signed-in person's settings. A zone this browser doesn't know is left
 * out, so dates fall back to the browser's own rather than failing.
 */
export function setDatePreferences(
  input: { timeZone: string | null; timeFormat: "auto" | "12h" | "24h" } | null | undefined,
): void {
  preferences = {
    ...(input?.timeZone && knownTimeZone(input.timeZone) ? { timeZone: input.timeZone } : {}),
    ...(input?.timeFormat === "12h" ? { hour12: true } : input?.timeFormat === "24h" ? { hour12: false } : {}),
  };
}

function zone(): Intl.DateTimeFormatOptions {
  return preferences.timeZone ? { timeZone: preferences.timeZone } : {};
}

function clock(): Intl.DateTimeFormatOptions {
  return preferences.hour12 === undefined ? {} : { hour12: preferences.hour12 };
}

/** The calendar day a moment falls on where the viewer is, as "2026-11-08". */
export function dayKey(value: DateInput): string {
  // en-CA writes dates as YYYY-MM-DD.
  return new Date(value).toLocaleDateString("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", ...zone() });
}

function sameYear(a: Date, b: Date): boolean {
  return dayKey(a).slice(0, 4) === dayKey(b).slice(0, 4);
}

/**
 * A date and time for reading at a glance: "Sun, Nov 8, 9:46 PM". No
 * seconds, and the year only when it isn't this one.
 */
export function formatDateTime(value: DateInput, now: Date = new Date()): string {
  const date = new Date(value);
  return date.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear(date, now) ? {} : { year: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
    ...zone(),
    ...clock(),
  });
}

/** The same moment in full, to the second and with its time zone, for a tooltip. */
export function formatExactDateTime(value: DateInput): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: "full", timeStyle: "long", ...zone(), ...clock() });
}

/** A time of day to the second, on the 24-hour clock, for log lines. */
export function formatLogClock(value: DateInput): string {
  return new Date(value).toLocaleTimeString(undefined, { hour12: false, ...zone() });
}

/**
 * A day on its own, for a heading over that day's entries (#454): "Today",
 * "Yesterday", then "Saturday, November 14", with the year only when it
 * isn't this one.
 */
export function formatDay(value: DateInput, now: Date = new Date()): string {
  const date = new Date(value);
  const startOf = (day: Date) => {
    const [year, month, dayOfMonth] = dayKey(day).split("-").map(Number);
    return Date.UTC(year!, month! - 1, dayOfMonth!);
  };
  const daysAgo = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    ...(sameYear(date, now) ? {} : { year: "numeric" }),
    ...zone(),
  });
}

/** Whether two moments fall on the same day, where the viewer is. */
export function isSameDay(a: DateInput, b: DateInput): boolean {
  return dayKey(a) === dayKey(b);
}

/** A date with no time: "Nov 8, 2026". */
export function formatDate(value: DateInput): string {
  return new Date(value).toLocaleDateString(undefined, { dateStyle: "medium", ...zone() });
}
