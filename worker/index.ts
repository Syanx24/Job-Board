import { Worker } from "bullmq";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import { redis } from "../lib/redis";
import { SYNC_QUEUE_NAME, type SyncJobData } from "./queue";
import { processSyncJob } from "./syncProcessor";

const WORKER_CONCURRENCY = 2;

const worker = new Worker<SyncJobData>(
  SYNC_QUEUE_NAME,
  async (job) => {
    const summary = await processSyncJob(job.data);
    logger.info("worker.sync_completed", {
      jobId: job.id,
      userId: job.data.userId,
      lookbackDays: job.data.lookbackDays,
      maxEmails: job.data.maxEmails,
      status: summary.status,
      processed: summary.processed,
      skipped: summary.skipped,
      failed: summary.failed,
    });
    return summary;
  },
  {
    connection: redis,
    concurrency: WORKER_CONCURRENCY,
  }
);

worker.on("failed", (job, err) => {
  logger.error("worker.sync_failed", {
    jobId: job?.id ?? "unknown",
    userId: job?.data.userId ?? "unknown",
    reason: err.message,
  });
});

async function shutdown(signal: string): Promise<void> {
  logger.info("worker.shutdown", { signal });
  await worker.close();
  await redis.quit();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

logger.info("worker.started", {
  queue: SYNC_QUEUE_NAME,
  concurrency: WORKER_CONCURRENCY,
  env: env.NODE_ENV,
});
