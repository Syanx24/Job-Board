import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { requireAuthenticatedUser } from "@/lib/db/auth";
import { logger } from "@/lib/logger";
import { getSyncQueue } from "@/worker/queue";

export async function GET(request: Request) {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const user = await requireAuthenticatedUser();

    const requestedId = new URL(request.url).searchParams.get("jobId");
    const queue = getSyncQueue();
    const jobId = requestedId ?? await queue.getDeduplicationJobId(user.id);
    const job = jobId && /^\d{1,20}$/.test(jobId) ? await queue.getJob(jobId) : null;
    if (jobId !== null && (!job || job.data.userId !== user.id)) {
      return NextResponse.json({ error: "Sync job not found" }, { status: 404 });
    }

    const jobState = job ? await job.getState() : null;
    if (jobState === "unknown") {
      return NextResponse.json({ error: "Sync status expired" }, { status: 404 });
    }
    const syncInProgress = jobState === "active" || jobState === "waiting" || jobState === "delayed";
    // A retry can still carry the previous attempt's failedReason.
    // Never return raw provider or database errors to the browser.
    let failedReason = null;
    if (jobState === "failed") {
      switch (job?.failedReason) {
        case "Gmail authorization required":
          failedReason = "Reconnect Gmail in Settings and try again.";
          break;
        case "Email classification failed":
          failedReason = "Some emails could not be classified. Saved results are safe. Try syncing again later.";
          break;
        case "Sync timed out":
          failedReason = "Gmail sync timed out. Try again with fewer emails.";
          break;
        default:
          failedReason = "Gmail sync could not finish. Please try again later.";
      }
    }

    return NextResponse.json({
      gmailConnected: user.gmailConnected,
      lastSyncedAt: user.lastSyncedAt ? user.lastSyncedAt.toISOString() : null,
      syncInProgress,
      jobState,
      failedReason,
    });
  } catch (err) {
    logger.error("api.sync_status.failed", {
      clerkId,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to read sync status" },
      { status: 503 }
    );
  }
}
