import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { requireAuthenticatedUser } from "@/lib/db/auth";
import { logger } from "@/lib/logger";
import { redis } from "@/lib/redis";
import { getSyncQueue } from "@/worker/queue";

export async function GET() {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const user = await requireAuthenticatedUser();

    let lockActive = false;
    let jobState: string | null = null;
    let failedReason: string | null = null;

    try {
      const [lockVal, lastJobId] = await Promise.all([
        redis.get(`sync:lock:${user.id}`),
        redis.get(`sync:lastJob:${user.id}`),
      ]);

      lockActive = Boolean(lockVal);

      if (lastJobId) {
        const job = await getSyncQueue().getJob(lastJobId);
        if (job) {
          jobState = await job.getState();
          failedReason = job.failedReason ?? null;
        }
      }
    } catch (redisErr) {
      logger.warn("api.sync_status.redis_unavailable", {
        userId: user.id,
        reason: redisErr instanceof Error ? redisErr.message : "unknown_error",
      });
    }

    const syncInProgress =
      lockActive ||
      jobState === "waiting" ||
      jobState === "active" ||
      jobState === "delayed";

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
      { status: 500 }
    );
  }
}
