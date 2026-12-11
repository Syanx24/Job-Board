import { redis } from "./redis";

export const SYNC_RATE_LIMIT_MAX = 15;
export const SYNC_RATE_LIMIT_WINDOW_SECONDS = 300;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetInSeconds: number;
}

/**
 * Fixed-window Redis rate limiter scoped per user ID for POST /api/sync.
 */
export async function checkSyncRateLimit(
  userId: string,
  maxRequests = SYNC_RATE_LIMIT_MAX,
  windowSeconds = SYNC_RATE_LIMIT_WINDOW_SECONDS
): Promise<RateLimitResult> {
  const key = `ratelimit:sync:${userId}`;
  const count = await redis.incr(key);

  if (count === 1) {
    await redis.expire(key, windowSeconds);
  }

  const ttl = await redis.ttl(key);
  const resetInSeconds = ttl > 0 ? ttl : windowSeconds;
  const remaining = Math.max(0, maxRequests - count);

  return {
    allowed: count <= maxRequests,
    remaining,
    resetInSeconds,
  };
}
