import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleError, unwrap } from "@/lib/errors";
import { requireStudent } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getExamData } from "@/lib/exam-cache";
import { formatIST } from "@/lib/time";

export const dynamic = "force-dynamic";

const body = z.object({ driveId: z.string().uuid() });

const failures: Record<string, [number, string]> = {
  DRIVE_NOT_FOUND: [404, "Examination not found"],
  NOT_ELIGIBLE: [403, "You are not registered for this examination"],
  LOGIN_WINDOW_CLOSED: [403, "Examination login window has closed"],
  TEST_ALREADY_BEGAN: [403, "Test already began"],
  ALREADY_SUBMITTED: [409, "Examination already submitted"],
  PAPER_NOT_READY: [409, "Your examination paper is not ready. Please contact the coordinator."],
};

export async function POST(req: Request) {
  try {
    const student = await requireStudent(); // identity comes from the session only
    const { driveId } = body.parse(await req.json().catch(() => ({})));
    const db = createAdminClient();

    const { data, error } = await db.rpc("start_attempt", {
      p_drive_id: driveId, p_student_id: student.id,
    });
    if (error) { console.error("start_attempt failed:", error); throw new ApiError(500, "DB_ERROR", "Database error"); }

    const r = data as any;
    if (!r.ok) {
      if (r.code === "NOT_STARTED") {
        const at = formatIST(r.scheduled_start, "dd MMM yyyy, hh:mm a");
        throw new ApiError(403, "NOT_STARTED", `The examination has not started yet (starts ${at} IST)`);
      }
      const [status, message] = failures[r.code] ?? [500, "Unable to start examination"];
      throw new ApiError(status, r.code, message);
    }

    const domainId: string = r.domain_id ?? student.domain_id;
    const [exam, drive, domain] = await Promise.all([
      getExamData(driveId, domainId),
      db.from("drives").select("id,name").eq("id", driveId).single(),
      db.from("domains").select("id,name").eq("id", domainId).maybeSingle().then((res) => unwrap(res) as { id: string; name: string } | null),
    ]);
    const domainName = domain?.name ?? domainId;

    return NextResponse.json({
      attempt: { id: r.attempt_id, startedAt: r.started_at, deadline: r.deadline },
      serverNow: r.server_now,
      drive: drive.data ? { id: drive.data.id, name: drive.data.name, domainId, domainName } : null,
      student: { id: student.id, fullName: student.full_name },
      exam,
    });
  } catch (e) { return handleError(e); }
}
