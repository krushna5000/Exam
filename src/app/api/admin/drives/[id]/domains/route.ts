import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleError, unwrap } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { driveDomainInputSchema } from "@/lib/validation/admin";
import { getDrive } from "@/lib/admin-data";
import { resolveOrCreateDomain } from "@/lib/domain";
import { invalidateExamCache } from "@/lib/exam-cache";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const driveId = z.string().uuid().parse((await params).id);
    await getDrive(driveId);

    const b = driveDomainInputSchema.parse(await req.json());
    const db = createAdminClient();
    const domain = await resolveOrCreateDomain(db, b);

    unwrap(
      await db.from("drive_domains")
        .upsert({ drive_id: driveId, domain_id: domain.id }, { onConflict: "drive_id,domain_id", ignoreDuplicates: true })
    );
    return NextResponse.json({ ok: true, domain }, { status: 201 });
  } catch (e) { return handleError(e); }
}

export async function DELETE(req: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const driveId = z.string().uuid().parse((await params).id);
    const urlDomain = new URL(req.url).searchParams.get("domainId");
    const body = urlDomain ? null : await req.json().catch(() => null);
    const domainId = z.string().trim().min(1).max(80).regex(/^[A-Z0-9_]+$/).parse(urlDomain ?? body?.domainId);

    const db = createAdminClient();
    const del = await db.from("drive_domains").delete().eq("drive_id", driveId).eq("domain_id", domainId).select("id").maybeSingle();
    if (del.error) {
      if (del.error.code === "23514") {
        throw new ApiError(409, "DOMAIN_IN_USE", del.error.message.replace(/^[^:]+:\s*/, ""));
      }
      unwrap(del);
    }
    if (!del.data) throw new ApiError(404, "NOT_FOUND", "Domain is not attached to this drive");

    await invalidateExamCache(driveId, domainId);
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}
