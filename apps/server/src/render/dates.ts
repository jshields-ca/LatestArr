// Dates as newsletters show them, in the newsletter's own timezone when
// one is given (the server's otherwise), so the subject (subject.ts) and
// the email (mjml-template.ts) always agree. A design chooses the order
// (#390): "September 29, 2026" or "29 September 2026".

import type { DateOrder } from "./wording.js";

interface DateParts {
  year: number;
  /** 1–12 */
  month: number;
  day: number;
  /** "Sep" */
  monthShort: string;
  /** "September" */
  monthLong: string;
}

function partsOf(date: Date, timeZone?: string): DateParts {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { ...options, timeZone }).format(date);
  return {
    year: Number(format({ year: "numeric" })),
    month: Number(format({ month: "numeric" })),
    day: Number(format({ day: "numeric" })),
    monthShort: format({ month: "short" }),
    monthLong: format({ month: "long" }),
  };
}

// An unknown timezone (a typo in an old setting) falls back to the server's.
function safeTimeZone(timeZone?: string): string | undefined {
  if (!timeZone) return undefined;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return undefined;
  }
}

/** "September 29, 2026", or "29 September 2026" */
export function formatDate(date: Date, timeZone?: string, order: DateOrder = "monthFirst"): string {
  const p = partsOf(date, safeTimeZone(timeZone));
  return order === "dayFirst" ? `${p.day} ${p.monthLong} ${p.year}` : `${p.monthLong} ${p.day}, ${p.year}`;
}

/** "Sep 29", or "29 Sep" */
export function formatShortDate(date: Date, timeZone?: string, order: DateOrder = "monthFirst"): string {
  const p = partsOf(date, safeTimeZone(timeZone));
  return order === "dayFirst" ? `${p.day} ${p.monthShort}` : `${p.monthShort} ${p.day}`;
}

/** "Sep 29, 2026", or "29 Sep 2026" */
export function formatMediumDate(date: Date, timeZone?: string, order: DateOrder = "monthFirst"): string {
  const p = partsOf(date, safeTimeZone(timeZone));
  return order === "dayFirst" ? `${p.day} ${p.monthShort} ${p.year}` : `${p.monthShort} ${p.day}, ${p.year}`;
}

/** "September" and "2026" */
export function monthAndYear(date: Date, timeZone?: string): { month: string; year: string } {
  const p = partsOf(date, safeTimeZone(timeZone));
  return { month: p.monthLong, year: String(p.year) };
}

/**
 * The lookback window ending at `end`: "Sep 21 – 28, 2026", "Aug 30 – Sep 5,
 * 2026", or across years in full. Day first: "21 – 28 Sep 2026", "30 Aug –
 * 5 Sep 2026".
 */
export function formatPeriod(end: Date, days: number, timeZone?: string, order: DateOrder = "monthFirst"): string {
  const zone = safeTimeZone(timeZone);
  const start = partsOf(new Date(end.getTime() - days * 24 * 60 * 60 * 1000), zone);
  const last = partsOf(end, zone);
  if (order === "dayFirst") {
    const lastPart = `${last.day} ${last.monthShort} ${last.year}`;
    if (start.year !== last.year) return `${start.day} ${start.monthShort} ${start.year} – ${lastPart}`;
    if (start.month !== last.month) return `${start.day} ${start.monthShort} – ${lastPart}`;
    return `${start.day} – ${lastPart}`;
  }
  if (start.year !== last.year) {
    return `${start.monthShort} ${start.day}, ${start.year} – ${last.monthShort} ${last.day}, ${last.year}`;
  }
  const endPart = start.month === last.month ? `${last.day}` : `${last.monthShort} ${last.day}`;
  return `${start.monthShort} ${start.day} – ${endPart}, ${last.year}`;
}
