import { Queue } from "bullmq";
import { redis } from "../lib/redis";

export const SYNC_QUEUE_NAME = "gmail-sync";

export interface SyncJobData {
  userId: string;
  lookbackDays?: number;
  maxEmails?: number;
}

const globalForQueue = globalThis as unknown as {
  syncQueue: Queue<SyncJobData> | undefined;
};

export function getSyncQueue(): Queue<SyncJobData> {
  if (!globalForQueue.syncQueue) {
    globalForQueue.syncQueue = new Queue<SyncJobData>(SYNC_QUEUE_NAME, {
      connection: redis,
      defaultJobOptions: {
        attempts: 3,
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
  const job = await queue.add("sync-user", {
    userId,
    lookbackDays: options.lookbackDays,
    maxEmails: options.maxEmails,
  });
  return job.id ?? "";
}
