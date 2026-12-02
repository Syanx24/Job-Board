import { describe, expect, it } from "vitest";
import { resolveEventDate } from "../lib/resolveEventDate";

describe("resolveEventDate", () => {
  it("resolves 'today at 3 PM' to the email's day at 15:00 in userTimezone", () => {
    const res = resolveEventDate({
      date_phrase: "today",
      time_phrase: "3 PM",
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-12-02T09:00:00",
      userTimezone: "Asia/Kolkata",
    });

    expect(res).toEqual({
      hasDate: true,
      // 15:00 IST (+05:30) = 09:30 UTC
      eventAt: new Date("2026-12-02T09:30:00.000Z"),
      hasTime: true,
      kind: "scheduled",
    });
  });

  it("resolves 'today' alone to the email's date with no time", () => {
    const res = resolveEventDate({
      date_phrase: "today",
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-12-02T10:00:00Z",
      userTimezone: "UTC",
    });

    expect(res).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-02T00:00:00.000Z"),
      hasTime: false,
      kind: "scheduled",
    });
  });

  it("resolves 'today' to the email's local day when sent late at night near midnight", () => {
    // 2026-12-01T18:10:00Z is 2026-12-01 23:40 in Asia/Kolkata (+05:30)
    const lateDec1 = resolveEventDate({
      date_phrase: "today",
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-12-01T18:10:00Z",
      userTimezone: "Asia/Kolkata",
    });
    expect(lateDec1).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-01T00:00:00.000Z"),
      hasTime: false,
      kind: "scheduled",
    });

    // 2026-12-01T19:00:00Z is 2026-12-02 00:30 in Asia/Kolkata (+05:30)
    const earlyDec2 = resolveEventDate({
      date_phrase: "today",
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-12-01T19:00:00Z",
      userTimezone: "Asia/Kolkata",
    });
    expect(earlyDec2).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-02T00:00:00.000Z"),
      hasTime: false,
      kind: "scheduled",
    });
  });

  it("resolves 'tonight' without clock time as date-only", () => {
    const res = resolveEventDate({
      date_phrase: "tonight",
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-12-02T12:00:00Z",
      userTimezone: "UTC",
    });
    expect(res).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-02T00:00:00.000Z"),
      hasTime: false,
      kind: "scheduled",
    });
  });

  it("resolves 'tomorrow' relative to email sent date", () => {
    const res = resolveEventDate({
      date_phrase: "tomorrow",
      time_phrase: "11:00 AM",
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-12-02T10:00:00Z",
      userTimezone: "UTC",
    });

    expect(res).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-03T11:00:00.000Z"),
      hasTime: true,
      kind: "scheduled",
    });
  });

  it("resolves weekday names ('this Friday', 'next Monday') relative to email sent date", () => {
    // 2026-11-30 is Monday
    const thisFriday = resolveEventDate({
      date_phrase: "this Friday",
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-11-30T10:00:00Z",
      userTimezone: "UTC",
    });
    expect(thisFriday).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-04T00:00:00.000Z"),
      hasTime: false,
      kind: "scheduled",
    });

    const nextMonday = resolveEventDate({
      date_phrase: "next Monday",
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-11-30T10:00:00Z",
      userTimezone: "UTC",
    });
    expect(nextMonday).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-07T00:00:00.000Z"),
      hasTime: false,
      kind: "scheduled",
    });
  });

  it("resolves month name without year to nearest occurrence on or after email sent date", () => {
    const sameYear = resolveEventDate({
      date_phrase: "December 10th",
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-12-02T10:00:00Z",
      userTimezone: "UTC",
    });
    expect(sameYear).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-10T00:00:00.000Z"),
      hasTime: false,
      kind: "scheduled",
    });

    const rolledYear = resolveEventDate({
      date_phrase: "10 Jan",
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-12-20T10:00:00Z",
      userTimezone: "UTC",
    });
    expect(rolledYear).toEqual({
      hasDate: true,
      eventAt: new Date("2027-01-10T00:00:00.000Z"),
      hasTime: false,
      kind: "scheduled",
    });
  });

  it("returns no date for ambiguous numeric dates, multiple options, and vague wording", () => {
    expect(
      resolveEventDate({
        date_phrase: "10/12/2026",
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "scheduled",
        emailSentDate: "2026-12-02T10:00:00Z",
        userTimezone: "UTC",
      })
    ).toEqual({ hasDate: false });

    expect(
      resolveEventDate({
        date_phrase: "Dec 5 or Dec 6",
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "scheduled",
        emailSentDate: "2026-12-02T10:00:00Z",
        userTimezone: "UTC",
      })
    ).toEqual({ hasDate: false });

    expect(
      resolveEventDate({
        date_phrase: "next week",
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "scheduled",
        emailSentDate: "2026-12-02T10:00:00Z",
        userTimezone: "UTC",
      })
    ).toEqual({ hasDate: false });
  });

  it("resolves 'within 7 days' as a date-only deadline", () => {
    const res = resolveEventDate({
      date_phrase: "within 7 days",
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "deadline",
      emailSentDate: "2026-12-02T10:00:00Z",
      userTimezone: "UTC",
    });
    expect(res).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-09T00:00:00.000Z"),
      hasTime: false,
      kind: "deadline",
    });
  });

  it("prefers explicit timezone over email header offset and userTimezone", () => {
    const res = resolveEventDate({
      date_phrase: "Dec 10, 2026",
      time_phrase: "11:00 AM",
      timezone_phrase: "EST",
      date_kind: "scheduled",
      emailSentDate: "2026-12-02T10:00:00+05:30",
      userTimezone: "Asia/Kolkata",
    });

    // 11:00 AM EST (-05:00) = 16:00 UTC
    expect(res).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-10T16:00:00.000Z"),
      hasTime: true,
      kind: "scheduled",
    });
  });

  it("parses parenthesized timezones like '6:00 PM (IST)' and '(IST)'", () => {
    const fromTimePhrase = resolveEventDate({
      date_phrase: "22 December 2026",
      time_phrase: "6:00 PM (IST)",
      timezone_phrase: null,
      date_kind: "scheduled",
      emailSentDate: "2026-12-02T11:49:00Z",
      userTimezone: "UTC",
    });
    expect(fromTimePhrase).toEqual({
      hasDate: true,
      // 18:00 IST (+05:30) = 12:30 UTC
      eventAt: new Date("2026-12-22T12:30:00.000Z"),
      hasTime: true,
      kind: "scheduled",
    });

    const fromTimezonePhrase = resolveEventDate({
      date_phrase: "22 December 2026",
      time_phrase: "6:00 PM",
      timezone_phrase: "(IST)",
      date_kind: "scheduled",
      emailSentDate: "2026-12-02T11:49:00Z",
      userTimezone: "UTC",
    });
    expect(fromTimezonePhrase).toEqual({
      hasDate: true,
      eventAt: new Date("2026-12-22T12:30:00.000Z"),
      hasTime: true,
      kind: "scheduled",
    });
  });

  it("returns no date and never throws on garbage or impossible dates", () => {
    expect(
      resolveEventDate({
        date_phrase: "Feb 30, 2026",
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "scheduled",
        emailSentDate: "2026-12-02T10:00:00Z",
        userTimezone: "UTC",
      })
    ).toEqual({ hasDate: false });

    expect(
      resolveEventDate({
        date_phrase: "asdfghjkl",
        time_phrase: "99:99",
        timezone_phrase: "NOT_A_TZ",
        date_kind: "scheduled",
        emailSentDate: "2026-12-02T10:00:00Z",
        userTimezone: "Invalid/Zone",
      })
    ).toEqual({ hasDate: false });
  });
});
