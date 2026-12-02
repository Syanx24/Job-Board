import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  Application,
  ApplicationStageDate,
  Correction,
  StatusEvent,
} from "../lib/db/schema";
import {
  applications,
  applicationStageDates,
  corrections,
  statusEvents,
} from "../lib/db/schema";
import {
  formatStageDateChip,
  parseClassifierEventDate,
  parseUserStageDateInput,
} from "../lib/stageEventDate";

interface MockStore {
  apps: Application[];
  stageDates: ApplicationStageDate[];
  events: StatusEvent[];
  corrections: Correction[];
  appUpdateCalls: number;
  currentAuthUserId: string;
}

const store: MockStore = {
  apps: [],
  stageDates: [],
  events: [],
  corrections: [],
  appUpdateCalls: 0,
  currentAuthUserId: "user-1",
};

function createMockDb() {
  const selectChain = (table: unknown, fields?: Record<string, unknown>) => ({
    from: (t: unknown) => ({
      where: () => {
        if (t === statusEvents) {
          return {
            orderBy: () => ({
              limit: async () => {
                const last = store.events.at(-1);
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

        if (t === applicationStageDates) {
          const filtered = store.stageDates.filter(
            (row) => row.userId === store.currentAuthUserId
          );
          return Object.assign(Promise.resolve(filtered), {
            limit: async () => filtered.slice(0, 1),
          });
        }

        const appRows = store.apps.filter(
          (a) => a.userId === store.currentAuthUserId
        );
        return {
          limit: async () => appRows.slice(0, 1),
        };
      },
    }),
  });

  const tx = {
    select: (fields?: Record<string, unknown>) => selectChain(null, fields),
    insert: (table: unknown) => ({
      values: (vals: Record<string, unknown>) => {
        if (table === applications) {
          const created: Application = {
            id: `app-${store.apps.length + 1}`,
            userId: vals.userId as string,
            company: vals.company as string,
            role: vals.role as string,
            status: vals.status as Application["status"],
            threadId: (vals.threadId as string | null) ?? null,
            firstSeenAt: vals.firstSeenAt as Date,
            updatedAt: vals.updatedAt as Date,
          };
          store.apps.push(created);
          return { returning: async () => [created] };
        }

        if (table === applicationStageDates) {
          const upsertRow = (setVals?: Partial<ApplicationStageDate>) => {
            const idx = store.stageDates.findIndex(
              (d) =>
                d.applicationId === vals.applicationId && d.stage === vals.stage
            );
            if (idx >= 0) {
              if (setVals) {
                store.stageDates[idx] = {
                  ...store.stageDates[idx],
                  ...setVals,
                };
              }
              return;
            }
            store.stageDates.push({
              id: `sd-${store.stageDates.length + 1}`,
              applicationId: vals.applicationId as string,
              userId: vals.userId as string,
              stage: vals.stage as ApplicationStageDate["stage"],
              eventAt: vals.eventAt as Date,
              hasTime: Boolean(vals.hasTime),
              source: vals.source as ApplicationStageDate["source"],
              createdAt: new Date(),
              updatedAt: (vals.updatedAt as Date) ?? new Date(),
            });
          };

          return {
            onConflictDoNothing: async () => {
              upsertRow();
            },
            onConflictDoUpdate: async (cfg: {
              set: Partial<ApplicationStageDate>;
            }) => {
              upsertRow(cfg.set);
            },
          };
        }

        if (table === statusEvents) {
          store.events.push({
            id: `evt-${store.events.length + 1}`,
            applicationId: vals.applicationId as string,
            fromStatus:
              (vals.fromStatus as StatusEvent["fromStatus"]) ?? null,
            toStatus: vals.toStatus as StatusEvent["toStatus"],
            confidence: (vals.confidence as number | null) ?? null,
            createdAt: new Date(),
          });
        }

        if (table === corrections) {
          store.corrections.push({
            id: `corr-${store.corrections.length + 1}`,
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
            if (table === applications && store.apps.length > 0) {
              store.appUpdateCalls += 1;
              const updated: Application = {
                ...store.apps[0],
                ...vals,
              };
              store.apps[0] = updated;
              return [updated];
            }
            return [];
          },
        }),
      }),
    }),
    delete: (table: unknown) => ({
      where: async () => {
        if (table === applicationStageDates) {
          store.stageDates = [];
        }
      },
    }),
  };

  return {
    transaction: async <T>(fn: (t: typeof tx) => Promise<T>) => fn(tx),
  };
}

vi.mock("../lib/db", () => ({
  db: createMockDb(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: "clerk-1" }),
}));

vi.mock("../lib/db/auth", () => ({
  requireAuthenticatedUser: async () => ({
    id: store.currentAuthUserId,
    clerkId: "clerk-1",
    lastHistoryId: null,
    lastSyncedAt: null,
    gmailConnected: true,
  }),
}));

vi.mock("../lib/logger", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import {
  moveApplicationManually,
  setApplicationStageDate,
  upsertFromClassification,
} from "../lib/db/queries";
import { PATCH } from "../app/api/applications/[id]/route";

describe("stageEventDate helpers", () => {
  it("parses valid email dates, rejects unparseable/'today', and formats date-only without time", () => {
    expect(parseClassifierEventDate(null)).toBeNull();
    expect(parseClassifierEventDate("today")).toBeNull();
    expect(parseClassifierEventDate("not-a-date")).toBeNull();
    expect(parseClassifierEventDate("2026-02-30")).toBeNull();

    const dateOnly = parseClassifierEventDate("2026-12-10");
    expect(dateOnly?.hasTime).toBe(false);
    expect(dateOnly?.eventAt.toISOString()).toBe("2026-12-10T00:00:00.000Z");

    const chip = formatStageDateChip({
      stage: "assessment",
      eventAt: "2026-12-10T00:00:00.000Z",
      hasTime: false,
      source: "email",
    });
    expect(chip).not.toContain(":");

    const userPast = parseUserStageDateInput("2025-05-01", "14:30");
    expect(userPast?.hasTime).toBe(true);
    expect(parseUserStageDateInput("2026-02-30")).toBeNull();
  });
});

describe("per-stage event dates", () => {
  beforeEach(() => {
    store.apps = [];
    store.stageDates = [];
    store.events = [];
    store.corrections = [];
    store.appUpdateCalls = 0;
    store.currentAuthUserId = "user-1";
  });

  it("dragging Assessment -> Interview creates no interview date, keeps assessment date, and restores it on drag back", async () => {
    await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: "2026-12-01T10:00:00.000Z",
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Engineer",
        status: "assessment",
        confidence: 0.95,
        date_phrase: "December 10, 2026",
        time_phrase: "11:00 AM",
        timezone_phrase: "UTC",
        date_kind: "scheduled" as const,
      },
    });

    const movedToInterview = await moveApplicationManually(
      "user-1",
      "app-1",
      "interview"
    );
    expect(movedToInterview?.status).toBe("interview");
    expect(movedToInterview?.stageDates.interview).toBeUndefined();
    expect(movedToInterview?.stageDates.assessment?.eventAt).toBe(
      "2026-12-10T11:00:00.000Z"
    );

    const movedBack = await moveApplicationManually(
      "user-1",
      "app-1",
      "assessment"
    );
    expect(movedBack?.status).toBe("assessment");
    expect(movedBack?.stageDates.assessment?.eventAt).toBe(
      "2026-12-10T11:00:00.000Z"
    );
    expect(movedBack?.stageDates.interview).toBeUndefined();
  });

  it("saves email interview date under interview (not assessment) and ignores unparseable event_date", async () => {
    await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: "2026-12-01T10:00:00.000Z",
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Engineer",
        status: "assessment",
        confidence: 0.95,
        date_phrase: "not-a-valid-date",
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "scheduled" as const,
      },
    });
    expect(store.stageDates).toHaveLength(0);

    await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: "2026-12-02T10:00:00.000Z",
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Engineer",
        status: "interview",
        confidence: 0.95,
        date_phrase: "December 15, 2026",
        time_phrase: "3:00 PM",
        timezone_phrase: "UTC",
        date_kind: "scheduled" as const,
      },
    });

    expect(store.stageDates).toHaveLength(1);
    expect(store.stageDates[0].stage).toBe("interview");
    expect(store.stageDates[0].eventAt.toISOString()).toBe(
      "2026-12-15T15:00:00.000Z"
    );
  });

  it("never overwrites a user-set date with an email date, and syncing same email date twice leaves updated_at unchanged", async () => {
    const emailDate1 = "2026-12-01T10:00:00.000Z";
    await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: emailDate1,
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Engineer",
        status: "assessment",
        confidence: 0.95,
        date_phrase: "December 10, 2026",
        time_phrase: "11:00 AM",
        timezone_phrase: "UTC",
        date_kind: "scheduled" as const,
      },
    });

    const beforeSync2 = store.apps[0].updatedAt.getTime();
    const res2 = await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: "2026-12-02T12:00:00.000Z",
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Engineer",
        status: "assessment",
        confidence: 0.95,
        date_phrase: "December 10, 2026",
        time_phrase: "11:00 AM",
        timezone_phrase: "UTC",
        date_kind: "scheduled" as const,
      },
    });
    expect(res2.action).toBe("unchanged");
    expect(store.apps[0].updatedAt.getTime()).toBe(beforeSync2);

    // User sets an explicit date
    await setApplicationStageDate("user-1", "app-1", {
      stage: "assessment",
      eventAt: new Date("2026-12-12T09:00:00.000Z"),
      hasTime: true,
    });
    expect(store.stageDates[0].source).toBe("user");

    // Later email arrives with a different assessment date — must NOT overwrite user date
    await upsertFromClassification({
      userId: "user-1",
      threadId: "thread-1",
      emailDate: "2026-12-03T10:00:00.000Z",
      classification: {
        is_job_related: true,
        company: "Acme",
        role: "Engineer",
        status: "assessment",
        confidence: 0.95,
        date_phrase: "December 20, 2026",
        time_phrase: "2:00 PM",
        timezone_phrase: "UTC",
        date_kind: "scheduled" as const,
      },
    });
    expect(store.stageDates[0].source).toBe("user");
    expect(store.stageDates[0].eventAt.toISOString()).toBe(
      "2026-12-12T09:00:00.000Z"
    );
  });

  it("PATCH date route rejects invalid stage, invalid date, and another user's application", async () => {
    const appId = "11111111-1111-4111-8111-111111111111";
    store.apps.push({
      id: appId,
      userId: "user-1",
      company: "Acme",
      role: "Engineer",
      status: "interview",
      threadId: null,
      firstSeenAt: new Date(),
      updatedAt: new Date(),
    });

    const invalidStageRes = await PATCH(
      new Request(`http://localhost/api/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: "offer", date: "2026-12-10" }),
      }),
      { params: Promise.resolve({ id: appId }) }
    );
    expect(invalidStageRes.status).toBe(400);

    const invalidDateRes = await PATCH(
      new Request(`http://localhost/api/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: "interview", date: "2026-02-30" }),
      }),
      { params: Promise.resolve({ id: appId }) }
    );
    expect(invalidDateRes.status).toBe(400);

    store.currentAuthUserId = "user-2";
    const otherUserRes = await PATCH(
      new Request(`http://localhost/api/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: "interview", date: "2026-12-10" }),
      }),
      { params: Promise.resolve({ id: appId }) }
    );
    expect(otherUserRes.status).toBe(404);
  });
});
