import { NextResponse } from "next/server";
import { ApiError, handleError, unwrap } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { questionCreateSchema } from "@/lib/validation/admin";
import { assertPaperUnlocked } from "@/lib/admin-data";
import { invalidateExamCache } from "@/lib/exam-cache";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const b = questionCreateSchema.parse(await req.json());
    const db = createAdminClient();

    const link = unwrap(
      await db.from("drive_domains").select("id").eq("drive_id", b.driveId).eq("domain_id", b.domainId).maybeSingle()
    ) as { id: string } | null;
    if (!link) throw new ApiError(404, "DOMAIN_NOT_IN_DRIVE", "This drive does not include the selected domain");
    await assertPaperUnlocked(b.driveId, b.domainId);

    const last = unwrap(
      await db.from("questions").select("display_order")
        .eq("drive_id", b.driveId).eq("domain_id", b.domainId)
        .order("display_order", { ascending: false }).limit(1)
    ) as { display_order: number }[];
    const base = last[0]?.display_order ?? 0;

    const rows = b.questions.map((q, i) => ({
      drive_id: b.driveId, domain_id: b.domainId, question_text: q.questionText, options: q.options,
      correct_option_id: q.correctOptionId, marks: q.marks, display_order: q.displayOrder ?? base + i + 1,
    }));
    const data = unwrap(await db.from("questions").insert(rows).select("id"));
    await invalidateExamCache(b.driveId, b.domainId);
    return NextResponse.json({ questions: data }, { status: 201 });
  } catch (e) { return handleError(e); }
}
