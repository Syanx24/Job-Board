import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/db/auth";
import {
  DEFAULT_LOOKBACK_DAYS,
  DEFAULT_MAX_EMAILS_PER_SYNC,
  MAX_ALLOWED_EMAILS_PER_SYNC,
  MAX_LOOKBACK_DAYS,
  MIN_LOOKBACK_DAYS,
} from "@/lib/gmail/fetchEmails";
import { logger } from "@/lib/logger";
import { checkSyncRateLimit } from "@/lib/rateLimit";
import { redis } from "@/lib/redis";
import { enqueueSyncJob } from "@/worker/queue";

const syncRequestSchema = z.object({
  lookbackDays: z
    .number()
    .int()
    .min(MIN_LOOKBACK_DAYS)
    .max(MAX_LOOKBACK_DAYS)
    .default(DEFAULT_LOOKBACK_DAYS),
  maxEmails: z
    .number()
    .int()
    .min(1)
    .max(MAX_ALLOWED_EMAILS_PER_SYNC)
    .default(DEFAULT_MAX_EMAILS_PER_SYNC),
});

export async function POST(request: Request) {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBodyText = "";
  try {
    rawBodyText = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Unable to read request body" },
      { status: 400 }
    );
  }

  let rawJson: unknown = {};
  if (rawBodyText.trim().length > 0) {
    try {
      rawJson = JSON.parse(rawBodyText);
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
  }

  const parsedOptions = syncRequestSchema.safeParse(rawJson);
  if (!parsedOptions.success) {
    return NextResponse.json(
      {
        error: `Invalid sync options: lookbackDays must be 1–${MAX_LOOKBACK_DAYS} and maxEmails must be 1–${MAX_ALLOWED_EMAILS_PER_SYNC}.`,
      },
      { status: 400 }
    );
  }

  let userId: string;
  try {
    const user = await requireAuthenticatedUser();
    userId = user.id;
  } catch (err) {
    logger.error("api.sync.auth_lookup_failed", {
      clerkId,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to resolve user record" },
      { status: 500 }
    );
  }

  try {
    const { lookbackDays, maxEmails } = parsedOptions.data;
    const activeLock = await redis.get(`sync:lock:${userId}`);
    if (activeLock) {
      const existingJobId = await redis.get(`sync:lastJob:${userId}`);
      return NextResponse.json(
        {
          queued: true,
          alreadyRunning: true,
          jobId: existingJobId ?? "",
          lookbackDays,
          maxEmails,
        },
        { status: 202 }
      );
    }

    const rateLimit = await checkSyncRateLimit(userId);
    if (!rateLimit.allowed) {
      logger.warn("api.sync.rate_limited", {
        userId,
        resetInSeconds: rateLimit.resetInSeconds,
      });
      return NextResponse.json(
        {
          error: `Sync rate limit reached. Try again in ${rateLimit.resetInSeconds}s.`,
          retryAfter: rateLimit.resetInSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.resetInSeconds) },
        }
      );
    }

    const jobId = await enqueueSyncJob(userId, { lookbackDays, maxEmails });
    if (jobId) {
      await redis.set(`sync:lastJob:${userId}`, jobId, "EX", 3600);
    }

    logger.info("api.sync.enqueued", {
      userId,
      jobId,
      lookbackDays,
      maxEmails,
    });

    return NextResponse.json(
      { queued: true, jobId, lookbackDays, maxEmails },
      { status: 202 }
    );
  } catch (err) {
    logger.error("api.sync.enqueue_failed", {
      userId,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Sync queue is temporarily unavailable" },
      { status: 503 }
    );
  }
}
