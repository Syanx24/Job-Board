import { describe, expect, it, vi } from "vitest";
import type { GoogleGenAI } from "@google/genai";
import { classifyEmail } from "../lib/llm/classify";
import { detectBulkMail, reconcileClassification } from "../lib/llm/stages";
import { parseEmail } from "../lib/gmail/parseEmail";
import fixtures from "./fixtures/labeled-emails.json";

const email = fixtures[1].email;
const interview = {
  is_job_related: true,
  company: "North",
  role: "Engineer",
  status: "interview" as const,
  confidence: 0.94,
  date_kind: "scheduled" as const,
  date_phrase: "Dec 10",
  time_phrase: null,
  timezone_phrase: null,
};

describe("classification safeguards", () => {
  it("excludes job alerts locally without dropping labeled application updates", async () => {
    for (const entry of fixtures.filter(entry => entry.expected.is_job_related)) {
      expect(detectBulkMail(entry.email)).toBeNull();
    }
    const generateContent = vi.fn();
    const client = { models: { generateContent } } as unknown as GoogleGenAI;
    const alert = fixtures.find(f => f.email.subject.startsWith("15 new"))!;
    await expect(classifyEmail(alert.email, client)).resolves.toMatchObject({
      ok: true, data: { status: null, is_job_related: false },
    });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it.each([
    ["We will not be moving forward with your candidacy.", "rejected"],
    ["We have decided to proceed with other candidates.", "rejected"],
    ["We are delighted to offer you the position of Engineer.", "offer"],
    ["Please complete the coding assessment before we schedule an interview.", "assessment"],
  ])("uses the new decision instead of a stale interview subject: %s", (body, status) => {
    expect(reconcileClassification({ ...email, body }, interview, false))
      .toMatchObject({ status, date_kind: "none", date_phrase: null });
  });

  it("does not treat a possible offer as an actual offer", () => {
    const body = "Please schedule your interview. If selected, we may offer you a role.";
    expect(reconcileClassification({ ...email, body }, { ...interview, status: "offer" }, false).status).toBe("interview");
  });

  it("requires review for an offer based only on a benefits description", () => {
    const body = "We offer great benefits. Your application is under review.";
    const prediction = reconcileClassification({ ...email, body }, { ...interview, status: "offer" }, false);
    expect(prediction.confidence).toBeLessThan(0.7);
  });

  it("routes a group shortlist to manual review even with high model confidence", () => {
    const notice = fixtures.find(f => f.id === "student-shortlist-many-20")!;
    expect(reconcileClassification(notice.email, {
      ...interview, email_kind: "campus_opportunity", status: "assessment",
    }, true).confidence).toBeLessThan(0.7);
  });

  it("discards quoted decisions and uses the actual HTML when plain text is blank", () => {
    const part = (mimeType: string, content: string) => ({
      mimeType, body: { data: Buffer.from(content).toString("base64url") },
    });
    const parsed = parseEmail({ payload: { parts: [
      part("text/plain", "  "),
      part("text/html", "<p>Pick a time for your interview.</p><blockquote>Your application was rejected</blockquote>"),
    ] } });
    expect(parsed.body).toBe("Pick a time for your interview.");
    expect(reconcileClassification(parsed, interview, false).status).toBe("interview");
  });

  it("requests structured JSON and recovers from a malformed first response", async () => {
    const generateContent = vi.fn().mockResolvedValueOnce({ text: "{}" })
      .mockResolvedValueOnce({ text: JSON.stringify(interview) });
    const client = { models: { generateContent } } as unknown as GoogleGenAI;
    await expect(classifyEmail(email, client)).resolves.toMatchObject({
      ok: true, data: { status: "interview" },
    });
    expect(generateContent.mock.calls[0][0].config.responseJsonSchema.required).toContain("status");
  });

  it("recovers from temporary model overload with one delayed retry", async () => {
    vi.useFakeTimers();
    try {
      const generateContent = vi.fn().mockRejectedValueOnce(new Error("503 unavailable"))
        .mockResolvedValueOnce({ text: JSON.stringify(interview) });
      const client = { models: { generateContent } } as unknown as GoogleGenAI;
      const result = classifyEmail(email, client);
      await vi.advanceTimersByTimeAsync(900);
      expect(generateContent).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1100);
      await expect(result).resolves.toMatchObject({ ok: true });
      expect(generateContent).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets the queue handle a quota error without an immediate retry", async () => {
    const generateContent = vi.fn().mockRejectedValue(new Error("429 quota exceeded"));
    const client = { models: { generateContent } } as unknown as GoogleGenAI;
    await expect(classifyEmail(email, client)).resolves.toMatchObject({ ok: false, transient: true });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});
