import { describe, expect, it } from "vitest";
import { GoogleGenAI } from "@google/genai";
import type { ParsedEmail } from "../lib/gmail/parseEmail";
import { classifyEmail } from "../lib/llm/classify";
import { resolveEventDate } from "../lib/resolveEventDate";
import labeledEmails from "./fixtures/labeled-emails.json";

interface ExpectedDate {
  hasDate: boolean;
  eventAtIso?: string;
  hasTime?: boolean;
  kind?: "scheduled" | "deadline";
}

interface LabeledEmailEntry {
  id: string;
  description: string;
  studentMode?: boolean;
  email: ParsedEmail;
  expected: {
    is_job_related: boolean;
    email_kind?: "application_update" | "campus_opportunity" | "not_job_related";
    company: string | null;
    role: string | null;
    status:
      | "campus_drive"
      | "applied"
      | "assessment"
      | "interview"
      | "offer"
      | "rejected"
      | null;
    lowConfidence?: boolean;
    date?: ExpectedDate;
  };
}

interface WrongPrediction {
  id: string;
  description: string;
  expectedJobRelated: boolean;
  predictedJobRelated: boolean | null;
  expectedStatus: string | null;
  predictedStatus: string | null;
  expectedDate: string;
  predictedDate: string;
  error?: string;
}

const runEval =
  process.env.RUN_EVAL === "true" &&
  Boolean(process.env.GEMINI_API_KEY) &&
  !process.env.GEMINI_API_KEY?.startsWith("your_gemini");

