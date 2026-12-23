import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { Worker } from "bullmq";
import { redis } from "../lib/redis";
import { enqueueSyncJob, getSyncQueue } from "../worker/queue";
import { GET } from "../app/api/sync/status/route";

vi.mock("../worker/syncJob", () => ({ SYNC_QUEUE_NAME: "test-sync-" + crypto.randomUUID() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: "clerk" }) }));
vi.mock("../lib/db/auth", () => ({
  requireAuthenticatedUser: async () => ({ id: "test-owner", gmailConnected: true }),
}));

// Opt in with RUN_REDIS_TEST=true and a local Redis URL. The worker only
// processes synthetic jobs on its own random queue, without Gmail or Gemini.
describe.runIf(process.env.RUN_REDIS_TEST === "true")("BullMQ sync lifecycle", () => {
  it("coalesces simultaneous jobs, scopes status, and releases the key on completion", async () => {
    expect(["localhost", "127.0.0.1"]).toContain(new URL(process.env.REDIS_URL!).hostname);
    const queue = getSyncQueue();
    const connection = redis.duplicate({ maxRetriesPerRequest: null, commandTimeout: undefined });
    const owner = "test-owner";
    const status = (id: string) => GET(new Request("http://localhost/api/sync/status?jobId=" + id));
    const started = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    const worker = new Worker(queue.name, async () => {
      started.resolve();
      await finish.promise;
    }, { connection, autorun: false });
    try {
      const ids = await Promise.all(Array.from({ length: 8 }, () => enqueueSyncJob(owner)));
      expect(new Set(ids).size).toBe(1);
      const id = ids[0];
      expect(await queue.getWaitingCount()).toBe(1);
      expect(await (await status(id)).json()).toMatchObject({ jobState: "waiting" });
      const other = await enqueueSyncJob(randomUUID());
      expect((await status(other)).status).toBe(404);

      void worker.run();
      await started.promise;
      expect(await enqueueSyncJob(owner)).toBe(id);
      expect(await (await status(id)).json()).toMatchObject({ jobState: "active" });
      finish.resolve();
      await vi.waitFor(async () => {
        expect(await queue.getDeduplicationJobId(owner)).toBeNull();
      });
      expect(await enqueueSyncJob(owner)).not.toBe(id);
      expect(await (await status(id)).json()).toMatchObject({
        jobState: "completed", syncInProgress: false,
      });
    } finally {
      finish.resolve();
      await worker.close();
      await connection.quit();
      if (queue.name.startsWith("test-sync-")) await queue.obliterate();
      await queue.close();
      await redis.quit();
    }
  }, 20_000);
});
