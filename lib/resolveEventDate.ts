import type { DateKind } from "./llm/schema";

export interface ResolveEventDateInput {
  date_phrase: string | null;
  time_phrase: string | null;
  timezone_phrase: string | null;
  date_kind: DateKind;
  emailSentDate: string | Date | null | undefined;
  userTimezone?: string | null;
}

export type ResolveEventDateOutput =
  | { hasDate: false }
  | {
      hasDate: true;
      eventAt: Date;
      hasTime: boolean;
      kind: "scheduled" | "deadline";
    };

type TimeZoneSpec =
  | { type: "iana"; zone: string }
  | { type: "offset"; offsetMinutes: number };

const MONTH_INDEX: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WEEKDAY_INDEX: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

const TIMEZONE_ABBREV_MAP: Record<string, TimeZoneSpec> = {
  UTC: { type: "offset", offsetMinutes: 0 },
  GMT: { type: "offset", offsetMinutes: 0 },
  Z: { type: "offset", offsetMinutes: 0 },
  IST: { type: "offset", offsetMinutes: 330 },
  PST: { type: "offset", offsetMinutes: -480 },
  PDT: { type: "offset", offsetMinutes: -420 },
  PT: { type: "iana", zone: "America/Los_Angeles" },
  MST: { type: "offset", offsetMinutes: -420 },
  MDT: { type: "offset", offsetMinutes: -360 },
  MT: { type: "iana", zone: "America/Denver" },
  CST: { type: "offset", offsetMinutes: -360 },
  CDT: { type: "offset", offsetMinutes: -300 },
  CT: { type: "iana", zone: "America/Chicago" },
  EST: { type: "offset", offsetMinutes: -300 },
  EDT: { type: "offset", offsetMinutes: -240 },
  ET: { type: "iana", zone: "America/New_York" },
  BST: { type: "offset", offsetMinutes: 60 },
  CET: { type: "offset", offsetMinutes: 60 },
  CEST: { type: "offset", offsetMinutes: 120 },
  SGT: { type: "offset", offsetMinutes: 480 },
  AEST: { type: "offset", offsetMinutes: 600 },
  AEDT: { type: "offset", offsetMinutes: 660 },
};

function isValidIanaZone(zone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function parseTimeZoneSpec(raw: string | null | undefined): TimeZoneSpec | null {
  const trimmed = raw?.trim().replace(/^\((.+)\)$/, "$1").trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  if (upper in TIMEZONE_ABBREV_MAP) {
    return TIMEZONE_ABBREV_MAP[upper];
  }

  const offsetMatch = /^(?:UTC|GMT)?\s*([+-])(\d{1,2})(?::?(\d{2}))?$/i.exec(
    trimmed
  );
  if (offsetMatch) {
    const sign = offsetMatch[1] === "-" ? -1 : 1;
    const hours = Number(offsetMatch[2]);
    const mins = offsetMatch[3] ? Number(offsetMatch[3]) : 0;
    if (hours <= 14 && mins <= 59) {
      return { type: "offset", offsetMinutes: sign * (hours * 60 + mins) };
    }
  }

  if (isValidIanaZone(trimmed)) {
    return { type: "iana", zone: trimmed };
  }

  return null;
}

function extractEmailHeaderOffsetSpec(
  emailSentDate: string | Date
): TimeZoneSpec | null {
  if (typeof emailSentDate !== "string") return null;
  const trimmed = emailSentDate.trim();
  const offsetMatch = /([+-]\d{2}:?\d{2}|Z|GMT|UTC)$/i.exec(trimmed);
  if (!offsetMatch) return null;
  return parseTimeZoneSpec(offsetMatch[1]);
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function addCalendarDays(
  year: number,
  month: number,
  day: number,
  deltaDays: number
): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function compareCalendarDates(
  a: { year: number; month: number; day: number },
  b: { year: number; month: number; day: number }
): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function getZonedDateParts(
  instant: Date,
  tz: TimeZoneSpec
): { year: number; month: number; day: number; weekday: number } {
  if (tz.type === "offset") {
    const shifted = new Date(instant.getTime() + tz.offsetMinutes * 60_000);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      weekday: shifted.getUTCDay(),
    };
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: tz.zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
  const parts = formatter.formatToParts(instant);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  const weekdayStr = (
    parts.find((p) => p.type === "weekday")?.value ?? ""
  ).toLowerCase();
  const weekday = WEEKDAY_INDEX[weekdayStr] ?? 0;

  return { year, month, day, weekday };
}

function getIanaOffsetMinutes(instant: Date, zone: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(instant);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === "minute")?.value);
  const second = Number(parts.find((p) => p.type === "second")?.value);

  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

function zonedWallClockToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  tz: TimeZoneSpec
): Date {
  if (tz.type === "offset") {
    return new Date(
      Date.UTC(year, month - 1, day, hour, minute, 0) -
        tz.offsetMinutes * 60_000
    );
  }

  const guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0);
  const offset1 = getIanaOffsetMinutes(new Date(guessUtcMs), tz.zone);
  const candidate = guessUtcMs - offset1 * 60_000;
  const offset2 = getIanaOffsetMinutes(new Date(candidate), tz.zone);
  return new Date(guessUtcMs - offset2 * 60_000);
}

