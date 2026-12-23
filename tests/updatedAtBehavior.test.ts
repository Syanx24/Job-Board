import { beforeEach, describe, expect, it, vi } from "vitest";
import type { gmail_v1 } from "@googleapis/gmail";
import type {
  Application,
  Correction,
  StatusEvent,
  User,
} from "../lib/db/schema";
import {
  applications,
  applicationStageDates,
  corrections,
  statusEvents,
} from "../lib/db/schema";
import { formatRelativeTime, parseUtcDate } from "../lib/eventDate";
import { parseEmail } from "../lib/gmail/parseEmail";
import {
  processSyncJob,
  type SyncProcessorDeps,
} from "../worker/syncProcessor";

interface InMemoryState {
  apps: Application[];
  events: StatusEvent[];
  corrections: Correction[];
  updateCalls: number;
}

const state: InMemoryState = {
  apps: [],
  events: [],
  corrections: [],
  updateCalls: 0,
};

function createFakeTx() {
  return {
    select: (fields?: Record<string, unknown>) => ({
      from: (table: unknown) => ({
        where: () => {
          if (table === statusEvents) {
            return {
              orderBy: () => ({
                limit: async () => {
                  const last = state.events.at(-1);
                  if (!last) return [];
                  return [
                    fields && "confidence" in fields
                      ? { confidence: last.confidence }
                      : last,
                  ];
                },
              }),
            };
          }
          if (table === applicationStageDates) {
            return Object.assign(Promise.resolve([]), {
              limit: async () => [],
            });
          }
          return {
            limit: async () => {
              if (table === applications) {
                return state.apps.slice(0, 1);
              }
              return [];
            },
          };
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (vals: Record<string, unknown>) => {
        if (table === applications) {
          const created: Application = {
            id: `app-${state.apps.length + 1}`,
            userId: vals.userId as string,
            company: vals.company as string,
            role: vals.role as string,
            status: vals.status as Application["status"],
            threadId: (vals.threadId as string | null) ?? null,
            firstSeenAt: vals.firstSeenAt as Date,
            updatedAt: vals.updatedAt as Date,
          };
          state.apps.push(created);
          return {
            returning: async () => [created],
          };
        }

        if (table === applicationStageDates) {
          return {
            onConflictDoNothing: async () => {},
            onConflictDoUpdate: async () => {},
          };
        }

        if (table === applicationStageDates) {
          return {
            onConflictDoNothing: async () => {},
            onConflictDoUpdate: async () => {},
          };
        }

        if (table === statusEvents) {
          state.events.push({
            id: `evt-${state.events.length + 1}`,
            applicationId: vals.applicationId as string,
            fromStatus:
              (vals.fromStatus as StatusEvent["fromStatus"]) ?? null,
            toStatus: vals.toStatus as StatusEvent["toStatus"],
            confidence: (vals.confidence as number | null) ?? null,
            createdAt: new Date(),
          });
        }

        if (table === corrections) {
          state.corrections.push({
            id: `corr-${state.corrections.length + 1}`,
            applicationId: vals.applicationId as string,
            oldStatus: vals.oldStatus as Correction["oldStatus"],
            newStatus: vals.newStatus as Correction["newStatus"],
            createdAt: new Date(),
          });
        }

        return Promise.resolve([]);
      },
    }),
    update: (table: unknown) => ({
      set: (vals: Partial<Application>) => ({
        where: () => ({
          returning: async () => {
            if (table === applications && state.apps.length > 0) {
              state.updateCalls += 1;
              const updated: Application = {
                ...state.apps[0],
                ...vals,
              };
              state.apps[0] = updated;
              return [updated];
            }
            return [];
          },
        }),
      }),
    }),
  };
}

vi.mock("../lib/db", () => ({
  db: {
    transaction: async <T>(fn: (tx: ReturnType<typeof createFakeTx>) => Promise<T>) =>
      fn(createFakeTx()),
  },
}));

import {
  moveApplicationManually,
  upsertFromClassification,
} from "../lib/db/queries";

function toBase64Url(text: string): string {
  return Buffer.from(text, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("application updated_at behavior", () => {
  beforeEach(() => {
    state.apps = [];
    state.events = [];
    state.corrections = [];
    state.updateCalls = 0;
  });

  it("running the same sync twice leaves updated_at identical on untouched applications", async () => {
    const emailIso = "2026-11-28T09:15:00.000Z";
    const user: User = {
      id: "user-1",
      clerkId: "clerk-1",
      lastHistoryId: null,
      lastSyncedAt: null,
      gmailConnected: true,
      isStudent: false,
    };

    const rawMessage: gmail_v1.Schema$Message = {
      id: "msg-1",
      threadId: "thread-1",
      snippet: "Application received",
      payload: {
        mimeType: "text/plain",
        headers: [
          { name: "From", value: "jobs@acme.com" },
          { name: "Subject", value: "Application Received" },
          { name: "Date", value: emailIso },
        ],
        body: {
          data: toBase64Url("Thank you for applying to Acme."),
        },
      },
    };

    const processedIds = new Set<string>();

    const deps: SyncProcessorDeps = {
      getProcessedMessageIds: async () => processedIds,
      getUserById: async () => user,
      createGmailClient: async () => ({}) as never,
      fetchEmails: async (_, options) => ({
        messages: (await options.getProcessedMessageIds!(["msg-1"])).size ? [] : [rawMessage],
        historyId: "hist-1",
        mode: "full",
      }),
      parseEmail,
      classifyEmail: async () => ({
        ok: true,
        data: {
          is_job_related: true,
          company: "Acme",
          role: "Backend Engineer",
          status: "applied",
          confidence: 0.95,
          date_phrase: null,
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "none" as const,
        },
      }),
      upsertFromClassification,
      recordProcessedEmail: async (input) => {
        processedIds.add(input.messageId);
      },
      updateUserSyncState: async () => {},
      markUserGmailDisconnected: async () => {},
    };

    await processSyncJob("user-1", deps);
    expect(state.apps).toHaveLength(1);
    const firstUpdatedAt = state.apps[0].updatedAt.getTime();
    expect(firstUpdatedAt).toBe(new Date(emailIso).getTime());

    // Second sync with same emails
    await processSyncJob("user-1", deps);
    expect(state.apps[0].updatedAt.getTime()).toBe(firstUpdatedAt);
    expect(state.updateCalls).toBe(0);
    expect(state.events).toHaveLength(1);

    // Even if upsertFromClassification is re-called directly with unchanged data
    const reUpsert = await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: "2026-12-01T10:00:00.000Z",
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Backend Engineer",
        status: "applied",
        confidence: 0.95,
        date_phrase: null,
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "none" as const,
      },
    });
    expect(reUpsert.action).toBe("unchanged");
    expect(state.apps[0].updatedAt.getTime()).toBe(firstUpdatedAt);
    expect(state.updateCalls).toBe(0);
    expect(state.events).toHaveLength(1);
  });

  it("updates updated_at to the email date on a forward status move", async () => {
    const initialDate = "2026-11-25T08:00:00.000Z";
    const assessmentEmailDate = "2026-11-29T14:30:00.000Z";

    await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: initialDate,
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Backend Engineer",
        status: "applied",
        confidence: 0.95,
        date_phrase: null,
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "none" as const,
      },
    });

    const moved = await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: assessmentEmailDate,
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Backend Engineer",
        status: "assessment",
        confidence: 0.92,
        date_phrase: "2026-12-10",
        time_phrase: "10:00",
        timezone_phrase: "UTC",
        date_kind: "scheduled" as const,
      },
    });

    expect(moved.action).toBe("updated");
    expect(state.apps[0].status).toBe("assessment");
    // Uses the email's date rather than the future event_date or sync time
    expect(state.apps[0].updatedAt.toISOString()).toBe(assessmentEmailDate);
    expect(state.events).toHaveLength(2);
    expect(state.updateCalls).toBe(1);
  });

  it("does not update updated_at or write status_events on a blocked backward move", async () => {
    const interviewDate = "2026-11-29T14:30:00.000Z";

    await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: interviewDate,
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Backend Engineer",
        status: "interview",
        confidence: 0.94,
        date_phrase: null,
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "none" as const,
      },
    });

    const backward = await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: "2026-12-01T10:00:00.000Z",
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Backend Engineer",
        status: "applied",
        confidence: 0.95,
        date_phrase: null,
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "none" as const,
      },
    });

    expect(backward.action).toBe("unchanged");
    const oldRejection = await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: "2026-11-01T10:00:00.000Z",
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Backend Engineer",
        status: "rejected",
        confidence: 0.96,
        date_phrase: null,
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "none",
      },
    });
    expect(oldRejection.action).toBe("unchanged");
    expect(state.apps[0].status).toBe("interview");
    expect(state.apps[0].updatedAt.toISOString()).toBe(interviewDate);
    expect(state.events).toHaveLength(1);
    expect(state.updateCalls).toBe(0);
  });

  it("updates updated_at on a manual correction only when status actually changes", async () => {
    const initialDate = "2026-11-25T08:00:00.000Z";

    await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: initialDate,
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Backend Engineer",
        status: "applied",
        confidence: 0.95,
        date_phrase: null,
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "none" as const,
      },
    });

    // No-op manual call with same status must not touch updated_at
    const noopManual = await moveApplicationManually("user-1", "app-1", "applied");
    expect(noopManual?.updatedAt).toBe(initialDate);
    expect(state.updateCalls).toBe(0);
    expect(state.corrections).toHaveLength(0);

    // Real manual move updates status, updated_at, status_events, and corrections
    const realManual = await moveApplicationManually("user-1", "app-1", "interview");
    expect(realManual?.status).toBe("interview");
    expect(realManual?.updatedAt).not.toBe(initialDate);
    expect(state.updateCalls).toBe(1);
    expect(state.events).toHaveLength(2);
    expect(state.corrections).toHaveLength(1);
  });
});

describe("UTC parsing and relative card label formatting", () => {
  it("parses naive timestamps as UTC and only shows 'just now' under 1 minute old", () => {
    const parsedNaive = parseUtcDate("2026-12-01 10:00:00");
    expect(parsedNaive?.toISOString()).toBe("2026-12-01T10:00:00.000Z");

    const nowMs = Date.parse("2026-12-02T12:00:00.000Z");
    expect(formatRelativeTime("2026-12-02T11:59:30.000Z", nowMs)).toBe("just now");
    expect(formatRelativeTime("2026-12-02T11:55:00.000Z", nowMs)).toBe("5m ago");
    expect(formatRelativeTime("2026-12-05T12:00:00.000Z", nowMs)).toBe("recently");
    expect(formatRelativeTime(null, nowMs)).toBe("recently");
    expect(formatRelativeTime("invalid", nowMs)).toBe("recently");
  });
});
