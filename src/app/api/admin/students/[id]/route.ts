import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleError, unwrap } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { studentPatchSchema } from "@/lib/validation/admin";
import { generatePassword } from "@/lib/credentials";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const id = z.string().uuid().parse((await params).id);
    const body = studentPatchSchema.parse(await req.json());
    const db = createAdminClient();

    const student = unwrap(
      await db.from("students").select("id,auth_user_id").eq("id", id).maybeSingle()
    ) as { id: string; auth_user_id: string } | null;
    if (!student) throw new ApiError(404, "NOT_FOUND", "Student not found");

    if (body.status) {
      unwrap(await db.from("students").update({ status: body.status }).eq("id", id));
      const r = await db.auth.admin.updateUserById(student.auth_user_id, {
        ban_duration: body.status === "disabled" ? "876000h" : "none",
      });
      if (r.error) throw new ApiError(500, "AUTH_ERROR", "Could not update login access");
      return NextResponse.json({ ok: true, status: body.status });
    }

    const password = generatePassword();
    const r = await db.auth.admin.updateUserById(student.auth_user_id, { password });
    if (r.error) throw new ApiError(500, "AUTH_ERROR", "Could not reset password");
    return NextResponse.json({ ok: true, password }); // shown once, never stored
  } catch (e) { return handleError(e); }
}
