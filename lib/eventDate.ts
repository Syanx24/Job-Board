import type { ApplicationStatus } from "./status";

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function stripOrdinals(value: string): string {
  return value.replace(/\b(\d{1,2})(st|nd|rd|th)\b/gi, "$1");
}

function hasExplicitTime(value: string): boolean {
  return /(?:T\d{2}:\d{2}|\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\b\d{1,2}:\d{2}\b)/i.test(
    value
  );
}

export function parseValidDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const normalized = stripOrdinals(trimmed);
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseTimeParts(
  timeStr: string | undefined
): { hours: number; minutes: number } | null {
  if (!timeStr) return null;
  const match = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(timeStr.trim());
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3]?.toLowerCase();

  if (meridiem === "pm" && hours < 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;

  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

/**
 * Deterministic fallback to extract an assessment/interview date (and optional
 * time) from email subject/body when the LLM returns `event_date: null`.
 */
export function extractEventDateFromText(
  text: string,
  referenceDate: Date | null = null
): string | null {
  if (!text) return null;
  const cleaned = stripOrdinals(text);
  const fallbackYear = (referenceDate ?? new Date()).getFullYear();

  const timePattern =
    "(?:\\s*(?:at|@|,)?\\s*(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)|\\d{1,2}:\\d{2}))?";

  // 1. ISO date: 2026-12-05
  const isoMatch = new RegExp(
    `\\b(\\d{4})-(\\d{2})-(\\d{2})\\b${timePattern}`,
    "i"
  ).exec(cleaned);
  if (isoMatch) {
    const [, y, m, d, t] = isoMatch;
    const time = parseTimeParts(t);
    if (time) {
      return `${y}-${m}-${d}T${pad2(time.hours)}:${pad2(time.minutes)}:00`;
    }
    return `${y}-${m}-${d}`;
  }

  // 2. Day Month [Year]: "5 December 2026" or "5 Dec"
  const monthNames = Object.keys(MONTH_INDEX).join("|");
  const dmyRegex = new RegExp(
    `\\b(\\d{1,2})\\s+(${monthNames})(?:,?\\s+(\\d{4}))?\\b${timePattern}`,
    "i"
  );
  const dmyMatch = dmyRegex.exec(cleaned);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = MONTH_INDEX[dmyMatch[2].toLowerCase()];
    const year = dmyMatch[3] ? Number(dmyMatch[3]) : fallbackYear;
    if (month !== undefined && day >= 1 && day <= 31) {
      const time = parseTimeParts(dmyMatch[4]);
      const base = `${year}-${pad2(month + 1)}-${pad2(day)}`;
      return time
        ? `${base}T${pad2(time.hours)}:${pad2(time.minutes)}:00`
        : base;
    }
  }

  // 3. Month Day[, Year]: "December 5, 2026" or "Dec 5"
  const mdyRegex = new RegExp(
    `\\b(${monthNames})\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?\\b${timePattern}`,
    "i"
  );
  const mdyMatch = mdyRegex.exec(cleaned);
  if (mdyMatch) {
    const month = MONTH_INDEX[mdyMatch[1].toLowerCase()];
    const day = Number(mdyMatch[2]);
    const year = mdyMatch[3] ? Number(mdyMatch[3]) : fallbackYear;
    if (month !== undefined && day >= 1 && day <= 31) {
      const time = parseTimeParts(mdyMatch[4]);
      const base = `${year}-${pad2(month + 1)}-${pad2(day)}`;
      return time
        ? `${base}T${pad2(time.hours)}:${pad2(time.minutes)}:00`
        : base;
    }
  }

  return null;
}

/**
 * Resolves the timestamp to store for a classified email.
 * - For `assessment` / `interview`: uses `eventDate` if present; if `eventDate`
 *   says "today" or is missing/unparseable, falls back to the day/time the
 *   email was received (`emailDate`).
 * - Date-only strings without an explicit time resolve to local midnight
 *   (`00:00:00`) so the UI renders the calendar day cleanly without a fake time.
 */
export function resolveClassificationDate(
  eventDate: string | null | undefined,
  emailDate: string | null | undefined,
  status: ApplicationStatus
): Date {
  const parsedEmailDate = parseValidDate(emailDate);

  if (status === "assessment" || status === "interview") {
    const rawEvent = eventDate?.trim() ?? "";
    if (rawEvent && !/\btoday\b/i.test(rawEvent)) {
      const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawEvent);
      if (dateOnlyMatch) {
        return new Date(
          Number(dateOnlyMatch[1]),
          Number(dateOnlyMatch[2]) - 1,
          Number(dateOnlyMatch[3]),
          0,
          0,
          0
        );
      }

      const parsedEventDate = parseValidDate(rawEvent);
      if (parsedEventDate) {
        if (!hasExplicitTime(rawEvent)) {
          return new Date(
            parsedEventDate.getFullYear(),
            parsedEventDate.getMonth(),
            parsedEventDate.getDate(),
            0,
            0,
            0
          );
        }
        return parsedEventDate;
      }
    }

    return parsedEmailDate ?? new Date();
  }

  return parsedEmailDate ?? new Date();
}

export function parseUtcDate(
  isoDate: string | null | undefined
): Date | null {
  if (!isoDate) return null;
  const trimmed = isoDate.trim();
  if (!trimmed) return null;

  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const normalized = hasTimezone
    ? trimmed
    : `${trimmed.replace(" ", "T")}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatRelativeTime(
  isoDate: string | null | undefined,
  nowMs = Date.now()
): string {
  const date = parseUtcDate(isoDate);
  if (!date) {
    return "recently";
  }
  const diffMs = nowMs - date.getTime();
  if (diffMs < 0) {
    return "recently";
  }
  const diffMins = Math.floor(diffMs / (1000 * 60));
  if (diffMins < 1) {
    return "just now";
  }
  if (diffMins < 60) {
    return `${diffMins}m ago`;
  }
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
