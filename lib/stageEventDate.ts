import { parseUtcDate, parseValidDate } from "./eventDate";
import type { ApplicationStatus } from "./status";

export const DATED_STAGES = ["campus_drive", "assessment", "interview"] as const;
export type DatedStage = (typeof DATED_STAGES)[number];
export type StageDateSource = "email" | "user";

export interface StageDateInfo {
  stage: DatedStage;
  eventAt: string;
  hasTime: boolean;
  source: StageDateSource;
}

export interface ParsedStageDate {
  eventAt: Date;
  hasTime: boolean;
}

export function isDatedStage(status: ApplicationStatus): status is DatedStage {
  return (
    status === "campus_drive" ||
    status === "assessment" ||
    status === "interview"
  );
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function hasExplicitTime(value: string): boolean {
  return /(?:T\d{2}:\d{2}|\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\b\d{1,2}:\d{2}\b)/i.test(
    value
  );
}

/**
 * Safely parses an `event_date` string extracted by the classifier or regex fallback.
 * Returns `null` when missing, `"today"`, or unparseable — never falls back to `now` or `emailDate`.
 */
export function parseClassifierEventDate(
  rawEventDate: string | null | undefined
): ParsedStageDate | null {
  const raw = rawEventDate?.trim() ?? "";
  if (!raw || /\btoday\b/i.test(raw)) {
    return null;
  }

  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (isoDateOnly) {
    const year = Number(isoDateOnly[1]);
    const month = Number(isoDateOnly[2]);
    const day = Number(isoDateOnly[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return null;
    }
    return {
      eventAt: new Date(Date.UTC(year, month - 1, day, 0, 0, 0)),
      hasTime: false,
    };
  }

  const parsed = parseValidDate(raw);
  if (!parsed) {
    return null;
  }

  if (!hasExplicitTime(raw)) {
    return {
      eventAt: new Date(
        Date.UTC(
          parsed.getFullYear(),
          parsed.getMonth(),
          parsed.getDate(),
          0,
          0,
          0
        )
      ),
      hasTime: false,
    };
  }

  return {
    eventAt: parsed,
    hasTime: true,
  };
}

/**
 * Parses user-entered date (`YYYY-MM-DD`) and optional 24h time (`HH:MM`).
 * Past dates are allowed. Returns `null` if invalid.
 */
export function parseUserStageDateInput(
  dateStr: string,
  timeStr?: string | null
): ParsedStageDate | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!dateMatch) {
    return null;
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }

  const trimmedTime = timeStr?.trim() ?? "";
  if (!trimmedTime) {
    return {
      eventAt: new Date(Date.UTC(year, month - 1, day, 0, 0, 0)),
      hasTime: false,
    };
  }

  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trimmedTime);
  if (!timeMatch) {
    return null;
  }

  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  return {
    eventAt: new Date(year, month - 1, day, hours, minutes, 0),
    hasTime: true,
  };
}

/**
 * Formats a stage event date for the compact single-line card chip.
 */
export function formatStageDateChip(
  stageDate: StageDateInfo | null | undefined
): string | null {
  if (!stageDate) {
    return null;
  }

  const date = parseUtcDate(stageDate.eventAt);
  if (!date) {
    return null;
  }

  if (!stageDate.hasTime) {
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }

  const monthDay = date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  const time = date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: date.getMinutes() !== 0 ? "2-digit" : undefined,
  });
  return `${monthDay}, ${time}`;
}

export function toDateInputValue(
  stageDate: StageDateInfo | null | undefined
): string {
  if (!stageDate) return "";
  const date = parseUtcDate(stageDate.eventAt);
  if (!date) return "";

  if (!stageDate.hasTime) {
    return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(
      date.getUTCDate()
    )}`;
  }

  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate()
  )}`;
}

export function toTimeInputValue(
  stageDate: StageDateInfo | null | undefined
): string {
  if (!stageDate || !stageDate.hasTime) return "";
  const date = parseUtcDate(stageDate.eventAt);
  if (!date) return "";

  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export type CampusDeadlineTone = "today" | "soon" | "past" | "upcoming";

export interface CampusDeadlineChipInfo {
  label: string;
  tone: CampusDeadlineTone;
}

/**
 * Formats a `campus_drive` deadline chip (`"Register by Mon 30 Nov"` or `"Deadline passed"`)
 * and determines its urgency tone relative to `now`:
 * - `past`: before today's calendar date
 * - `today`: today's calendar date
 * - `soon`: within 1–2 days
 * - `upcoming`: 3+ days away
 */
export function formatCampusDeadlineChip(
  stageDate: StageDateInfo | null | undefined,
  now: Date = new Date()
): CampusDeadlineChipInfo | null {
  if (!stageDate) {
    return null;
  }

  const date = parseUtcDate(stageDate.eventAt);
  if (!date) {
    return null;
  }

  const eventDayMs = stageDate.hasTime
    ? Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
    : Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

  const todayDayMs = Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffDays = Math.round((eventDayMs - todayDayMs) / 86_400_000);

  if (diffDays < 0) {
    return { label: "Deadline passed", tone: "past" };
  }

  const timeZone = stageDate.hasTime ? undefined : "UTC";
  const weekday = date.toLocaleDateString("en-US", {
    weekday: "short",
    timeZone,
  });
  const day = date.toLocaleDateString("en-US", {
    day: "numeric",
    timeZone,
  });
  const month = date.toLocaleDateString("en-US", {
    month: "short",
    timeZone,
  });
  const label = `Register by ${weekday} ${day} ${month}`;

  if (diffDays === 0) {
    return { label, tone: "today" };
  }
  if (diffDays <= 2) {
    return { label, tone: "soon" };
  }
  return { label, tone: "upcoming" };
}
