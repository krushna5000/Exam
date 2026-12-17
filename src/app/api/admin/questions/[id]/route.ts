import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleError, unwrap } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { questionPatchSchema, questionSchema } from "@/lib/validation/admin";
import { assertPaperUnlocked } from "@/lib/admin-data";
import { invalidateExamCache } from "@/lib/exam-cache";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

async function loadQuestion(id: string) {
  const q = unwrap(
    await createAdminClient().from("questions").select("*").eq("id", id).maybeSingle()
  ) as any;
  if (!q) throw new ApiError(404, "NOT_FOUND", "Question not found");
  const driveId: string = q.drive_id;
  const domainId: string = q.domain_id;
  await assertPaperUnlocked(driveId, domainId);
  return { q, driveId, domainId };
}

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = z.string().uuid().parse((await params).id);
    const patch = questionPatchSchema.parse(await req.json());
    const { q, driveId, domainId } = await loadQuestion(id);

    if (patch.domainId && patch.domainId !== domainId) {
      throw new ApiError(400, "VALIDATION_ERROR", "Question does not belong to the specified domain");
    }

    // Merge with the stored question and re-validate the whole thing (options vs correct answer).
    const merged = questionSchema.parse({
      questionText: patch.questionText ?? q.question_text,
      options: patch.options ?? q.options,
      correctOptionId: patch.correctOptionId ?? q.correct_option_id,
      marks: patch.marks ?? q.marks,
      displayOrder: patch.displayOrder ?? q.display_order,
    });

    unwrap(await createAdminClient().from("questions").update({
      question_text: merged.questionText, options: merged.options,
      correct_option_id: merged.correctOptionId, marks: merged.marks, display_order: merged.displayOrder,
    }).eq("id", id));
    await invalidateExamCache(driveId, domainId);
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}

export async function DELETE(_: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const id = z.string().uuid().parse((await params).id);
    const { driveId, domainId } = await loadQuestion(id);
    unwrap(await createAdminClient().from("questions").delete().eq("id", id));
    await invalidateExamCache(driveId, domainId);
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}