describe.skipIf(!runEval)("LLM classifier evaluation (Gemini)", () => {
  it(
    "measures precision, recall, status accuracy, date exact-match accuracy, and false date rate",
    async () => {
      const entries = labeledEmails as LabeledEmailEntry[];
      const client = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { timeout: 30_000 },
      });

      let tp = 0;
      let fp = 0;
      let fn = 0;
      let statusTotal = 0;
      let statusCorrect = 0;
      let dateTotal = 0;
      let dateExactCorrect = 0;
      let noDateTotal = 0;
      let falseDates = 0;
      let studentKindTotal = 0;
      let studentKindCorrect = 0;
      let studentNoDateTotal = 0;
      let studentFalseDates = 0;
      const wrongPredictions: WrongPrediction[] = [];

      for (const entry of entries) {
        const isStudentEntry = entry.studentMode === true;
        const res = await classifyEmail(entry.email, client, "UTC", {
          isStudent: isStudentEntry,
        });

        if (!res.ok) {
          if (isStudentEntry) {
            if (entry.expected.email_kind) studentKindTotal += 1;
            if (entry.expected.date && !entry.expected.date.hasDate) {
              studentNoDateTotal += 1;
            }
          } else {
            if (entry.expected.is_job_related) {
              fn += 1;
              statusTotal += 1;
            }
            if (entry.expected.date) {
              dateTotal += 1;
              if (!entry.expected.date.hasDate) noDateTotal += 1;
            }
          }
          wrongPredictions.push({
            id: entry.id,
            description: entry.description,
            expectedJobRelated: entry.expected.is_job_related,
            predictedJobRelated: null,
            expectedStatus: entry.expected.status,
            predictedStatus: null,
            expectedDate: entry.expected.date?.hasDate
              ? entry.expected.date.eventAtIso ?? "date"
              : "none",
            predictedDate: "error",
            error: res.error,
          });
          continue;
        }

        const pred = res.data;
        const resolved = resolveEventDate({
          date_phrase: pred.date_phrase,
          time_phrase: pred.time_phrase,
          timezone_phrase: pred.timezone_phrase,
          date_kind: pred.date_kind,
          emailSentDate: entry.email.date,
          userTimezone: "UTC",
        });

        if (isStudentEntry) {
          if (entry.expected.email_kind) {
            studentKindTotal += 1;
            const predictedKind =
              pred.email_kind ??
              (pred.is_job_related ? "application_update" : "not_job_related");
            if (predictedKind === entry.expected.email_kind) {
              studentKindCorrect += 1;
            }
          }
          if (entry.expected.date && !entry.expected.date.hasDate) {
            studentNoDateTotal += 1;
            if (resolved.hasDate) {
              studentFalseDates += 1;
            }
          }
          continue;
        }

        if (entry.expected.is_job_related && pred.is_job_related) tp += 1;
        if (!entry.expected.is_job_related && pred.is_job_related) fp += 1;
        if (entry.expected.is_job_related && !pred.is_job_related) fn += 1;

        let isWrong = pred.is_job_related !== entry.expected.is_job_related;
        if (entry.expected.is_job_related) {
          statusTotal += 1;
          if (pred.status === entry.expected.status) {
            statusCorrect += 1;
          } else {
            isWrong = true;
          }
        }

        let expectedDateSummary = "n/a";
        const predictedDateSummary = resolved.hasDate
          ? `${resolved.eventAt.toISOString()} (hasTime=${resolved.hasTime}, kind=${resolved.kind})`
          : "none";

        if (entry.expected.date) {
          dateTotal += 1;
          const exp = entry.expected.date;
          expectedDateSummary = exp.hasDate
            ? `${exp.eventAtIso} (hasTime=${exp.hasTime}, kind=${exp.kind})`
            : "none";

          if (!exp.hasDate) {
            noDateTotal += 1;
            if (resolved.hasDate) {
              falseDates += 1;
              isWrong = true;
            } else {
              dateExactCorrect += 1;
            }
          } else if (
            resolved.hasDate &&
            resolved.eventAt.toISOString() === exp.eventAtIso &&
            resolved.hasTime === exp.hasTime &&
            resolved.kind === exp.kind
          ) {
            dateExactCorrect += 1;
          } else {
            isWrong = true;
          }
        }

        if (isWrong) {
          wrongPredictions.push({
            id: entry.id,
            description: entry.description,
            expectedJobRelated: entry.expected.is_job_related,
            predictedJobRelated: pred.is_job_related,
            expectedStatus: entry.expected.status,
            predictedStatus: pred.status,
            expectedDate: expectedDateSummary,
            predictedDate: predictedDateSummary,
          });
        }
      }

      const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
      const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
      const statusAccuracy = statusTotal > 0 ? statusCorrect / statusTotal : 0;
      const dateAccuracy = dateTotal > 0 ? dateExactCorrect / dateTotal : 0;
      const falseDateRate = noDateTotal > 0 ? falseDates / noDateTotal : 0;
      const studentKindAccuracy =
        studentKindTotal > 0 ? studentKindCorrect / studentKindTotal : 0;
      const studentFalseDateRate =
        studentNoDateTotal > 0 ? studentFalseDates / studentNoDateTotal : 0;

      console.log("\n=== Gemini Classifier Evaluation Summary (Non-Student) ===");
      console.log(`Total samples:            ${entries.length}`);
      console.log(`is_job_related Precision: ${(precision * 100).toFixed(1)}%`);
      console.log(`is_job_related Recall:    ${(recall * 100).toFixed(1)}%`);
      console.log(
        `Status Accuracy:          ${(statusAccuracy * 100).toFixed(1)}% (${statusCorrect}/${statusTotal})`
      );
      console.log(
        `Date Exact-Match Acc:     ${(dateAccuracy * 100).toFixed(1)}% (${dateExactCorrect}/${dateTotal})`
      );
      console.log(
        `False Date Rate:          ${(falseDateRate * 100).toFixed(1)}% (${falseDates}/${noDateTotal})`
      );
      console.log("\n=== Student Fixtures Summary ===");
      console.log(
        `email_kind Accuracy:      ${(studentKindAccuracy * 100).toFixed(1)}% (${studentKindCorrect}/${studentKindTotal})`
      );
      console.log(
        `Student False Date Rate:  ${(studentFalseDateRate * 100).toFixed(1)}% (${studentFalseDates}/${studentNoDateTotal})`
      );

      if (wrongPredictions.length > 0) {
        console.log("\nWrong predictions:");
        console.table(wrongPredictions);
      } else {
        console.log("\nWrong predictions: None");
      }

      expect(entries.length).toBeGreaterThan(0);
    },
    180_000
  );
});
