import "server-only";
import { Redis } from "@upstash/redis";

let client: Redis | null | undefined;

/** Returns null when Redis is not configured, so the app still works (fail-open). */
export function getRedis(): Redis | null {
  if (client !== undefined) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  client = url && token ? new Redis({ url, token }) : null;
  return client;
}
