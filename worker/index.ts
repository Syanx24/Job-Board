import http from "node:http";
import { Worker } from "bullmq";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import Redis from "ioredis";
import { SYNC_QUEUE_NAME, type SyncJobData } from "./syncJob";
import { processSyncJob } from "./syncProcessor";

const WORKER_CONCURRENCY = 2;
const HEALTH_PORT = Number(process.env.PORT) || 3001;

const healthServer = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

healthServer.listen(HEALTH_PORT, () => {
  logger.info("worker.health_server_listening", { port: HEALTH_PORT });
});

// BullMQ's blocking worker connection needs unlimited reconnects.
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
const worker = new Worker<SyncJobData>(
  SYNC_QUEUE_NAME,
  async (job) => {
    const summary = await processSyncJob(job.data, undefined, job.timestamp);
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

worker.on("error", (err) => {
  logger.error("worker.connection_failed", { reason: err.message });
});

worker.on("failed", (job, err) => {
  logger.error("worker.sync_failed", {
    jobId: job?.id ?? "unknown",
    userId: job?.data.userId ?? "unknown",
    reason: err.message,
  });
});

async function shutdown(signal: string): Promise<void> {
  logger.info("worker.shutdown", { signal });
  await new Promise<void>((resolve) => {
    healthServer.close(() => resolve());
  });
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
