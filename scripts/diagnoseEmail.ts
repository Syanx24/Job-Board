import { and, eq } from "drizzle-orm";
import { db } from "../lib/db";
import { applications, processedEmails, users } from "../lib/db/schema";
import { LOW_CONFIDENCE_THRESHOLD } from "../lib/db/queries";
import { createGmailClientForUser } from "../lib/gmail/client";
import {
  buildGmailQuery,
  DEFAULT_LOOKBACK_DAYS,
  DEFAULT_MAX_EMAILS_PER_SYNC,
} from "../lib/gmail/fetchEmails";
import { parseEmail } from "../lib/gmail/parseEmail";
import { classifyEmail } from "../lib/llm/classify";
import { canMove, type ApplicationStatus } from "../lib/status";

interface StageReport {
  stage: string;
  outcome: "PASS" | "FAIL" | "INFO";
  reason: string;
}

interface ParsedArgs {
  userId?: string;
  lookbackDays: number;
  messageIds: string[];
}

function parseCliArgs(argv: string[]): ParsedArgs {
  let userId: string | undefined;
  let lookbackDays = DEFAULT_LOOKBACK_DAYS;
  const messageIds: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--user-id") {
      const next = argv[i + 1];
      if (!next) {
        throw new Error("--user-id requires a value");
      }
      userId = next;
      i += 1;
      continue;
    }
    if (arg === "--days") {
      const next = argv[i + 1];
      const parsed = next ? Number(next) : NaN;
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error("--days requires a positive integer");
      }
      lookbackDays = parsed;
      i += 1;
      continue;
    }
    if (!arg.startsWith("--")) {
      messageIds.push(arg);
    } else {
      throw new Error(`Unknown flag: ${arg}`);
    }
  }

  return { userId, lookbackDays, messageIds };
}

function sanitizeStoredResult(raw: unknown): string {
  if (typeof raw !== "object" || raw === null) {
    return String(raw);
  }

  const record = raw as Record<string, unknown>;
  const parts: string[] = [];

  if (typeof record.ok === "boolean") {
    parts.push(`ok=${record.ok}`);
  }
  if (typeof record.error === "string") {
    parts.push(`error=${record.error}`);
  }

  const cls = record.classification;
  if (typeof cls === "object" && cls !== null) {
    const c = cls as Record<string, unknown>;
    parts.push(
      `is_job_related=${String(c.is_job_related)}`,
      `company=${String(c.company)}`,
      `role=${String(c.role)}`,
      `status=${String(c.status)}`,
      `confidence=${String(c.confidence)}`
    );
  }

  return parts.length > 0 ? parts.join(", ") : "unrecognized_result_shape";
}

function printStageTable(messageId: string, rows: StageReport[]): void {
  console.log(`\n=== Message ID: ${messageId} ===`);
  console.log("| Stage | Status | Reason |");
  console.log("| --- | --- | --- |");
  for (const row of rows) {
    const safeReason = row.reason.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
    console.log(`| ${row.stage} | ${row.outcome} | ${safeReason} |`);
  }
}

async function resolveUser(userIdArg?: string) {
  if (userIdArg) {
    const rows = await db
      .select({
        id: users.id,
        clerkId: users.clerkId,
        lastHistoryId: users.lastHistoryId,
        gmailConnected: users.gmailConnected,
      })
      .from(users)
      .where(eq(users.id, userIdArg));

    if (rows.length === 0) {
      throw new Error(`No user found for --user-id ${userIdArg}`);
    }
    return rows[0];
  }

  const allUsers = await db
    .select({
      id: users.id,
      clerkId: users.clerkId,
      lastHistoryId: users.lastHistoryId,
      gmailConnected: users.gmailConnected,
    })
    .from(users);

  if (allUsers.length === 0) {
    throw new Error("No users found in database");
  }
  if (allUsers.length > 1) {
    const ids = allUsers.map((u) => u.id).join(", ");
    throw new Error(
      `Multiple users found (${ids}). Re-run with --user-id <uuid>.`
    );
  }
  return allUsers[0];
}

