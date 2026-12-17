import "server-only";
import { getRedis } from "@/lib/redis";
import { createAdminClient } from "@/lib/supabase/admin";
import { unwrap } from "@/lib/errors";

export type ExamOption = { id: string; text: string };
export type ExamQuestion = { id: string; order: number; text: string; marks: number; options: ExamOption[] };
export type ExamData = { driveId: string; domainId: string; questions: ExamQuestion[] };

export const examCacheKey = (driveId: string, domainId: string) =>
  `exam:drive:${driveId}:domain:${domainId}:questions`;

function withTimeout<T>(p: Promise<T>, ms = 1500): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("Redis timeout")), ms)),
  ]);
}

/** Called after every admin change to a (drive, domain) paper. Never fails the request. */
export async function invalidateExamCache(driveId: string, domainId: string) {
  const redis = getRedis();
  if (!redis) return;
  try {
    await withTimeout(redis.del(examCacheKey(driveId, domainId)));
  } catch (e) {
    console.error("Redis invalidate failed (TTL will expire it):", e);
  }
}

/**
 * Student-safe exam data for a specific (drive, domain) paper. Redis first, Supabase fallback.
 * Questions are selected with an explicit column list: correct_option_id is NEVER read here.
 */
export async function getExamData(driveId: string, domainId: string): Promise<ExamData> {
  const redis = getRedis();
  if (redis) {
    try {
      const hit = await withTimeout(redis.get<ExamData>(examCacheKey(driveId, domainId)));
      if (hit && hit.driveId === driveId && hit.domainId === domainId && Array.isArray(hit.questions)) return hit;
    } catch (e) {
      console.error("Redis read failed, using database:", e);
    }
  }

  const db = createAdminClient();
  const questions = unwrap(
    await db
      .from("questions")
      .select("id,question_text,options,marks,display_order")
      .eq("drive_id", driveId)
      .eq("domain_id", domainId)
      .order("display_order")
  ) as any[];

  const data: ExamData = {
    driveId,
    domainId,
    questions: questions.map((q) => ({
      id: q.id,
      order: q.display_order,
      text: q.question_text,
      marks: q.marks,
      options: q.options,
    })),
  };

  if (redis) {
    try {
      const ttl = Number(process.env.EXAM_CACHE_TTL_SECONDS ?? 21600);
      await withTimeout(redis.set(examCacheKey(driveId, domainId), data, { ex: ttl }));
    } catch (e) {
      console.error("Redis write failed:", e);
    }
  }
  return data;
}