function parseTimePhrase(rawTime: string): {
  hour: number;
  minute: number;
  embeddedTz: TimeZoneSpec | null;
} | null {
  let cleaned = rawTime.trim();
  if (!cleaned) return null;

  let embeddedTz: TimeZoneSpec | null = null;
  const trailingTzMatch =
    /\s+\(?([A-Za-z]{1,5}|(?:UTC|GMT)?[+-]\d{1,2}:?\d{0,2})\)?$/.exec(
      cleaned
    );
  if (trailingTzMatch) {
    const token = trailingTzMatch[1];
    if (!/^(?:am|pm)$/i.test(token)) {
      const parsedTz = parseTimeZoneSpec(token);
      if (parsedTz) {
        embeddedTz = parsedTz;
        cleaned = cleaned.slice(0, trailingTzMatch.index).trim();
      }
    }
  }

  // 12-hour format: "3 PM", "11:30 am", "3pm"
  const twelveHour = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(cleaned);
  if (twelveHour) {
    let hour = Number(twelveHour[1]);
    const minute = twelveHour[2] ? Number(twelveHour[2]) : 0;
    const meridiem = twelveHour[3].toLowerCase();
    if (hour < 1 || hour > 12 || minute > 59) return null;
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    return { hour, minute, embeddedTz };
  }

  // 24-hour format: "14:00", "09:30"
  const twentyFourHour = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(cleaned);
  if (twentyFourHour) {
    return {
      hour: Number(twentyFourHour[1]),
      minute: Number(twentyFourHour[2]),
      embeddedTz,
    };
  }

  return null;
}

function stripOrdinals(value: string): string {
  return value.replace(/\b(\d{1,2})(st|nd|rd|th)\b/gi, "$1");
}

function resolveCalendarDateFromPhrase(
  rawPhrase: string,
  emailDateInUserTz: {
    year: number;
    month: number;
    day: number;
    weekday: number;
  }
): { year: number; month: number; day: number; forceDateOnly?: boolean } | null {
  const cleaned = stripOrdinals(rawPhrase.trim()).replace(/\s+/g, " ");
  if (!cleaned) return null;

  // Reject vague or multi-option phrases
  if (
    /\b(or|between|soon|shortly|tbd|tentative|next week|this week|few days)\b/i.test(
      cleaned
    )
  ) {
    return null;
  }

  // 1. "within N days"
  const withinMatch = /\bwithin\s+(\d{1,3})\s+days?\b/i.exec(cleaned);
  if (withinMatch) {
    const days = Number(withinMatch[1]);
    if (!Number.isInteger(days) || days < 0 || days > 365) return null;
    return {
      ...addCalendarDays(
        emailDateInUserTz.year,
        emailDateInUserTz.month,
        emailDateInUserTz.day,
        days
      ),
      forceDateOnly: true,
    };
  }

  // 2. Relative same-day / next-day phrases
  if (/^(?:today|this morning|this afternoon)$/i.test(cleaned)) {
    return {
      year: emailDateInUserTz.year,
      month: emailDateInUserTz.month,
      day: emailDateInUserTz.day,
    };
  }
  if (/^(?:tonight|this evening)$/i.test(cleaned)) {
    return {
      year: emailDateInUserTz.year,
      month: emailDateInUserTz.month,
      day: emailDateInUserTz.day,
    };
  }
  if (/^tomorrow$/i.test(cleaned)) {
    return addCalendarDays(
      emailDateInUserTz.year,
      emailDateInUserTz.month,
      emailDateInUserTz.day,
      1
    );
  }

  // 3. Weekday names: "this Friday", "on Monday", "next Monday", "Friday"
  const weekdayNames = Object.keys(WEEKDAY_INDEX).join("|");
  const weekdayMatch = new RegExp(
    `^(?:(this|next|on)\\s+)?(${weekdayNames})$`,
    "i"
  ).exec(cleaned);
  if (weekdayMatch) {
    const qualifier = weekdayMatch[1]?.toLowerCase() ?? "";
    const targetDow = WEEKDAY_INDEX[weekdayMatch[2].toLowerCase()];
    if (targetDow === undefined) return null;

    let delta = (targetDow - emailDateInUserTz.weekday + 7) % 7;
    if (qualifier === "next") {
      if (delta === 0) {
        delta = 7;
      } else if (
        targetDow > emailDateInUserTz.weekday &&
        emailDateInUserTz.weekday !== 0
      ) {
        delta += 7;
      }
    }

    return addCalendarDays(
      emailDateInUserTz.year,
      emailDateInUserTz.month,
      emailDateInUserTz.day,
      delta
    );
  }

  // 4. ISO YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(cleaned);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return { year, month, day };
  }

  // 5. Numeric slash/dash dates (reject ambiguous A/B where both <= 12 and A !== B)
  const numericMatch = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/.exec(
    cleaned
  );
  if (numericMatch) {
    const first = Number(numericMatch[1]);
    const second = Number(numericMatch[2]);
    const rawYear = numericMatch[3];
    let month: number;
    let day: number;

    if (first <= 12 && second <= 12) {
      if (first !== second) return null;
      month = first;
      day = second;
    } else if (first > 12 && second <= 12) {
      day = first;
      month = second;
    } else if (second > 12 && first <= 12) {
      month = first;
      day = second;
    } else {
      return null;
    }

    if (rawYear) {
      const year =
        rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear);
      if (!isValidCalendarDate(year, month, day)) return null;
      return { year, month, day };
    }

    let year = emailDateInUserTz.year;
    if (
      compareCalendarDates(
        { year, month, day },
        {
          year: emailDateInUserTz.year,
          month: emailDateInUserTz.month,
          day: emailDateInUserTz.day,
        }
      ) < 0
    ) {
      year += 1;
    }
    if (!isValidCalendarDate(year, month, day)) return null;
    return { year, month, day };
  }

  // 6. Month-name dates: "10 Dec", "10 December 2026", "December 10, 2026"
  const monthNames = Object.keys(MONTH_INDEX).join("|");
  const dmyMatch = new RegExp(
    `^(\\d{1,2})\\s+(${monthNames})(?:,?\\s+(\\d{4}))?$`,
    "i"
  ).exec(cleaned);
  const mdyMatch = new RegExp(
    `^(${monthNames})\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?$`,
    "i"
  ).exec(cleaned);

  const monthMatch = dmyMatch ?? mdyMatch;
  if (monthMatch) {
    const day = Number(dmyMatch ? dmyMatch[1] : mdyMatch?.[2]);
    const monthStr = (dmyMatch ? dmyMatch[2] : mdyMatch?.[1])?.toLowerCase();
    const month = monthStr ? MONTH_INDEX[monthStr] : undefined;
    const explicitYear = monthMatch[3] ? Number(monthMatch[3]) : null;

    if (!month) return null;

    if (explicitYear !== null) {
      if (!isValidCalendarDate(explicitYear, month, day)) return null;
      return { year: explicitYear, month, day };
    }

    let year = emailDateInUserTz.year;
    if (
      compareCalendarDates(
        { year, month, day },
        {
          year: emailDateInUserTz.year,
          month: emailDateInUserTz.month,
          day: emailDateInUserTz.day,
        }
      ) < 0
    ) {
      year += 1;
    }
    if (!isValidCalendarDate(year, month, day)) return null;
    return { year, month, day };
  }

  return null;
}

