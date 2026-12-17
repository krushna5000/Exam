import { NextResponse } from "next/server";
import { ApiError, handleError, unwrap } from "@/lib/errors";
import { requireStudent } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { submitSchema } from "@/lib/validation/exam";

export const dynamic = "force-dynamic";

const parseJson = (t: string) => { try { return JSON.parse(t); } catch { throw new ApiError(400, "BAD_JSON", "Invalid request body"); } };

const failures: Record<string, [number, string]> = {
  ATTEMPT_NOT_FOUND: [404, "Attempt not found"],
  ALREADY_SUBMITTED: [409, "Examination already submitted"],
  DEADLINE_PASSED: [409, "The submission deadline has passed"],
  INVALID_PAYLOAD: [422, "Submission contains invalid answers"],
};

export async function POST(req: Request) {
  try {
    const student = await requireStudent();
    const text = await req.text();
    if (text.length > 1_000_000) throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Submission is too large");
    const b = submitSchema.parse(parseJson(text));

    const db = createAdminClient();
    const attempt = unwrap(
      await db.from("attempts").select("student_id,drive_id").eq("id", b.attemptId).maybeSingle()
    ) as { student_id: string; drive_id: string } | null;
    if (!attempt || attempt.student_id !== student.id || attempt.drive_id !== b.driveId || b.studentId !== student.id) {
      throw new ApiError(403, "FORBIDDEN", "Not allowed");
    }

    const { data, error } = await db.rpc("submit_attempt", {
      p_attempt_id: b.attemptId,
      p_student_id: student.id,
      p_submission_id: b.submissionId,
      p_answers: b.answers.map((a) => ({ question_id: a.questionId, option_id: a.optionId })),
      p_logs: b.logs.map((l) => ({
        event_type: l.eventType, description: l.description,
        question_id: l.questionId, timestamp: l.timestamp,
      })),
      p_trigger: b.trigger,
      p_grace_seconds: Number(process.env.SUBMISSION_GRACE_SECONDS ?? 60),
    });
    if (error) { console.error("submit_attempt failed:", error); throw new ApiError(500, "DB_ERROR", "Database error"); }

    const r = data as any;
    if (!r.ok) {
      const [status, message] = failures[r.code] ?? [500, "Unable to submit"];
      throw new ApiError(status, r.code, message);
    }
    return NextResponse.json({
      ok: true, attemptId: r.attempt_id, submittedAt: r.submitted_at, status: r.status, replayed: r.replayed ?? false,
    });
  } catch (e) { return handleError(e); }
}
