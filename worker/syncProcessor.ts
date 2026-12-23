import { UnrecoverableError } from "bullmq";
import {
  getProcessedMessageIds,
  getUserById,
  markUserGmailDisconnected,
  recordProcessedEmail,
  updateUserSyncState,
  upsertFromClassification,
  type RecordProcessedEmailInput,
  type UpsertClassificationInput,
  type UpsertClassificationResult,
} from "../lib/db/queries";
import type { User } from "../lib/db/schema";
import { createGmailClientForUser, isGmailAuthError } from "../lib/gmail/client";
import {
  clampMaxEmails,
  fetchEmails,
  type FetchEmailsOptions,
  type FetchEmailsResult,
} from "../lib/gmail/fetchEmails";
import {
  MAX_SNIPPET_CHARS,
  parseEmail,
  type ParsedEmail,
} from "../lib/gmail/parseEmail";
import { classifyEmail, type ClassifyResult } from "../lib/llm/classify";
import { logger } from "../lib/logger";
import type { SyncJobData } from "./syncJob";

const MAX_JOB_AGE_MS = 4 * 60_000;
const CLASSIFY_BATCH_SIZE = 3;

export interface SyncProcessorDeps {
  getProcessedMessageIds: typeof getProcessedMessageIds;
  getUserById: (userId: string) => Promise<User | null>;
  createGmailClient: (
    clerkId: string
  ) => ReturnType<typeof createGmailClientForUser>;
  fetchEmails: (
    client: Awaited<ReturnType<typeof createGmailClientForUser>>,
    options: FetchEmailsOptions
  ) => Promise<FetchEmailsResult>;
  parseEmail: typeof parseEmail;
  classifyEmail: (
    email: ParsedEmail,
    client?: never,
    userTimezone?: string,
    options?: { isStudent?: boolean }
  ) => Promise<ClassifyResult>;
  upsertFromClassification: (
    input: UpsertClassificationInput
  ) => Promise<UpsertClassificationResult>;
  recordProcessedEmail: (input: RecordProcessedEmailInput) => Promise<void>;
  updateUserSyncState: (
    userId: string,
    historyId: string | null
  ) => Promise<void>;
  markUserGmailDisconnected: (userId: string) => Promise<void>;
}

const defaultDeps: SyncProcessorDeps = {
  getProcessedMessageIds,
  getUserById,
  createGmailClient: createGmailClientForUser,
  fetchEmails,
  parseEmail,
  classifyEmail,
  upsertFromClassification,
  recordProcessedEmail,
  updateUserSyncState,
  markUserGmailDisconnected,
};

export interface SyncSummary {
  status: "completed";
  processed: number;
  skipped: number;
  failed: number;
}

export async function processSyncJob(
  input: string | SyncJobData,
  deps: SyncProcessorDeps = defaultDeps,
  queuedAt = Date.now()
): Promise<SyncSummary> {
  const job = typeof input === "string" ? { userId: input } : input;
  // Retries share the original time budget. Never advance the checkpoint
  // when the budget expires or a provider fails partway through.
  function checkDeadline() {
    if (Date.now() - queuedAt >= MAX_JOB_AGE_MS) {
      throw new UnrecoverableError("Sync timed out");
    }
  }

  checkDeadline();
  const user = await deps.getUserById(job.userId);
  if (!user) throw new UnrecoverableError("Account no longer exists");
  const isStudent = user.isStudent === true;
  let fetchResult: FetchEmailsResult;
  try {
    const gmail = await deps.createGmailClient(user.clerkId);
    fetchResult = await deps.fetchEmails(gmail, {
      historyId: user.lastHistoryId,
      lookbackDays: job.lookbackDays,
      maxEmails: clampMaxEmails(job.maxEmails),
      isStudent,
      getProcessedMessageIds: (ids) => deps.getProcessedMessageIds(user.id, ids),
      checkDeadline,
    });
  } catch (err) {
    if (!isGmailAuthError(err)) throw err;
    await deps.markUserGmailDisconnected(user.id);
    throw new UnrecoverableError("Gmail authorization required");
  }

  // Gmail search is newest first. Persist events in chronological order,
  // independent of how long each classifier request takes.
  const messages = fetchResult.messages.map(deps.parseEmail);
  messages.sort((a, b) => (Date.parse(a.date) || 0) - (Date.parse(b.date) || 0));

  let processed = 0;
  for (let i = 0; i < messages.length; i += CLASSIFY_BATCH_SIZE) {
    checkDeadline();
    const batch = messages.slice(i, i + CLASSIFY_BATCH_SIZE);
    const results = await Promise.all(batch.map((parsed) =>
      deps.classifyEmail(parsed, undefined, undefined, { isStudent })
    ));

    // Keep successful siblings, but leave failed IDs eligible for the retry.
    // Stop submitting more batches on an outage or quota error.
    for (const [index, result] of results.entries()) {
      if (!result.ok) continue;
      checkDeadline();
      const parsed = batch[index];
      await deps.upsertFromClassification({
        userId: user.id,
        threadId: parsed.threadId || null,
        classification: result.data,
        emailDate: parsed.date || null,
        isStudent,
      });
      await deps.recordProcessedEmail({
        userId: user.id,
        messageId: parsed.messageId,
        confidence: result.data.confidence,
        result: {
          ok: true,
          classification: result.data,
          subject: parsed.subject,
          sender: parsed.sender,
          snippet: parsed.snippet.slice(0, MAX_SNIPPET_CHARS),
        },
      });
      processed++;
    }
    if (results.some((result) => !result.ok)) {
      logger.warn("sync.classification_failed", { userId: user.id, processed });
      throw new Error("Email classification failed");
    }
  }

  checkDeadline();
  await deps.updateUserSyncState(user.id, fetchResult.historyId);
  return {
    status: "completed",
    processed,
    skipped: fetchResult.skippedCount ?? 0,
    failed: 0,
  };
}
