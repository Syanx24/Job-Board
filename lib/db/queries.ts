import { and, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import { parseValidDate } from "../eventDate";
import type {
  EmailClassification,
  StudentEmailClassification,
} from "../llm/schema";
import { resolveEventDate } from "../resolveEventDate";
import { canMove, type ApplicationStatus } from "../status";
import {
  isDatedStage,
  type DatedStage,
  type StageDateInfo,
} from "../stageEventDate";
import { db } from "./index";
import {
  applications,
  applicationStageDates,
  corrections,
  processedEmails,
  statusEvents,
  users,
  type Application,
  type User,
} from "./schema";

export const LOW_CONFIDENCE_THRESHOLD = 0.7;

export interface UpsertClassificationInput {
  userId: string;
  threadId: string | null;
  classification: EmailClassification | StudentEmailClassification;
  emailDate?: string | null;
  userTimezone?: string | null;
  isStudent?: boolean;
}

export type UpsertClassificationResult =
  | { action: "ignored" }
  | { action: "created"; application: Application }
  | { action: "updated"; application: Application }
  | { action: "unchanged"; application: Application };

export interface ApplicationWithConfidence {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  threadId: string | null;
  firstSeenAt: string;
  updatedAt: string;
  confidence: number | null;
  stageDates: Partial<Record<DatedStage, StageDateInfo>>;
}

export async function getUserById(userId: string): Promise<User | null> {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  return user ?? null;
}

export async function hasProcessedEmail(
  userId: string,
  messageId: string
): Promise<boolean> {
  const [existing] = await db
    .select({ messageId: processedEmails.messageId })
    .from(processedEmails)
    .where(
      and(
        eq(processedEmails.userId, userId),
        eq(processedEmails.messageId, messageId)
      )
    )
    .limit(1);

  return Boolean(existing);
}

export async function getProcessedMessageIds(
  userId: string,
  messageIds: string[]
): Promise<Set<string>> {
  if (messageIds.length === 0) {
    return new Set();
  }

  const rows = await db
    .select({ messageId: processedEmails.messageId })
    .from(processedEmails)
    .where(
      and(
        eq(processedEmails.userId, userId),
        inArray(processedEmails.messageId, messageIds)
      )
    );

  return new Set(rows.map((r) => r.messageId));
}

export interface RecordProcessedEmailInput {
  userId: string;
  messageId: string;
  confidence: number | null;
  result: Record<string, unknown>;
}

export async function recordProcessedEmail(
  input: RecordProcessedEmailInput
): Promise<void> {
  await db
    .insert(processedEmails)
    .values({
      userId: input.userId,
      messageId: input.messageId,
      confidence: input.confidence,
      result: input.result,
    })
    .onConflictDoNothing({
      target: [processedEmails.userId, processedEmails.messageId],
    });
}

export async function updateUserSyncState(
  userId: string,
  historyId: string | null
): Promise<void> {
  await db
    .update(users)
    .set({
      lastHistoryId: historyId,
      lastSyncedAt: new Date(),
      gmailConnected: true,
    })
    .where(eq(users.id, userId));
}

export async function markUserGmailDisconnected(userId: string): Promise<void> {
  await db
    .update(users)
    .set({ gmailConnected: false })
    .where(eq(users.id, userId));
}

export async function setUserGmailConnected(
  userId: string,
  connected: boolean
): Promise<void> {
  await db
    .update(users)
    .set({ gmailConnected: connected })
    .where(eq(users.id, userId));
}

export async function setUserIsStudent(
  userId: string,
  isStudent: boolean
): Promise<boolean> {
  const [updated] = await db
    .update(users)
    .set({ isStudent })
    .where(eq(users.id, userId))
    .returning({ isStudent: users.isStudent });

  return updated?.isStudent ?? isStudent;
}

export async function getApplicationsWithConfidence(
  userId: string
): Promise<ApplicationWithConfidence[]> {
  const userApps = await db
    .select()
    .from(applications)
    .where(eq(applications.userId, userId))
    .orderBy(desc(applications.updatedAt));

  if (userApps.length === 0) {
    return [];
  }

  const appIds = userApps.map((a) => a.id);
  const events = await db
    .select({
      applicationId: statusEvents.applicationId,
      confidence: statusEvents.confidence,
      createdAt: statusEvents.createdAt,
    })
    .from(statusEvents)
    .where(inArray(statusEvents.applicationId, appIds))
    .orderBy(desc(statusEvents.createdAt));

  const latestConfidenceByApp = new Map<string, number | null>();
  for (const evt of events) {
    if (!latestConfidenceByApp.has(evt.applicationId)) {
      latestConfidenceByApp.set(evt.applicationId, evt.confidence ?? null);
    }
  }

  const stageDateRows = await db
    .select({
      applicationId: applicationStageDates.applicationId,
      stage: applicationStageDates.stage,
      eventAt: applicationStageDates.eventAt,
      hasTime: applicationStageDates.hasTime,
      source: applicationStageDates.source,
    })
    .from(applicationStageDates)
    .where(
      and(
        eq(applicationStageDates.userId, userId),
        inArray(applicationStageDates.applicationId, appIds)
      )
    );

  const stageDatesByApp = new Map<
    string,
    Partial<Record<DatedStage, StageDateInfo>>
  >();
  for (const row of stageDateRows) {
    if (!isDatedStage(row.stage)) continue;
    const existing = stageDatesByApp.get(row.applicationId) ?? {};
    existing[row.stage] = {
      stage: row.stage,
      eventAt: row.eventAt.toISOString(),
      hasTime: row.hasTime,
      source: row.source,
    };
    stageDatesByApp.set(row.applicationId, existing);
  }

  return userApps.map((app) => ({
    id: app.id,
    company: app.company,
    role: app.role,
    status: app.status,
    threadId: app.threadId,
    firstSeenAt: app.firstSeenAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
    confidence: latestConfidenceByApp.get(app.id) ?? null,
    stageDates: stageDatesByApp.get(app.id) ?? {},
  }));
}

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function loadStageDatesForApp(
  tx: DbTransaction,
  userId: string,
  applicationId: string
): Promise<Partial<Record<DatedStage, StageDateInfo>>> {
  const rows = await tx
    .select({
      stage: applicationStageDates.stage,
      eventAt: applicationStageDates.eventAt,
      hasTime: applicationStageDates.hasTime,
      source: applicationStageDates.source,
    })
    .from(applicationStageDates)
    .where(
      and(
        eq(applicationStageDates.applicationId, applicationId),
        eq(applicationStageDates.userId, userId)
      )
    );

  const map: Partial<Record<DatedStage, StageDateInfo>> = {};
  for (const row of rows) {
    if (!isDatedStage(row.stage)) continue;
    map[row.stage] = {
      stage: row.stage,
      eventAt: row.eventAt.toISOString(),
      hasTime: row.hasTime,
      source: row.source,
    };
  }
  return map;
}

function toApplicationWithConfidence(
  app: Application,
  confidence: number | null,
  stageDates: Partial<Record<DatedStage, StageDateInfo>>
): ApplicationWithConfidence {
  return {
    id: app.id,
    company: app.company,
    role: app.role,
    status: app.status,
    threadId: app.threadId,
    firstSeenAt: app.firstSeenAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
    confidence,
    stageDates,
  };
}

/**
 * Manually moves an application card on the Kanban board.
 * Scoped by `userId`, always permitted by `canMove(..., true)`,
 * records both a `status_events` row and a `corrections` row,
 * and never creates or modifies per-stage event dates.
 */
export async function moveApplicationManually(
  userId: string,
  applicationId: string,
  newStatus: ApplicationStatus
): Promise<ApplicationWithConfidence | null> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(applications)
      .where(
        and(eq(applications.id, applicationId), eq(applications.userId, userId))
      )
      .limit(1);

    if (!existing) {
      return null;
    }

    if (!canMove(existing.status, newStatus, true)) {
      return null;
    }

    const [latestEvent] = await tx
      .select({ confidence: statusEvents.confidence })
      .from(statusEvents)
      .where(eq(statusEvents.applicationId, existing.id))
      .orderBy(desc(statusEvents.createdAt))
      .limit(1);

    const stageDates = await loadStageDatesForApp(tx, userId, existing.id);

    if (existing.status === newStatus) {
      return toApplicationWithConfidence(
        existing,
        latestEvent?.confidence ?? null,
        stageDates
      );
    }

    const now = new Date();
    const [updated] = await tx
      .update(applications)
      .set({
        status: newStatus,
        updatedAt: now,
      })
      .where(
        and(eq(applications.id, applicationId), eq(applications.userId, userId))
      )
      .returning();

    await tx.insert(statusEvents).values({
      applicationId: existing.id,
      fromStatus: existing.status,
      toStatus: newStatus,
      confidence: null,
    });

    await tx.insert(corrections).values({
      applicationId: existing.id,
      oldStatus: existing.status,
      newStatus,
    });

    return toApplicationWithConfidence(
      updated,
      latestEvent?.confidence ?? null,
      stageDates
    );
  });
}

