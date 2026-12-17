import { NextResponse } from "next/server";
import { handleError, ApiError, unwrap } from "@/lib/errors";
import { requireStudent } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { effectiveStatus } from "@/lib/drive-status";

export const dynamic = "force-dynamic";

/** Metadata of the active or upcoming drive the student is registered for, paired with their own domain. No questions. */
export async function GET() {
  try {
    const student = await requireStudent();
    const db = createAdminClient();
    const [domain, rows] = await Promise.all([
      db.from("domains").select("id,name").eq("id", student.domain_id).maybeSingle()
        .then((r) => unwrap(r) as { id: string; name: string } | null),
      db.from("drive_students")
        .select("drives!inner(id,name,scheduled_start,duration_minutes,login_window_minutes,drive_domains!inner(domain_id))")
        .eq("student_id", student.id)
        .eq("drives.drive_domains.domain_id", student.domain_id)
        .then((r) => unwrap(r) as any[]),
    ]);

    const domainName = domain?.name ?? student.domain_id;
    const now = new Date();
    const drives = rows
      .map((r) => ({ ...r.drives, status: effectiveStatus(r.drives, now) }))
      .filter((d) => d.status === "active" || d.status === "scheduled");

    if (!drives.length) {
      throw new ApiError(404, "NO_EXAM_ASSIGNED", `No active or upcoming drive is scheduled for ${domainName}`);
    }

    const t = (d: any) => new Date(d.scheduled_start).getTime();
    const drive =
      drives.find((d) => d.status === "active") ??
      drives.sort((a, b) => t(a) - t(b))[0];

    const attempt = unwrap(
      await db.from("attempts").select("id,status").eq("drive_id", drive.id).eq("student_id", student.id).maybeSingle()
    ) as { id: string; status: string } | null;

    return NextResponse.json({
      studentId: student.id,
      studentName: student.full_name,
      domain: { id: student.domain_id, name: domainName },
      drive: {
        id: drive.id, name: drive.name, domainId: student.domain_id, domainName,
        scheduledStart: drive.scheduled_start, durationMinutes: drive.duration_minutes,
        loginWindowMinutes: drive.login_window_minutes, status: drive.status,
      },
      attempt,
      serverNow: now.toISOString(),
    });
  } catch (e) { return handleError(e); }
}