/**
 * Resolves raw date/time/timezone phrases extracted by the classifier against
 * the email's sent timestamp and the user's timezone.
 * Never throws and never falls back to `Date.now()`.
 */
export function resolveEventDate(
  input: ResolveEventDateInput
): ResolveEventDateOutput {
  try {
    if (input.date_kind === "none") {
      return { hasDate: false };
    }

    const rawDatePhrase = input.date_phrase?.trim() ?? "";
    if (!rawDatePhrase) {
      return { hasDate: false };
    }

    if (!input.emailSentDate) {
      return { hasDate: false };
    }

    const sentDate =
      input.emailSentDate instanceof Date
        ? input.emailSentDate
        : new Date(input.emailSentDate);
    if (Number.isNaN(sentDate.getTime())) {
      return { hasDate: false };
    }

    const resolvedUserTz: TimeZoneSpec =
      parseTimeZoneSpec(input.userTimezone) ?? { type: "iana", zone: "UTC" };
    const emailDateInUserTz = getZonedDateParts(sentDate, resolvedUserTz);

    const calendarDate = resolveCalendarDateFromPhrase(
      rawDatePhrase,
      emailDateInUserTz
    );
    if (!calendarDate) {
      return { hasDate: false };
    }

    const kind: "scheduled" | "deadline" =
      calendarDate.forceDateOnly && /\bwithin\b/i.test(rawDatePhrase)
        ? "deadline"
        : input.date_kind;

    const rawTimePhrase = input.time_phrase?.trim() ?? "";
    if (!rawTimePhrase || calendarDate.forceDateOnly) {
      return {
        hasDate: true,
        eventAt: new Date(
          Date.UTC(
            calendarDate.year,
            calendarDate.month - 1,
            calendarDate.day,
            0,
            0,
            0
          )
        ),
        hasTime: false,
        kind,
      };
    }

    const parsedTime = parseTimePhrase(rawTimePhrase);
    if (!parsedTime) {
      return { hasDate: false };
    }

    const explicitTz =
      parseTimeZoneSpec(input.timezone_phrase) ?? parsedTime.embeddedTz;
    const headerTz = extractEmailHeaderOffsetSpec(input.emailSentDate);
    const targetTz = explicitTz ?? headerTz ?? resolvedUserTz;

    const eventAt = zonedWallClockToUtc(
      calendarDate.year,
      calendarDate.month,
      calendarDate.day,
      parsedTime.hour,
      parsedTime.minute,
      targetTz
    );

    if (Number.isNaN(eventAt.getTime())) {
      return { hasDate: false };
    }

    return {
      hasDate: true,
      eventAt,
      hasTime: true,
      kind,
    };
  } catch {
    return { hasDate: false };
  }
}
