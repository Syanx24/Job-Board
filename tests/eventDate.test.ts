import { describe, expect, it } from "vitest";
import {
  extractEventDateFromText,
  resolveClassificationDate,
} from "../lib/eventDate";

describe("extractEventDateFromText", () => {
  it("extracts ordinal day-month-year like '5th December 2026' without time", () => {
    const body =
      "Your interview is scheduled for 5th December 2026. Please ensure your availability.";
    expect(extractEventDateFromText(body, new Date("2026-12-01T02:59:00Z"))).toBe(
      "2026-12-05"
    );
  });

  it("extracts month-day-year with explicit time like 'December 5, 2026 at 2:30 PM'", () => {
    const body = "Assessment scheduled for December 5, 2026 at 2:30 PM.";
    expect(extractEventDateFromText(body, new Date("2026-12-01T02:59:00Z"))).toBe(
      "2026-12-05T14:30:00"
    );
  });

  it("returns null when no date is present in email text", () => {
    const body = "Thank you for applying. Complete your assessment soon.";
    expect(
      extractEventDateFromText(body, new Date("2026-12-01T02:59:00Z"))
    ).toBeNull();
  });
});

describe("resolveClassificationDate", () => {
  it("resolves date-only interview date to local midnight of that day", () => {
    const resolved = resolveClassificationDate(
      "2026-12-05",
      "2026-12-01T02:59:00.000Z",
      "interview"
    );
    expect(resolved.getFullYear()).toBe(2026);
    expect(resolved.getMonth()).toBe(11);
    expect(resolved.getDate()).toBe(5);
    expect(resolved.getHours()).toBe(0);
    expect(resolved.getMinutes()).toBe(0);
  });

  it("falls back to email received date when event_date says 'today'", () => {
    const emailReceived = "2026-11-29T10:15:00.000Z";
    const resolved = resolveClassificationDate(
      "today",
      emailReceived,
      "assessment"
    );
    expect(resolved.toISOString()).toBe(emailReceived);
  });

  it("falls back to email received date when event_date is null", () => {
    const emailReceived = "2026-11-28T08:45:00.000Z";
    const resolved = resolveClassificationDate(
      null,
      emailReceived,
      "interview"
    );
    expect(resolved.toISOString()).toBe(emailReceived);
  });
});
