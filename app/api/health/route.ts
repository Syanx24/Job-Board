import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { pingRedis } from "@/lib/redis";

export async function GET() {
  let dbOk = false;
  try {
    await db.execute(sql`SELECT 1`);
    dbOk = true;
  } catch (err) {
    logger.error("health.db_failed", {
      reason: err instanceof Error ? err.message : "unknown_error",
    });
  }

  const redisOk = await pingRedis();
  if (!redisOk) {
    logger.error("health.redis_failed");
  }

  const healthy = dbOk && redisOk;
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      db: dbOk ? "ok" : "error",
      redis: redisOk ? "ok" : "error",
    },
    { status: healthy ? 200 : 503 }
  );
}
