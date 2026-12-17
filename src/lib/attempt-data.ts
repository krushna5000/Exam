import "server-only";
import { ApiError, unwrap } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll, listDriveQuestions } from "@/lib/admin-data";

const db = () => createAdminClient();

export async function getAttemptDetail(id: string) {
  const a = unwrap(
    await db().from("attempts")
      .select("id,drive_id,domain_id,status,started_at,submitted_at,total_score,students(full_name,email,roll_number),drives(name),domains(name)")
      .eq("id", id).maybeSingle()
  ) as any;
  if (!a) throw new ApiError(404, "ATTEMPT_NOT_FOUND", "Attempt not found");
  return {
    id: a.id,
    driveId: a.drive_id as string,
    driveName: a.drives?.name as string,
    domainId: a.domain_id as string,
    domainName: (a.domains?.name ?? a.domain_id) as string,
    status: a.status as string,
    startedAt: a.started_at as string,
    submittedAt: a.submitted_at as string | null,
    totalScore: a.total_score as number | null,
    student: { name: a.students?.full_name as string, email: a.students?.email as string, roll: a.students?.roll_number as string },
  };
}

/** Every question of the (drive, domain) paper, left-joined to the student's answer. Admin-only: exposes correct answers. */
export async function getAttemptAnswers(id: string) {
  const { driveId, domainId } = await getAttemptDetail(id);
  const [questions, answers] = await Promise.all([
    listDriveQuestions(driveId, domainId),
    db().from("attempt_answers").select("question_id,selected_option_id,marks_awarded").eq("attempt_id", id).then((r) => unwrap(r) as any[]),
  ]);
  const byQ = new Map(answers.map((a) => [a.question_id, a]));

  return questions.map((q: any, i: number) => {
    const a = byQ.get(q.id);
    const text = (oid?: string) => q.options.find((o: any) => o.id === oid)?.text as string | undefined;
    return {
      number: i + 1, questionId: q.id as string, questionText: q.question_text as string, options: q.options,
      selectedOptionId: a?.selected_option_id ?? null, selectedText: text(a?.selected_option_id) ?? null,
      correctOptionId: q.correct_option_id as string, correctText: text(q.correct_option_id) ?? "",
      result: !a ? "not_attempted" : a.selected_option_id === q.correct_option_id ? "correct" : "incorrect",
      marksAwarded: a?.marks_awarded ?? 0, marks: q.marks as number,
    };
  });
}

export async function getAttemptLogs(id: string) {
  const { driveId, domainId } = await getAttemptDetail(id);
  const [questions, logs] = await Promise.all([
    listDriveQuestions(driveId, domainId),
    fetchAll<any>((f, t) =>
      db().from("attempt_logs").select("id,event_type,description,question_id,event_timestamp,source")
        .eq("attempt_id", id).order("event_timestamp").order("id").range(f, t)
    ),
  ]);
  const qNo = new Map<string, number>(questions.map((q: any, i: number) => [q.id, i + 1] as [string, number]));
  return logs.map((l) => ({
    id: l.id as number, time: l.event_timestamp as string, eventType: l.event_type as string, description: l.description as string,
    questionNo: l.question_id ? qNo.get(l.question_id) ?? null : null,
    source: l.source as string,
  }));
}
