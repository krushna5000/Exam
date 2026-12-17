import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { unwrap } from "@/lib/errors";
import { fetchAll } from "@/lib/admin-data";

export type LeaderRow = {
  rank: number; attemptId: string; studentName: string;
  domainId: string; domainName: string;
  total: number; maxMarks: number; submittedAt: string; status: string;
};

/** Order: total desc, earlier submission, name. Ties on total share a rank (1, 1, 3). */
export function rankRows(rows: Omit<LeaderRow, "rank">[]): LeaderRow[] {
  const sorted = [...rows].sort(
    (a, b) =>
      b.total - a.total ||
      new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime() ||
      a.studentName.localeCompare(b.studentName)
  );
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || sorted[i - 1].total !== r.total) rank = i + 1;
    return { ...r, rank };
  });
}

/** Ranks every row strictly within its own domain; never produces a cross-domain rank. */
export function rankAllDomains(rows: Omit<LeaderRow, "rank">[]): LeaderRow[] {
  const byDomain = new Map<string, Omit<LeaderRow, "rank">[]>();
  for (const r of rows) {
    const list = byDomain.get(r.domainId) ?? [];
    list.push(r);
    byDomain.set(r.domainId, list);
  }
  return Array.from(byDomain.values())
    .sort((a, b) => a[0].domainName.localeCompare(b[0].domainName))
    .flatMap((group) => rankRows(group));
}

export async function getLeaderboard(driveId: string, domainId?: string) {
  const db = createAdminClient();
  const [driveDomains, questionRows, attempts] = await Promise.all([
    unwrap(
      await db.from("drive_domains").select("domain_id,domains(name)").eq("drive_id", driveId)
    ) as any[],
    fetchAll<{ domain_id: string; marks: number }>((f, t) =>
      db.from("questions").select("domain_id,marks").eq("drive_id", driveId).order("id").range(f, t)
    ),
    fetchAll<any>((f, t) => {
      let q = db.from("attempts")
        .select("id,domain_id,total_score,submitted_at,status,students(full_name)")
        .eq("drive_id", driveId)
        .in("status", ["submitted", "timed_out"]);
      if (domainId) q = q.eq("domain_id", domainId);
      return q.order("id").range(f, t);
    }),
  ]);

  const domains = driveDomains
    .map((dd) => ({ id: dd.domain_id as string, name: (dd.domains?.name ?? dd.domain_id) as string }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const domainNames = new Map(domains.map((d) => [d.id, d.name]));

  const maxMarksByDomain = new Map<string, number>();
  for (const q of questionRows) {
    maxMarksByDomain.set(q.domain_id, (maxMarksByDomain.get(q.domain_id) ?? 0) + (q.marks ?? 0));
  }

  const baseRows: Omit<LeaderRow, "rank">[] = attempts.map((a) => ({
    attemptId: a.id,
    studentName: a.students?.full_name ?? "",
    domainId: a.domain_id,
    domainName: domainNames.get(a.domain_id) ?? a.domain_id,
    total: a.total_score ?? 0,
    maxMarks: maxMarksByDomain.get(a.domain_id) ?? 0,
    submittedAt: a.submitted_at,
    status: a.status,
  }));

  const rows = domainId ? rankRows(baseRows) : rankAllDomains(baseRows);
  return {
    domainId: domainId ?? null,
    maxMarks: domainId ? (maxMarksByDomain.get(domainId) ?? 0) : null,
    domains: domains.map((d) => ({ ...d, maxMarks: maxMarksByDomain.get(d.id) ?? 0 })),
    rows,
    updatedAt: new Date().toISOString(),
  };
}