export type SetStageDateInput =
  | { stage: DatedStage; clear: true }
  | { stage: DatedStage; clear?: false; eventAt: Date; hasTime: boolean };

/**
 * Sets or clears a user-entered event date for a specific stage (`assessment` or `interview`).
 * Scoped by `userId`. Updates `applications.updatedAt` without writing `status_events` or `corrections`.
 */
export async function setApplicationStageDate(
  userId: string,
  applicationId: string,
  input: SetStageDateInput
): Promise<ApplicationWithConfidence | null> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(applications)
      .where(
        and(eq(applications.id, applicationId), eq(applications.userId, userId))
      )
      .limit(1);

    if (!existing) {
      return null;
    }

    const now = new Date();
    if (input.clear) {
      await tx
        .delete(applicationStageDates)
        .where(
          and(
            eq(applicationStageDates.applicationId, existing.id),
            eq(applicationStageDates.userId, userId),
            eq(applicationStageDates.stage, input.stage)
          )
        );
    } else {
      await tx
        .insert(applicationStageDates)
        .values({
          applicationId: existing.id,
          userId,
          stage: input.stage,
          eventAt: input.eventAt,
          hasTime: input.hasTime,
          source: "user",
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            applicationStageDates.applicationId,
            applicationStageDates.stage,
          ],
          set: {
            eventAt: input.eventAt,
            hasTime: input.hasTime,
            source: "user",
            updatedAt: now,
          },
        });
    }

    const [updated] = await tx
      .update(applications)
      .set({ updatedAt: now })
      .where(
        and(eq(applications.id, existing.id), eq(applications.userId, userId))
      )
      .returning();

    const [latestEvent] = await tx
      .select({ confidence: statusEvents.confidence })
      .from(statusEvents)
      .where(eq(statusEvents.applicationId, existing.id))
      .orderBy(desc(statusEvents.createdAt))
      .limit(1);

    const stageDates = await loadStageDatesForApp(tx, userId, existing.id);

    return toApplicationWithConfidence(
      updated,
      latestEvent?.confidence ?? null,
      stageDates
    );
  });
}

