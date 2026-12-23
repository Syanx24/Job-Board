import { z } from "zod";
import { detectBulkMail, reconcileClassification } from "./stages";
import { GoogleGenAI } from "@google/genai";
import { env } from "../env";
import type { ParsedEmail } from "../gmail/parseEmail";
import { logger } from "../logger";
import {
  buildClassificationSystemPrompt,
  buildClassificationUserPrompt,
} from "./prompt";
import {
  emailClassificationSchema,
  studentEmailClassificationSchema,
  type EmailClassification,
  type StudentEmailClassification,
} from "./schema";

export const FALLBACK_GEMINI_MODEL = "gemini-3.5-flash-lite";
const LLM_TIMEOUT_MS = 10_000;
// Constrain generation and validate again locally, using the same field definitions.
const standardSchema = z.toJSONSchema(emailClassificationSchema.omit({ email_kind: true }));
const studentSchema = z.toJSONSchema(studentEmailClassificationSchema.required({ email_kind: true }));

export type ClassifyResult =
  | { ok: true; data: EmailClassification | StudentEmailClassification }
  | { ok: false; error: string; transient?: boolean };

const globalForGemini = globalThis as unknown as {
  gemini: GoogleGenAI | undefined;
};

function getGeminiClient(): GoogleGenAI {
  if (!globalForGemini.gemini) {
    globalForGemini.gemini = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY,
      httpOptions: { timeout: LLM_TIMEOUT_MS, retryOptions: { attempts: 1 } },
    });
  }
  return globalForGemini.gemini;
}

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*\n?/i, "")
      .replace(/\n?```\s*$/, "")
      .trim();
  }
  return trimmed;
}

function parseClassificationResponse(
  rawText: string,
  isStudent = false
): ClassifyResult {
  try {
    const cleaned = stripJsonFences(rawText);
    const json: unknown = JSON.parse(cleaned);
    const schema = isStudent
      ? studentEmailClassificationSchema.required({ email_kind: true })
      : emailClassificationSchema.omit({ email_kind: true });
    const parsed = schema.safeParse(json);

    if (!parsed.success) {
      return {
        ok: false,
        transient: false,
        error: `Zod validation failed: ${parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")}`,
      };
    }

    return { ok: true, data: parsed.data };
  } catch (err) {
    return {
      ok: false,
      transient: false,
      error: err instanceof Error ? err.message : "Invalid JSON from LLM",
    };
  }
}

function isTransientError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("500") ||
    lower.includes("502") ||
    lower.includes("503") ||
    lower.includes("504") ||
    lower.includes("429") ||
    lower.includes("deadline_exceeded") ||
    lower.includes("unavailable") ||
    lower.includes("timed out") ||
    lower.includes("abort")
  );
}

async function callClassifierOnce(
  client: GoogleGenAI,
  model: string,
  userPrompt: string,
  systemInstruction: string,
  isStudent: boolean
): Promise<string> {
  // Never pass tools to the LLM — classification only.
  const response = await client.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseJsonSchema: isStudent ? studentSchema : standardSchema,
      temperature: 0,
      maxOutputTokens: 512,
      abortSignal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    },
  });

  return response.text ?? "";
}

/**
 * Classifies a parsed email using the Google Gemini API.
 * Validates output with Zod, retries once (falling back to `gemini-3.5-flash-lite`
 * on transient 503/504 errors), and never logs email content.
 */
export async function classifyEmail(
  email: ParsedEmail,
  client?: GoogleGenAI,
  userTimezone: string = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  options: { isStudent?: boolean } = {}
): Promise<ClassifyResult> {
  const bulk = detectBulkMail(email);
  if (bulk) return { ok: true, data: bulk };

  const isStudent = options.isStudent === true;
  const systemInstruction = buildClassificationSystemPrompt(isStudent);
  const userPrompt = buildClassificationUserPrompt(email, userTimezone, isStudent);

  let lastError = "Unknown classification error";
  let lastTransient = false;
  let model = env.GEMINI_MODEL;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const rawText = await callClassifierOnce(
        client ?? getGeminiClient(),
        model,
        userPrompt,
        systemInstruction,
        isStudent
      );
      const parsed = parseClassificationResponse(rawText, isStudent);
      if (parsed.ok) {
        return { ok: true, data: reconcileClassification(email, parsed.data, isStudent) };
      }
      lastError = parsed.error;
      lastTransient = false;
      logger.warn("llm.invalid_classification_output", {
        attempt: attempt + 1,
        model,
        messageId: email.messageId,
        reason: "Invalid classification",
      });
    } catch (err) {
      lastError =
        err instanceof Error ? err.message : "Gemini API request failed";
      lastTransient = isTransientError(lastError);
      logger.warn("llm.request_failed", {
        attempt: attempt + 1,
        model,
        messageId: email.messageId,
        transient: lastTransient,
        reason: "Classifier request failed",
      });

      // Give an overloaded service one staggered retry for this email only.
      // A quota error must wait for the queue's longer backoff.
      if (!lastTransient || lastError.includes("429") || attempt > 0) break;
      await new Promise((resolve) => setTimeout(resolve, 1000 + Math.random() * 1000));
      model = FALLBACK_GEMINI_MODEL;
    }
  }

  return { ok: false, error: lastError, transient: lastTransient };
}