async function main(): Promise<void> {
  const { userId, lookbackDays, messageIds } = parseCliArgs(
    process.argv.slice(2)
  );

  if (messageIds.length === 0) {
    console.error(
      "Usage: npx tsx --env-file=.env.local scripts/diagnoseEmail.ts [--user-id <uuid>] [--days <n>] <messageId1> [messageId2 ...]"
    );
    process.exitCode = 1;
    return;
  }

  const user = await resolveUser(userId);
  if (!user.gmailConnected) {
    throw new Error(`User ${user.id} does not have Gmail connected`);
  }

  const gmail = await createGmailClientForUser(user.clerkId);
  const query = buildGmailQuery(lookbackDays);

  const searchResponse = await gmail.users.messages.list({
    userId: "me",
    q: query,
    maxResults: DEFAULT_MAX_EMAILS_PER_SYNC,
  });

  const matchedIds = new Set(
    (searchResponse.data.messages ?? [])
      .map((m) => m.id)
      .filter((id): id is string => Boolean(id))
  );
  const truncatedByCap = Boolean(searchResponse.data.nextPageToken);

  console.log(
    `Diagnosing ${messageIds.length} message(s) for user=${user.id} query="${query}" matchedCount=${matchedIds.size} cappedAt${DEFAULT_MAX_EMAILS_PER_SYNC}=${truncatedByCap}`
  );

  for (const messageId of messageIds) {
    const rows: StageReport[] = [];

    // 1. Gmail search query check
    const inSearchResults = matchedIds.has(messageId);
    rows.push({
      stage: "1. Gmail search query",
      outcome: inSearchResults ? "PASS" : "FAIL",
      reason: inSearchResults
        ? `Returned in top ${DEFAULT_MAX_EMAILS_PER_SYNC} results for query`
        : `Not in top ${DEFAULT_MAX_EMAILS_PER_SYNC} results (capped=${truncatedByCap})`,
    });

    // 2. processed_emails lookup (scoped by userId)
    const processedRows = await db
      .select({
        confidence: processedEmails.confidence,
        result: processedEmails.result,
        createdAt: processedEmails.createdAt,
      })
      .from(processedEmails)
      .where(
        and(
          eq(processedEmails.userId, user.id),
          eq(processedEmails.messageId, messageId)
        )
      );

    if (processedRows.length > 0) {
      const row = processedRows[0];
      rows.push({
        stage: "2. processed_emails",
        outcome: "FAIL",
        reason: `Already recorded at ${row.createdAt.toISOString()} (${sanitizeStoredResult(row.result)})`,
      });
    } else {
      rows.push({
        stage: "2. processed_emails",
        outcome: "PASS",
        reason: "Not present in processed_emails for this user",
      });
    }

    // 3. Fetch & parse
    let parsed: ReturnType<typeof parseEmail> | null = null;
    let messageHistoryId: string | null = null;
    try {
      const raw = await gmail.users.messages.get({
        userId: "me",
        id: messageId,
        format: "full",
      });
      messageHistoryId = raw.data.historyId ?? null;
      parsed = parseEmail(raw.data);
      const bodyEmpty = parsed.body.trim().length === 0;
      rows.push({
        stage: "3. Fetch & parse",
        outcome: bodyEmpty ? "FAIL" : "PASS",
        reason: `bodyEmpty=${bodyEmpty}, bodyLength=${parsed.body.length}, hasThreadId=${Boolean(parsed.threadId)}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown fetch error";
      rows.push({
        stage: "3. Fetch & parse",
        outcome: "FAIL",
        reason: `Fetch/parse threw error: ${msg}`,
      });
      printStageTable(messageId, rows);
      continue;
    }

    // 4. Classifier
    const classification = await classifyEmail(parsed);
    if (!classification.ok) {
      rows.push({
        stage: "4. Classifier",
        outcome: "FAIL",
        reason: `zodOrClassifyPassed=false, transient=${Boolean(classification.transient)}, error=${classification.error}`,
      });
      rows.push({
        stage: "5. Upsert dry-run",
        outcome: "FAIL",
        reason: "Skipped because classifier failed",
      });
    } else {
      const data = classification.data;
      rows.push({
        stage: "4. Classifier",
        outcome: data.is_job_related ? "PASS" : "FAIL",
        reason: `zodValid=true, is_job_related=${data.is_job_related}, company=${String(data.company)}, role=${String(data.role)}, status=${String(data.status)}, confidence=${data.confidence}`,
      });

      // 5. Dry-run upsert & column routing (scoped by userId, read-only)
      if (!data.is_job_related) {
        rows.push({
          stage: "5. Upsert dry-run",
          outcome: "FAIL",
          reason: "Would be ignored (final_status=ignored, review_reason=not_job_related)",
        });
      } else {
        const isLowConfidence = data.confidence < LOW_CONFIDENCE_THRESHOLD;
        const isNullStatus = data.status === null;
        const targetStatus: ApplicationStatus =
          isLowConfidence || data.status === null
            ? "needs_review"
            : data.status;

        const reviewReasons: string[] = [];
        if (!data.company) reviewReasons.push("no_company_match");
        if (isNullStatus) reviewReasons.push("null_status");
        if (isLowConfidence) reviewReasons.push("low_confidence");
        const reviewReasonText =
          reviewReasons.length > 0 ? reviewReasons.join("+") : "none";

        const userApps = await db
          .select({
            id: applications.id,
            company: applications.company,
            role: applications.role,
            status: applications.status,
            threadId: applications.threadId,
          })
          .from(applications)
          .where(eq(applications.userId, user.id));

        const threadMatch = parsed.threadId
          ? userApps.find((a) => a.threadId === parsed.threadId)
          : undefined;
        const companyRoleMatch =
          !threadMatch && data.company && data.role
            ? userApps.find(
                (a) =>
                  a.company.toLowerCase() === data.company?.toLowerCase() &&
                  a.role?.toLowerCase() === data.role?.toLowerCase()
              )
            : undefined;
        const existing = threadMatch ?? companyRoleMatch;

        if (existing) {
          const allowed = canMove(
            existing.status as ApplicationStatus,
            targetStatus,
            false
          );
          rows.push({
            stage: "5. Upsert dry-run",
            outcome: allowed ? "PASS" : "INFO",
            reason: allowed
              ? `Would update existing card (${existing.id}) from ${existing.status} -> ${targetStatus} (review_reason=${reviewReasonText})`
              : `Would leave existing card (${existing.id}) unchanged at ${existing.status}; target=${targetStatus} disallowed by canMove (review_reason=${reviewReasonText})`,
          });
        } else {
          rows.push({
            stage: "5. Upsert dry-run",
            outcome: "PASS",
            reason: `Would create new card in column=${targetStatus} (review_reason=${reviewReasonText})`,
          });
        }
      }
    }

    // 6. Incremental historyId check
    if (!user.lastHistoryId || !messageHistoryId) {
      rows.push({
        stage: "6. Incremental historyId",
        outcome: "INFO",
        reason: `stored last_history_id=${String(user.lastHistoryId)}, message historyId=${String(messageHistoryId)}`,
      });
    } else {
      const stored = BigInt(user.lastHistoryId);
      const msgHist = BigInt(messageHistoryId);
      const relation =
        stored < msgHist
          ? "BEFORE message historyId (incremental sync WOULD include it)"
          : stored === msgHist
            ? "EQUAL to message historyId (incremental sync may miss it)"
            : "AFTER message historyId (incremental sync WOULD MISS it)";
      rows.push({
        stage: "6. Incremental historyId",
        outcome: stored < msgHist ? "PASS" : "FAIL",
        reason: `stored=${stored.toString()} vs message=${msgHist.toString()} -> ${relation}`,
      });
    }

    printStageTable(messageId, rows);
  }
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error(
      "Diagnostic script failed:",
      err instanceof Error ? err.message : "Unknown error"
    );
    process.exit(1);
  });
