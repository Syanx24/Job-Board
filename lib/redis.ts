import Redis from "ioredis";
import { env } from "./env";
import { logger } from "./logger";

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

function createRedisClient(): Redis {
  const client = new Redis(env.REDIS_URL, {
    // Web requests should fail promptly when Redis is offline.
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    commandTimeout: 4000,
    enableReadyCheck: false,
    // Route imports also run during the build. Connect on the first command.
    lazyConnect: true,
  });

  client.on("error", (err) => {
    if (env.NODE_ENV !== "test") {
      logger.error("redis.connection_error", { message: err.message });
    }
  });

  return client;
}

export const redis = globalForRedis.redis ?? createRedisClient();

if (env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}

export async function pingRedis(): Promise<boolean> {
  try {
    const res = await redis.ping();
    return res === "PONG";
  } catch {
    return false;
  }
}
