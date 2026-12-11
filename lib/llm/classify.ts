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
const TRANSIENT_RETRY_DELAY_MS = 600;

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
      httpOptions: { timeout: LLM_TIMEOUT_MS },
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
      ? studentEmailClassificationSchema
      : emailClassificationSchema;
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
  systemInstruction: string
): Promise<string> {
  // Never pass tools to the LLM — classification only.
  const response = await client.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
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
  client: GoogleGenAI = getGeminiClient(),
  userTimezone: string = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  options: { isStudent?: boolean } = {}
): Promise<ClassifyResult> {
  const isStudent = options.isStudent === true;
  const systemInstruction = buildClassificationSystemPrompt(isStudent);
  const userPrompt = buildClassificationUserPrompt(email, userTimezone, isStudent);

  let lastError = "Unknown classification error";
  let lastTransient = false;
  let model = env.GEMINI_MODEL;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const rawText = await callClassifierOnce(
        client,
        model,
        userPrompt,
        systemInstruction
      );
      const parsed = parseClassificationResponse(rawText, isStudent);
      if (parsed.ok) {
        return parsed;
      }
      lastError = parsed.error;
      lastTransient = false;
      logger.warn("llm.invalid_classification_output", {
        attempt: attempt + 1,
        model,
        messageId: email.messageId,
        reason: parsed.error,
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
        reason: lastError,
      });

      if (lastTransient && model !== FALLBACK_GEMINI_MODEL) {
        model = FALLBACK_GEMINI_MODEL;
      }

      if (lastTransient && attempt === 0) {
        await new Promise((resolve) =>
          setTimeout(resolve, TRANSIENT_RETRY_DELAY_MS)
        );
      }
    }
  }

  return { ok: false, error: lastError, transient: lastTransient };
}
