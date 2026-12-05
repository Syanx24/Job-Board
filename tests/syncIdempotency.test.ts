import { describe, expect, it, vi } from "vitest";
import type { gmail_v1 } from "@googleapis/gmail";
import { UnrecoverableError } from "bullmq";
import { GmailAuthError } from "../lib/gmail/client";
import { parseEmail } from "../lib/gmail/parseEmail";
import {
  processSyncJob,
  type SyncProcessorDeps,
} from "../worker/syncProcessor";
import type { Application, StatusEvent, User } from "../lib/db/schema";

function toBase64Url(text: string): string {
  return Buffer.from(text, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("processSyncJob idempotency", () => {
  it("creates no duplicate applications, status events, or processed emails when run twice on the same emails", async () => {
    const user: User = {
      id: "user-1",
      clerkId: "clerk-1",
      lastHistoryId: null,
      lastSyncedAt: null,
      gmailConnected: true,
      isStudent: false,
    };

    const messages: gmail_v1.Schema$Message[] = [
      {
        id: "msg-1",
        threadId: "thread-1",
        snippet: "Application received at Acme",
        payload: {
          mimeType: "text/plain",
          headers: [
            { name: "From", value: "jobs@acme.com" },
            { name: "Subject", value: "Application Received" },
          ],
          body: {
            data: toBase64Url("Thank you for applying to Acme for Backend Engineer."),
          },
        },
      },
      {
        id: "msg-2",
        threadId: "thread-2",
        snippet: "Interview invitation at Beta Inc",
        payload: {
          mimeType: "text/plain",
          headers: [
            { name: "From", value: "talent@beta.io" },
            { name: "Subject", value: "Interview Invitation" },
          ],
          body: {
            data: toBase64Url("We would like to invite you to interview for Staff Engineer."),
          },
        },
      },
    ];

    const processedEmailsStore = new Map<string, Record<string, unknown>>();
    const applicationsStore: Application[] = [];
    const statusEventsStore: StatusEvent[] = [];
    const activeLocks = new Set<string>();

    const classifySpy = vi.fn(async (parsed: ReturnType<typeof parseEmail>) => {
      if (parsed.messageId === "msg-1") {
        return {
          ok: true as const,
          data: {
            is_job_related: true,
            company: "Acme",
            role: "Backend Engineer",
            status: "applied" as const,
            confidence: 0.95,
            date_phrase: null,
            time_phrase: null,
            timezone_phrase: null,
            date_kind: "none" as const,
          },
        };
      }
      return {
        ok: true as const,
        data: {
          is_job_related: true,
          company: "Beta Inc",
          role: "Staff Engineer",
          status: "interview" as const,
          confidence: 0.92,
          date_phrase: null,
          time_phrase: null,
          timezone_phrase: null,
          date_kind: "none" as const,
        },
      };
    });

    const deps: SyncProcessorDeps = {
      lock: {
        async acquire(key) {
          if (activeLocks.has(key)) return false;
          activeLocks.add(key);
          return true;
        },
        async release(key) {
          activeLocks.delete(key);
        },
      },
      async getUserById(id) {
        return id === user.id ? user : null;
      },
      async createGmailClient() {
        return {} as gmail_v1.Gmail;
      },
      async fetchEmails() {
        return {
          messages,
          historyId: "hist-99",
          mode: "full",
        };
      },
      parseEmail,
      classifyEmail: classifySpy,
      async hasProcessedEmail(userId, messageId) {
        return processedEmailsStore.has(`${userId}:${messageId}`);
      },
      async upsertFromClassification({ userId, threadId, classification }) {
        const existing = applicationsStore.find(
          (a) => a.userId === userId && a.threadId === threadId
        );
        if (!existing) {
          const created: Application = {
            id: `app-${applicationsStore.length + 1}`,
            userId,
            company: classification.company ?? "Unknown Company",
            role: classification.role ?? "Unknown Role",
            status: classification.status ?? "needs_review",
            threadId,
            firstSeenAt: new Date(),
            updatedAt: new Date(),
          };
          applicationsStore.push(created);
          statusEventsStore.push({
            id: `evt-${statusEventsStore.length + 1}`,
            applicationId: created.id,
            fromStatus: null,
            toStatus: created.status,
            confidence: classification.confidence,
            createdAt: new Date(),
          });
          return { action: "created", application: created };
        }
        return { action: "unchanged", application: existing };
      },
      async recordProcessedEmail({ userId, messageId, result }) {
        const key = `${userId}:${messageId}`;
        if (!processedEmailsStore.has(key)) {
          processedEmailsStore.set(key, result);
        }
      },
      async updateUserSyncState(_userId, historyId) {
        user.lastHistoryId = historyId;
        user.lastSyncedAt = new Date();
      },
      async markUserGmailDisconnected() {
        user.gmailConnected = false;
      },
    };

    const firstRun = await processSyncJob(user.id, deps);
    expect(firstRun).toEqual({
      status: "completed",
      processed: 2,
      skipped: 0,
      failed: 0,
    });
    expect(applicationsStore).toHaveLength(2);
    expect(statusEventsStore).toHaveLength(2);
    expect(processedEmailsStore.size).toBe(2);
    expect(classifySpy).toHaveBeenCalledTimes(2);

    const secondRun = await processSyncJob(user.id, deps);
    expect(secondRun).toEqual({
      status: "completed",
      processed: 0,
      skipped: 2,
      failed: 0,
    });
    expect(applicationsStore).toHaveLength(2);
    expect(statusEventsStore).toHaveLength(2);
    expect(processedEmailsStore.size).toBe(2);
    expect(classifySpy).toHaveBeenCalledTimes(2);
  });

  it("marks user disconnected and throws UnrecoverableError on GmailAuthError", async () => {
    const user: User = {
      id: "user-2",
      clerkId: "clerk-2",
      lastHistoryId: null,
      lastSyncedAt: null,
      gmailConnected: true,
      isStudent: false,
    };

    const markDisconnected = vi.fn(async () => {
      user.gmailConnected = false;
    });

    const deps: SyncProcessorDeps = {
      lock: {
        async acquire() {
          return true;
        },
        async release() { },
      },
      async getUserById() {
        return user;
      },
      async createGmailClient() {
        throw new GmailAuthError("Token revoked", "MISSING_TOKEN");
      },
      async fetchEmails() {
        throw new Error("Should not be called");
      },
      parseEmail,
      async classifyEmail() {
        throw new Error("Should not be called");
      },
      async hasProcessedEmail() {
        return false;
      },
      async upsertFromClassification() {
        throw new Error("Should not be called");
      },
      async recordProcessedEmail() { },
      async updateUserSyncState() { },
      markUserGmailDisconnected: markDisconnected,
    };

    await expect(processSyncJob(user.id, deps)).rejects.toThrow(
      UnrecoverableError
    );
    expect(markDisconnected).toHaveBeenCalledWith(user.id);
    expect(user.gmailConnected).toBe(false);
  });
});