/**
 * Deletes a single application record belonging to `userId`.
 * Cascading foreign keys remove related `status_events` and `corrections`.
 */
export async function deleteApplicationForUser(
  userId: string,
  applicationId: string
): Promise<boolean> {
  const [deleted] = await db
    .delete(applications)
    .where(
      and(eq(applications.id, applicationId), eq(applications.userId, userId))
    )
    .returning({ id: applications.id });

  return Boolean(deleted);
}

/**
 * Upserts an application record from an LLM classification inside a transaction.
 * - Matches by `threadId` first, then by `company` + `role` (scoped to `userId`).
 * - Sends classifications with confidence < 0.7 (or null status) to `needs_review`.
 * - Updates status only when `canMove()` permits it.
 * - Writes a `status_events` row on creation or status change.
 */
export async function upsertFromClassification(
  input: UpsertClassificationInput
): Promise<UpsertClassificationResult> {
  const {
    userId,
    threadId,
    classification,
    emailDate,
    isStudent = false,
  } = input;

  const emailKind = classification.email_kind ?? "application_update";

  if (!classification.is_job_related || emailKind === "not_job_related") {
    return { action: "ignored" };
  }

  const isCampusOpportunity =
    isStudent && emailKind === "campus_opportunity";

  const trimmedCompany = classification.company?.trim() ?? "";
  const trimmedRole = classification.role?.trim() ?? "";
  const companyName = trimmedCompany || "Unknown Company";
  const roleName = trimmedRole || "Unknown Role";

  let targetStatus: ApplicationStatus;
  if (isCampusOpportunity) {
    targetStatus =
      classification.confidence < LOW_CONFIDENCE_THRESHOLD
        ? "needs_review"
        : "campus_drive";
  } else {
    const rawStatus: ApplicationStatus | null =
      !isStudent && classification.status === "campus_drive"
        ? "applied"
        : classification.status;
    targetStatus =
      classification.confidence < LOW_CONFIDENCE_THRESHOLD || rawStatus === null
        ? "needs_review"
        : rawStatus;
  }

  const parsedEmailDate = parseValidDate(emailDate);
  const createdTimestamp = parsedEmailDate ?? new Date();
  const classifiedDatedStage: DatedStage | null = isCampusOpportunity
    ? targetStatus === "campus_drive"
      ? "campus_drive"
      : null
    : targetStatus !== "needs_review" &&
        classification.status &&
        isDatedStage(classification.status)
      ? classification.status
      : null;
  const resolvedStageDate = classifiedDatedStage
    ? resolveEventDate({
        date_phrase: classification.date_phrase,
        time_phrase: classification.time_phrase,
        timezone_phrase: classification.timezone_phrase,
        date_kind: classification.date_kind,
        emailSentDate: emailDate,
        userTimezone:
          input.userTimezone ??
          (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"),
      })
    : { hasDate: false as const };
  const parsedStageDate = resolvedStageDate.hasDate
    ? { eventAt: resolvedStageDate.eventAt, hasTime: resolvedStageDate.hasTime }
    : null;

  return db.transaction(async (tx) => {
    let existing: Application | undefined;

    if (isCampusOpportunity) {
      if (trimmedCompany) {
        const [byCompany] = await tx
          .select()
          .from(applications)
          .where(
            and(
              eq(applications.userId, userId),
              ilike(applications.company, trimmedCompany)
            )
          )
          .limit(1);
        existing = byCompany;
      }

      if (!existing && threadId) {
        const [byThread] = await tx
          .select()
          .from(applications)
          .where(
            and(
              eq(applications.userId, userId),
              eq(applications.threadId, threadId)
            )
          )
          .limit(1);
        existing = byThread;
      }
    } else {
      if (threadId) {
        const [byThread] = await tx
          .select()
          .from(applications)
          .where(
            and(
              eq(applications.userId, userId),
              eq(applications.threadId, threadId)
            )
          )
          .limit(1);
        existing = byThread;
      }

      if (!existing && classification.company) {
        const [byCompanyRole] = await tx
          .select()
          .from(applications)
          .where(
            and(
              eq(applications.userId, userId),
              ilike(applications.company, companyName),
              ilike(applications.role, roleName)
            )
          )
          .limit(1);
        existing = byCompanyRole;
      }

      if (!existing && isStudent && trimmedCompany) {
        const [byCampusCompany] = await tx
          .select()
          .from(applications)
          .where(
            and(
              eq(applications.userId, userId),
              eq(applications.status, "campus_drive"),
              ilike(applications.company, trimmedCompany)
            )
          )
          .limit(1);
        existing = byCampusCompany;
      }
    }

    if (!existing) {
      const [created] = await tx
        .insert(applications)
        .values({
          userId,
          company: companyName,
          role: roleName,
          status: targetStatus,
          threadId: threadId || null,
          firstSeenAt: createdTimestamp,
          updatedAt: createdTimestamp,
        })
        .returning();

      await tx.insert(statusEvents).values({
        applicationId: created.id,
        fromStatus: null,
        toStatus: targetStatus,
        confidence: classification.confidence,
      });

      if (classifiedDatedStage && parsedStageDate) {
        await tx
          .insert(applicationStageDates)
          .values({
            applicationId: created.id,
            userId,
            stage: classifiedDatedStage,
            eventAt: parsedStageDate.eventAt,
            hasTime: parsedStageDate.hasTime,
            source: "email",
          })
          .onConflictDoNothing();
      }

      return { action: "created", application: created };
    }

    const statusMovedForward = canMove(existing.status, targetStatus, false);
    const nextCompany =
      trimmedCompany &&
        (existing.company === "Unknown Company" ||
          existing.company.toLowerCase() !== trimmedCompany.toLowerCase())
        ? trimmedCompany
        : existing.company;
    const nextRole =
      trimmedRole &&
        (existing.role === "Unknown Role" ||
          existing.role.toLowerCase() !== trimmedRole.toLowerCase())
        ? trimmedRole
        : existing.role;
    const companyChanged = nextCompany !== existing.company;
    const roleChanged = nextRole !== existing.role;

    let stageDateChanged = false;
    if (classifiedDatedStage && parsedStageDate) {
      const [existingStageDate] = await tx
        .select({
          eventAt: applicationStageDates.eventAt,
          hasTime: applicationStageDates.hasTime,
          source: applicationStageDates.source,
        })
        .from(applicationStageDates)
        .where(
          and(
            eq(applicationStageDates.applicationId, existing.id),
            eq(applicationStageDates.userId, userId),
            eq(applicationStageDates.stage, classifiedDatedStage)
          )
        )
        .limit(1);

      if (existingStageDate?.source !== "user") {
        const isSameDate =
          existingStageDate &&
          existingStageDate.eventAt.getTime() ===
            parsedStageDate.eventAt.getTime() &&
          existingStageDate.hasTime === parsedStageDate.hasTime;

        if (!isSameDate) {
          await tx
            .insert(applicationStageDates)
            .values({
              applicationId: existing.id,
              userId,
              stage: classifiedDatedStage,
              eventAt: parsedStageDate.eventAt,
              hasTime: parsedStageDate.hasTime,
              source: "email",
              updatedAt: createdTimestamp,
            })
            .onConflictDoUpdate({
              target: [
                applicationStageDates.applicationId,
                applicationStageDates.stage,
              ],
              set: {
                eventAt: parsedStageDate.eventAt,
                hasTime: parsedStageDate.hasTime,
                source: "email",
                updatedAt: createdTimestamp,
              },
            });
          stageDateChanged = true;
        }
      }
    }

    if (
      !statusMovedForward &&
      !companyChanged &&
      !roleChanged &&
      !stageDateChanged
    ) {
      return { action: "unchanged", application: existing };
    }

    const nextStatus = statusMovedForward ? targetStatus : existing.status;
    const nextUpdatedAt = parsedEmailDate ?? existing.updatedAt;

    const [updated] = await tx
      .update(applications)
      .set({
        company: nextCompany,
        role: nextRole,
        status: nextStatus,
        threadId: existing.threadId ?? (threadId || null),
        updatedAt: nextUpdatedAt,
      })
      .where(
        and(eq(applications.id, existing.id), eq(applications.userId, userId))
      )
      .returning();

    if (statusMovedForward) {
      await tx.insert(statusEvents).values({
        applicationId: existing.id,
        fromStatus: existing.status,
        toStatus: targetStatus,
        confidence: classification.confidence,
      });
    }

    return { action: "updated", application: updated };
  });
}

/**
 * Deletes all data belonging to the authenticated Clerk user across every table.
 */
export async function deleteAllUserData(clerkId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [user] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.clerkId, clerkId))
      .limit(1);

    if (!user) {
      return false;
    }

    const userApps = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.userId, user.id));

    const appIds = userApps.map((a) => a.id);

    if (appIds.length > 0) {
      await tx
        .delete(corrections)
        .where(inArray(corrections.applicationId, appIds));
      await tx
        .delete(statusEvents)
        .where(inArray(statusEvents.applicationId, appIds));
      await tx.delete(applications).where(eq(applications.userId, user.id));
    }

    await tx
      .delete(applicationStageDates)
      .where(eq(applicationStageDates.userId, user.id));
    await tx
      .delete(processedEmails)
      .where(eq(processedEmails.userId, user.id));
    await tx.delete(users).where(eq(users.id, user.id));

    return true;
  });
}

export interface UserSettingsStats {
  processedCount: number;
  needsReviewCount: number;
}

/**
 * Returns aggregate email-processing and review counts scoped to `userId`.
 */
export async function getUserSettingsStats(
  userId: string
): Promise<UserSettingsStats> {
  const [[processedRow], [needsReviewRow]] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(processedEmails)
      .where(
        and(
          eq(processedEmails.userId, userId),
          sql`(${processedEmails.result}->>'ok') = 'true'`
        )
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(applications)
      .where(
        and(
          eq(applications.userId, userId),
          eq(applications.status, "needs_review")
        )
      ),
  ]);

  return {
    processedCount: processedRow?.count ?? 0,
    needsReviewCount: needsReviewRow?.count ?? 0,
  };
}
