import "server-only";
import { ApiError, unwrap } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { effectiveStatus, type DriveStatus } from "@/lib/drive-status";

export type DomainSummary = { id: string; name: string };

export type DriveRow = {
  id: string; name: string; scheduled_start: string; duration_minutes: number;
  login_window_minutes: number; status: DriveStatus; college_id: string;
  college: string; domains: DomainSummary[]; registered: number;
};

export type DomainBreakdown = {
  id: string; name: string; registered: number; started: number;
  submitted: number; completed: number; pending: number;
  questionCount: number; maxMarks: number;
};

export type When = "upcoming" | "ongoing" | "previous";
const whenToStatus: Record<When, DriveStatus> = { upcoming: "scheduled", ongoing: "active", previous: "completed" };

const db = () => createAdminClient();

function mapDomains(raw: any[] | null | undefined): DomainSummary[] {
  return (raw ?? [])
    .map((dd) => ({ id: dd.domain_id as string, name: (dd.domains?.name ?? dd.domain_id) as string }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Lists drives with time-derived status; lazily syncs the stored status column. */
export async function listDrives(when?: When): Promise<DriveRow[]> {
  const client = db();
  const raw = unwrap(
    await client
      .from("drives")
      .select("id,name,college_id,scheduled_start,duration_minutes,login_window_minutes,status,colleges(name),drive_domains(domain_id,domains(name)),drive_students(count)")
      .order("scheduled_start", { ascending: false })
  ) as any[];

  const rows: DriveRow[] = raw.map((d) => ({
    id: d.id, name: d.name, college_id: d.college_id,
    scheduled_start: d.scheduled_start, duration_minutes: d.duration_minutes,
    login_window_minutes: d.login_window_minutes, status: effectiveStatus(d),
    college: d.colleges?.name ?? "", domains: mapDomains(d.drive_domains),
    registered: d.drive_students?.[0]?.count ?? 0,
  }));

  const stale = raw.filter((d, i) => d.status !== rows[i].status);
  await Promise.all(stale.map((d) => {
    const next = rows[raw.indexOf(d)].status;
    return client.from("drives").update({ status: next }).eq("id", d.id);
  }));

  return when ? rows.filter((r) => r.status === whenToStatus[when]) : rows;
}

export async function getDrive(id: string): Promise<DriveRow> {
  const d = unwrap(
    await db().from("drives")
      .select("id,name,college_id,scheduled_start,duration_minutes,login_window_minutes,status,colleges(name),drive_domains(domain_id,domains(name))")
      .eq("id", id).maybeSingle()
  ) as any;
  if (!d) throw new ApiError(404, "DRIVE_NOT_FOUND", "Drive not found");
  return {
    id: d.id, name: d.name, college_id: d.college_id,
    scheduled_start: d.scheduled_start, duration_minutes: d.duration_minutes,
    login_window_minutes: d.login_window_minutes, status: effectiveStatus(d),
    college: d.colleges?.name ?? "", domains: mapDomains(d.drive_domains), registered: 0,
  };
}

export async function listDomains() {
  return unwrap(
    await db().from("domains").select("id,name,created_at").order("name")
  ) as { id: string; name: string; created_at: string }[];
}

export async function getDriveStats(driveId: string) {
  const [driveDomains, dsRows, attemptRows, questionRows] = await Promise.all([
    unwrap(await db().from("drive_domains").select("domain_id,domains(name)").eq("drive_id", driveId)) as any[],
    fetchAll<any>((f, t) =>
      db().from("drive_students").select("students!inner(domain_id)").eq("drive_id", driveId).order("id").range(f, t)
    ),
    fetchAll<any>((f, t) =>
      db().from("attempts").select("domain_id,status").eq("drive_id", driveId).order("id").range(f, t)
    ),
    fetchAll<any>((f, t) =>
      db().from("questions").select("domain_id,marks").eq("drive_id", driveId).order("id").range(f, t)
    ),
  ]);

  const map = new Map<string, DomainBreakdown>();
  for (const dd of mapDomains(driveDomains)) {
    map.set(dd.id, {
      id: dd.id, name: dd.name, registered: 0, started: 0,
      submitted: 0, completed: 0, pending: 0, questionCount: 0, maxMarks: 0,
    });
  }

  for (const r of dsRows) {
    const b = map.get(r.students?.domain_id);
    if (b) b.registered++;
  }
  for (const a of attemptRows) {
    const b = map.get(a.domain_id);
    if (!b) continue;
    b.started++;
    if (a.status === "submitted") b.submitted++;
    if (a.status === "submitted" || a.status === "timed_out") b.completed++;
  }
  for (const q of questionRows) {
    const b = map.get(q.domain_id);
    if (!b) continue;
    b.questionCount++;
    b.maxMarks += q.marks ?? 0;
  }

  const byDomain = Array.from(map.values()).map((b) => ({
    ...b,
    pending: Math.max(b.registered - b.completed, 0),
  }));

  const registered = dsRows.length;
  const started = attemptRows.length;
  const submitted = attemptRows.filter((a) => a.status === "submitted").length;
  const completed = attemptRows.filter((a) => a.status === "submitted" || a.status === "timed_out").length;
  return {
    registered, started, submitted, completed,
    pending: Math.max(registered - completed, 0),
    byDomain,
  };
}

/** Per-paper lock rule: once any attempt exists for (drive, domain), that paper cannot change. */
export async function assertPaperUnlocked(driveId: string, domainId: string) {
  const { count, error } = await db()
    .from("attempts")
    .select("id", { count: "exact", head: true })
    .eq("drive_id", driveId)
    .eq("domain_id", domainId);
  if (error) { console.error(error); throw new ApiError(500, "DB_ERROR", "Database error"); }
  if ((count ?? 0) > 0) {
    throw new ApiError(409, "DRIVE_LOCKED", `Students have already started the ${domainId} paper; it is locked`);
  }
}

export async function isPaperLocked(driveId: string, domainId: string) {
  const { count, error } = await db()
    .from("attempts")
    .select("id", { count: "exact", head: true })
    .eq("drive_id", driveId)
    .eq("domain_id", domainId);
  if (error) { console.error(error); throw new ApiError(500, "DB_ERROR", "Database error"); }
  return (count ?? 0) > 0;
}

export async function getLockedDomains(driveId: string): Promise<string[]> {
  const rows = await fetchAll<{ domain_id: string }>((f, t) =>
    db().from("attempts").select("domain_id").eq("drive_id", driveId).order("id").range(f, t)
  );
  return Array.from(new Set(rows.map((r) => r.domain_id)));
}

/** Pages through results to get past the 1000-row default limit. */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) { console.error(error); throw new ApiError(500, "DB_ERROR", "Database error"); }
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function listDriveStudents(driveId: string, domainId?: string) {
  const rows = await fetchAll<any>((f, t) => {
    let q = db().from("drive_students")
      .select("created_at,students!inner(id,full_name,email,roll_number,domain_id,status,domains(name))")
      .eq("drive_id", driveId);
    if (domainId) q = q.eq("students.domain_id", domainId);
    return q.order("created_at").range(f, t);
  });
  return rows.map((r) => ({
    id: r.students.id as string,
    full_name: r.students.full_name as string,
    email: r.students.email as string,
    roll_number: r.students.roll_number as string,
    domain_id: r.students.domain_id as string,
    domain: (r.students.domains?.name ?? r.students.domain_id) as string,
    status: r.students.status as "active" | "disabled",
  }));
}

export async function listDriveQuestions(driveId: string, domainId: string) {
  return unwrap(
    await db().from("questions").select("*")
      .eq("drive_id", driveId).eq("domain_id", domainId).order("display_order")
  ) as any[];
}
