import crypto from "node:crypto";
import { UnrecoverableError } from "bullmq";
import {
  getProcessedMessageIds,
  getUserById,
  hasProcessedEmail,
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
import { redis } from "../lib/redis";
import type { SyncJobData } from "./queue";

const LOCK_TTL_SECONDS = 300;

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

export interface SyncLockAdapter {
  acquire(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  release(key: string, value: string): Promise<void>;
}

const defaultLockAdapter: SyncLockAdapter = {
  async acquire(key, value, ttlSeconds) {
    const res = await redis.set(key, value, "EX", ttlSeconds, "NX");
    return res === "OK";
  },
  async release(key, value) {
    await redis.eval(RELEASE_LOCK_LUA, 1, key, value);
  },
};

export interface SyncProcessorDeps {
  lock: SyncLockAdapter;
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
  hasProcessedEmail: (userId: string, messageId: string) => Promise<boolean>;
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
  lock: defaultLockAdapter,
  getUserById,
  createGmailClient: createGmailClientForUser,
  fetchEmails,
  parseEmail,
  classifyEmail,
  hasProcessedEmail,
  upsertFromClassification,
  recordProcessedEmail,
  updateUserSyncState,
  markUserGmailDisconnected,
};

export interface SyncSummary {
  status: "completed" | "skipped_locked" | "user_not_found";
  processed: number;
  skipped: number;
  failed: number;
}

export async function processSyncJob(
  input: string | SyncJobData,
  deps: SyncProcessorDeps = defaultDeps
): Promise<SyncSummary> {
  const jobData: SyncJobData =
    typeof input === "string" ? { userId: input } : input;
  const { userId, lookbackDays } = jobData;
  const maxEmails = clampMaxEmails(jobData.maxEmails);

  const lockKey = `sync:lock:${userId}`;
  const lockValue = crypto.randomUUID();

  const acquired = await deps.lock.acquire(
    lockKey,
    lockValue,
    LOCK_TTL_SECONDS
  );

  if (!acquired) {
    logger.info("sync.skipped_locked", { userId });
    return {
      status: "skipped_locked",
      processed: 0,
      skipped: 0,
      failed: 0,
    };
  }

  try {
    const user = await deps.getUserById(userId);
    if (!user) {
      logger.warn("sync.user_not_found", { userId });
      return {
        status: "user_not_found",
        processed: 0,
        skipped: 0,
        failed: 0,
      };
    }

    const isStudent = user.isStudent === true;

    let fetchResult: FetchEmailsResult;
    try {
      const gmailClient = await deps.createGmailClient(user.clerkId);
      fetchResult = await deps.fetchEmails(gmailClient, {
        historyId: user.lastHistoryId,
        lookbackDays,
        maxEmails,
        isStudent,
        getProcessedMessageIds: (ids) => getProcessedMessageIds(user.id, ids),
      });
    } catch (err) {
      if (isGmailAuthError(err)) {
        await deps.markUserGmailDisconnected(user.id);
        logger.warn("sync.gmail_auth_failed", {
          userId: user.id,
          code: err instanceof Error ? err.name : "GmailAuthError",
        });
        throw new UnrecoverableError(
          err instanceof Error ? err.message : "Gmail authentication failed"
        );
      }
      throw err;
    }

    let processed = 0;
    let skipped = fetchResult.skippedCount ?? 0;
    let failed = 0;

    const candidateMessages = fetchResult.messages.filter(
      (rawMessage): rawMessage is typeof rawMessage & { id: string } =>
        Boolean(rawMessage.id)
    );

    const processedFlags = await Promise.all(
      candidateMessages.map((rawMessage) =>
        deps.hasProcessedEmail(user.id, rawMessage.id)
      )
    );

    const toClassify: Array<{
      messageId: string;
      parsed: ParsedEmail;
    }> = [];

    for (let i = 0; i < candidateMessages.length; i++) {
      if (processedFlags[i]) {
        skipped += 1;
        continue;
      }
      const rawMessage = candidateMessages[i];
      toClassify.push({
        messageId: rawMessage.id,
        parsed: deps.parseEmail(rawMessage),
      });
    }

    const classifyBatchSize = 5;
    for (let i = 0; i < toClassify.length; i += classifyBatchSize) {
      const batch = toClassify.slice(i, i + classifyBatchSize);
      const classifiedBatch = await Promise.all(
        batch.map(async (item) => ({
          ...item,
          classificationResult: await deps.classifyEmail(
            item.parsed,
            undefined,
            undefined,
            { isStudent }
          ),
        }))
      );

      for (const { messageId, parsed, classificationResult } of classifiedBatch) {
        if (classificationResult.ok) {
          await deps.upsertFromClassification({
            userId: user.id,
            threadId: parsed.threadId || null,
            classification: classificationResult.data,
            emailDate: parsed.date || null,
            isStudent,
          });

          await deps.recordProcessedEmail({
            userId: user.id,
            messageId,
            confidence: classificationResult.data.confidence,
            result: {
              ok: true,
              classification: classificationResult.data,
              subject: parsed.subject,
              sender: parsed.sender,
              snippet: parsed.snippet.slice(0, MAX_SNIPPET_CHARS),
            },
          });
          processed += 1;
        } else {
          if (!classificationResult.transient) {
            await deps.recordProcessedEmail({
              userId: user.id,
              messageId,
              confidence: null,
              result: {
                ok: false,
                error: classificationResult.error,
                subject: parsed.subject,
                sender: parsed.sender,
                snippet: parsed.snippet.slice(0, MAX_SNIPPET_CHARS),
              },
            });
          }
          failed += 1;
        }
      }
    }

    await deps.updateUserSyncState(user.id, fetchResult.historyId);

    return {
      status: "completed",
      processed,
      skipped,
      failed,
    };
  } finally {
    try {
      await deps.lock.release(lockKey, lockValue);
    } catch (releaseErr) {
      logger.warn("sync.lock_release_failed", {
        userId,
        reason:
          releaseErr instanceof Error ? releaseErr.message : "unknown_error",
      });
    }
  }
}
