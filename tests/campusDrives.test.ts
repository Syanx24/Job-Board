import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildGmailQuery, DEFAULT_GMAIL_QUERY } from "../lib/gmail/fetchEmails";
import {
  buildClassificationSystemPrompt,
  buildClassificationUserPrompt,
  CLASSIFICATION_SYSTEM_PROMPT,
} from "../lib/llm/prompt";
import { emailClassificationSchema } from "../lib/llm/schema";
import { APPLICATION_STATUSES } from "../lib/status";
import { formatCampusDeadlineChip } from "../lib/stageEventDate";

// --- Hoisted mocks for DB & Clerk ---
const {
  mockSelectQueue,
  mockInsertedApps,
  mockUpdatedApps,
  mockInsertedStageDates,
  mockUpdatedStageDates,
  mockAuth,
  mockRequireAuthenticatedUser,
  mockSetUserIsStudent,
} = vi.hoisted(() => ({
  mockSelectQueue: [] as Array<unknown[]>,
  mockInsertedApps: [] as Array<Record<string, unknown>>,
  mockUpdatedApps: [] as Array<Record<string, unknown>>,
  mockInsertedStageDates: [] as Array<Record<string, unknown>>,
  mockUpdatedStageDates: [] as Array<Record<string, unknown>>,
  mockAuth: vi.fn(),
  mockRequireAuthenticatedUser: vi.fn(),
  mockSetUserIsStudent: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mockAuth,
}));

vi.mock("../lib/db/auth", () => ({
  requireAuthenticatedUser: mockRequireAuthenticatedUser,
}));

vi.mock("../lib/db/index", () => {
  const makeSelectChain = () => {
    const chain = {
      from: () => chain,
      where: () => ({
        orderBy: () => chain,
        limit: async () => mockSelectQueue.shift() ?? [],
        then: (
          resolve: (value: unknown[]) => unknown,
          reject?: (reason: unknown) => unknown
        ) => Promise.resolve(mockSelectQueue.shift() ?? []).then(resolve, reject),
      }),
      orderBy: () => chain,
      limit: async () => mockSelectQueue.shift() ?? [],
    };
    return chain;
  };

  const makeInsertChain = (table: unknown) => ({
    values: (vals: Record<string, unknown>) => {
      const hasEventAt = "eventAt" in vals;
      if (hasEventAt) {
        mockInsertedStageDates.push(vals);
      } else if ("company" in vals && "status" in vals) {
        mockInsertedApps.push(vals);
      }
      return {
        returning: async () => [{ id: "app-new-1", ...vals }],
        onConflictDoNothing: async () => undefined,
        onConflictDoUpdate: async ({ set }: { set: Record<string, unknown> }) => {
          if (hasEventAt) {
            mockUpdatedStageDates.push({ table, ...set });
          }
        },
      };
    },
  });

  const makeUpdateChain = () => ({
    set: (vals: Record<string, unknown>) => ({
      where: () => ({
        returning: async () => {
          const updated = {
            id: "app-1",
            company: "Acme",
            role: "SWE",
            threadId: null,
            firstSeenAt: new Date(),
            ...vals,
          };
          mockUpdatedApps.push(updated);
          return [updated];
        },
      }),
    }),
  });

  const tx = {
    select: () => makeSelectChain(),
    insert: (table: unknown) => makeInsertChain(table),
    update: () => makeUpdateChain(),
  };

  return {
    db: {
      transaction: async <T,>(fn: (t: typeof tx) => Promise<T>) => fn(tx),
      select: () => makeSelectChain(),
      update: () => makeUpdateChain(),
    },
  };
});

import { upsertFromClassification } from "../lib/db/queries";
import { PATCH as patchApplication } from "../app/api/applications/[id]/route";
import {
  GET as getStudentSetting,
  PATCH as patchStudentSetting,
} from "../app/api/account/student/route";

