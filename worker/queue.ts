import { Queue } from "bullmq";
import { redis } from "../lib/redis";

import { SYNC_QUEUE_NAME, type SyncJobData } from "./syncJob";

const globalForQueue = globalThis as unknown as {
  syncQueue: Queue<SyncJobData> | undefined;
};

export function getSyncQueue(): Queue<SyncJobData> {
  if (!globalForQueue.syncQueue) {
    globalForQueue.syncQueue = new Queue<SyncJobData>(SYNC_QUEUE_NAME, {
      connection: redis,
      skipWaitingForReady: true,
      defaultJobOptions: {
        attempts: 2,
        backoff: {
          type: "exponential",
          delay: 5000,
        },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }

  return globalForQueue.syncQueue;
}

export async function enqueueSyncJob(
  userId: string,
  options: { lookbackDays?: number; maxEmails?: number } = {}
): Promise<string> {
  const queue = getSyncQueue();
  // BullMQ atomically returns the existing job ID through waiting, processing
  // and backoff. It releases the key when the job completes or finally fails.
  const job = await queue.add("sync-user", { userId, ...options }, {
    deduplication: { id: userId },
  });
  if (!job.id) throw new Error("Sync queue did not return a job ID");
  return job.id;
}
