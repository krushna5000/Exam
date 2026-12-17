import "server-only";
import { fetchAll } from "@/lib/admin-data";
import { unwrap } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";

export type TestDomainSummary = {
  id: string;
  name: string;
  questionCount: number;
  driveId: string | null;
  driveName: string | null;
};

/**
 * Lists all domains paired with the latest drive (by scheduled_start, created_at)
 * that currently has at least one question for that domain. Never reads correct_option_id.
 */
export async function listTestDomains(): Promise<TestDomainSummary[]> {
  const db = createAdminClient();
  const [domains, drives, questionRows] = await Promise.all([
    unwrap(await db.from("domains").select("id,name").order("name")) as { id: string; name: string }[],
    unwrap(
      await db
        .from("drives")
        .select("id,name,scheduled_start,created_at")
        .order("scheduled_start", { ascending: false })
        .order("created_at", { ascending: false })
    ) as { id: string; name: string }[],
    fetchAll<{ drive_id: string; domain_id: string }>((f, t) =>
      db.from("questions").select("drive_id,domain_id").order("id").range(f, t)
    ),
  ]);

  const counts = new Map<string, number>();
  for (const q of questionRows) {
    const k = `${q.drive_id}::${q.domain_id}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  return domains.map((dom) => {
    for (const d of drives) {
      const count = counts.get(`${d.id}::${dom.id}`) ?? 0;
      if (count > 0) {
        return { id: dom.id, name: dom.name, questionCount: count, driveId: d.id, driveName: d.name };
      }
    }
    return { id: dom.id, name: dom.name, questionCount: 0, driveId: null, driveName: null };
  });
}