describe("Campus Drives & Student Mode", () => {
  beforeEach(() => {
    mockSelectQueue.length = 0;
    mockInsertedApps.length = 0;
    mockUpdatedApps.length = 0;
    mockInsertedStageDates.length = 0;
    mockUpdatedStageDates.length = 0;
    vi.clearAllMocks();
  });

  it("keeps non-student prompt, Gmail query, schema routing, and board columns identical", async () => {
    const sampleEmail = {
      messageId: "m-1",
      threadId: "t-1",
      sender: "hr@acme.example",
      subject: "Interview Invitation",
      date: "2026-12-01T10:00:00Z",
      body: "Interview on Dec 5 at 2 PM.",
      snippet: "Interview on Dec 5 at 2 PM.",
    };

    expect(buildGmailQuery(30, false)).toBe(DEFAULT_GMAIL_QUERY);
    expect(buildClassificationSystemPrompt(false)).toBe(
      CLASSIFICATION_SYSTEM_PROMPT
    );
    expect(buildClassificationUserPrompt(sampleEmail, "UTC", false)).toBe(
      buildClassificationUserPrompt(sampleEmail, "UTC")
    );

    const parsed = emailClassificationSchema.parse({
      is_job_related: true,
      company: "Acme",
      role: "Engineer",
      status: "applied",
      confidence: 0.9,
      date_phrase: null,
      time_phrase: null,
      timezone_phrase: null,
      date_kind: "none",
    });
    expect(parsed.email_kind).toBeUndefined();

    const nonStudentColumns = APPLICATION_STATUSES.filter(
      (s) => s !== "campus_drive"
    );
    expect(nonStudentColumns).toEqual([
      "applied",
      "assessment",
      "interview",
      "offer",
      "rejected",
      "needs_review",
    ]);

    // Non-student upsert ignores campus_drive status and routes normally
    mockSelectQueue.push([], []); // no thread match, no company+role match
    const res = await upsertFromClassification({
      userId: "user-1",
      threadId: "t-1",
      isStudent: false,
      emailDate: "2026-12-01T10:00:00Z",
      classification: {
        ...parsed,
        email_kind: "campus_opportunity",
      },
    });
    expect(res.action).toBe("created");
    expect(mockInsertedApps[0]?.status).toBe("applied");
  });

  it("creates a Campus Drives card with deadline under campus_drive, role Unknown Role, and no link stored", async () => {
    mockSelectQueue.push([], []); // no company match, no thread match

    const res = await upsertFromClassification({
      userId: "user-student",
      threadId: "thread-tp-1",
      isStudent: true,
      emailDate: "2026-11-25T09:00:00Z",
      classification: {
        is_job_related: true,
        email_kind: "campus_opportunity",
        company: "ExampleSoft Technologies",
        role: null,
        status: "campus_drive",
        confidence: 0.92,
        date_phrase: "30th November 2026",
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "deadline",
      },
    });

    expect(res.action).toBe("created");
    expect(mockInsertedApps[0]).toMatchObject({
      company: "ExampleSoft Technologies",
      role: "Unknown Role",
      status: "campus_drive",
    });
    expect(mockInsertedStageDates[0]).toMatchObject({
      stage: "campus_drive",
      source: "email",
      hasTime: false,
    });
    expect(
      (mockInsertedStageDates[0]?.eventAt as Date).toISOString()
    ).toBe("2026-11-30T00:00:00.000Z");
  });

  it("leaves updated_at unchanged on reminder with same deadline, and updates when deadline changes", async () => {
    const existingApp = {
      id: "app-campus-1",
      userId: "user-student",
      company: "ExampleSoft Technologies",
      role: "Unknown Role",
      status: "campus_drive",
      threadId: "thread-tp-1",
      firstSeenAt: new Date("2026-11-25T09:00:00Z"),
      updatedAt: new Date("2026-11-25T09:00:00Z"),
    };

    // 1. Same deadline reminder -> unchanged
    mockSelectQueue.push(
      [existingApp],
      [
        {
          eventAt: new Date("2026-11-30T00:00:00.000Z"),
          hasTime: false,
          source: "email",
        },
      ]
    );

    const sameRes = await upsertFromClassification({
      userId: "user-student",
      threadId: "thread-tp-2",
      isStudent: true,
      emailDate: "2026-11-28T10:00:00Z",
      classification: {
        is_job_related: true,
        email_kind: "campus_opportunity",
        company: "ExampleSoft Technologies",
        role: null,
        status: "campus_drive",
        confidence: 0.9,
        date_phrase: "30th November 2026",
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "deadline",
      },
    });
    expect(sameRes.action).toBe("unchanged");
    expect(mockUpdatedApps).toHaveLength(0);

    // 2. Changed deadline reminder -> updated
    mockSelectQueue.push(
      [existingApp],
      [
        {
          eventAt: new Date("2026-11-30T00:00:00.000Z"),
          hasTime: false,
          source: "email",
        },
      ]
    );

    const changedRes = await upsertFromClassification({
      userId: "user-student",
      threadId: "thread-tp-3",
      isStudent: true,
      emailDate: "2026-11-29T10:00:00Z",
      classification: {
        is_job_related: true,
        email_kind: "campus_opportunity",
        company: "ExampleSoft Technologies",
        role: null,
        status: "campus_drive",
        confidence: 0.9,
        date_phrase: "2nd December 2026",
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "deadline",
      },
    });
    expect(changedRes.action).toBe("updated");
    expect(mockUpdatedStageDates).toHaveLength(1);
    expect(mockUpdatedApps).toHaveLength(1);
  });

  it("does not overwrite a user-set deadline with an email deadline", async () => {
    const existingApp = {
      id: "app-campus-1",
      userId: "user-student",
      company: "ExampleSoft Technologies",
      role: "Unknown Role",
      status: "campus_drive",
      threadId: "thread-tp-1",
      firstSeenAt: new Date("2026-11-25T09:00:00Z"),
      updatedAt: new Date("2026-11-25T09:00:00Z"),
    };

    mockSelectQueue.push(
      [existingApp],
      [
        {
          eventAt: new Date("2026-12-05T00:00:00.000Z"),
          hasTime: false,
          source: "user",
        },
      ]
    );

    const res = await upsertFromClassification({
      userId: "user-student",
      threadId: "thread-tp-2",
      isStudent: true,
      emailDate: "2026-11-28T10:00:00Z",
      classification: {
        is_job_related: true,
        email_kind: "campus_opportunity",
        company: "ExampleSoft Technologies",
        role: null,
        status: "campus_drive",
        confidence: 0.9,
        date_phrase: "30th November 2026",
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "deadline",
      },
    });

    expect(res.action).toBe("unchanged");
    expect(mockUpdatedStageDates).toHaveLength(0);
  });

  it("moves a Campus Drives card forward when a later application_update email arrives for the same company", async () => {
    const existingCampusCard = {
      id: "app-campus-1",
      userId: "user-student",
      company: "ExampleSoft Technologies",
      role: "Unknown Role",
      status: "campus_drive",
      threadId: "thread-tp-1",
      firstSeenAt: new Date("2026-11-25T09:00:00Z"),
      updatedAt: new Date("2026-11-25T09:00:00Z"),
    };

    // thread miss -> company+role miss -> campus_drive company fallback hit!
    mockSelectQueue.push([], [], [existingCampusCard]);

    const res = await upsertFromClassification({
      userId: "user-student",
      threadId: "thread-oa-99",
      isStudent: true,
      emailDate: "2026-12-02T12:00:00Z",
      classification: {
        is_job_related: true,
        email_kind: "application_update",
        company: "ExampleSoft Technologies",
        role: "SDE Intern",
        status: "assessment",
        confidence: 0.93,
        date_phrase: null,
        time_phrase: null,
        timezone_phrase: null,
        date_kind: "none",
      },
    });

    expect(res.action).toBe("updated");
    expect(mockUpdatedApps[0]).toMatchObject({
      status: "assessment",
      role: "SDE Intern",
    });
  });

  it("rejects moving a card into campus_drive for non-students and allows it for students", async () => {
    const appId = "11111111-1111-4111-8111-111111111111";
    mockAuth.mockResolvedValue({ userId: "clerk-1" });

    // Non-student -> 400
    mockRequireAuthenticatedUser.mockResolvedValueOnce({
      id: "user-1",
      clerkId: "clerk-1",
      isStudent: false,
    });
    const nonStudentRes = await patchApplication(
      new Request(`http://localhost/api/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "campus_drive" }),
      }),
      { params: Promise.resolve({ id: appId }) }
    );
    expect(nonStudentRes.status).toBe(400);

    // Student -> 200 (when moveApplicationManually succeeds; here we verify it passes the guard)
    mockRequireAuthenticatedUser.mockResolvedValueOnce({
      id: "user-1",
      clerkId: "clerk-1",
      isStudent: true,
    });
    mockSelectQueue.push([
      {
        id: appId,
        userId: "user-1",
        company: "Acme",
        role: "SWE",
        status: "applied",
        threadId: null,
        firstSeenAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    mockSelectQueue.push([{ confidence: 0.9 }]);
    mockSelectQueue.push([]);
    const studentRes = await patchApplication(
      new Request(`http://localhost/api/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "campus_drive" }),
      }),
      { params: Promise.resolve({ id: appId }) }
    );
    expect(studentRes.status).toBe(200);
  });

  it("reads and saves is_student scoped to the authenticated user", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-1" });
    mockRequireAuthenticatedUser.mockResolvedValue({
      id: "user-1",
      clerkId: "clerk-1",
      isStudent: null,
    });
    mockSetUserIsStudent.mockResolvedValue(true);

    const getRes = await getStudentSetting();
    expect(getRes.status).toBe(200);
    await expect(getRes.json()).resolves.toEqual({ isStudent: null });

    const patchRes = await patchStudentSetting(
      new Request("http://localhost/api/account/student", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isStudent: true }),
      })
    );
    expect(patchRes.status).toBe(200);
    await expect(patchRes.json()).resolves.toEqual({ isStudent: true });
  });

  it("formats campus deadline chip tones accurately (today, soon, past, upcoming)", () => {
    const now = new Date("2026-11-28T12:00:00Z");

    expect(
      formatCampusDeadlineChip(
        {
          stage: "campus_drive",
          eventAt: "2026-11-28T00:00:00.000Z",
          hasTime: false,
          source: "email",
        },
        now
      )
    ).toEqual({ label: "Register by Sat 28 Nov", tone: "today" });

    expect(
      formatCampusDeadlineChip(
        {
          stage: "campus_drive",
          eventAt: "2026-11-30T00:00:00.000Z",
          hasTime: false,
          source: "email",
        },
        now
      )
    ).toEqual({ label: "Register by Mon 30 Nov", tone: "soon" });

    expect(
      formatCampusDeadlineChip(
        {
          stage: "campus_drive",
          eventAt: "2026-11-27T00:00:00.000Z",
          hasTime: false,
          source: "email",
        },
        now
      )
    ).toEqual({ label: "Deadline passed", tone: "past" });
  });
});
