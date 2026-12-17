import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleError, unwrap } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDrive, getDriveStats, getLockedDomains } from "@/lib/admin-data";
import { drivePatchSchema } from "@/lib/validation/admin";
import { istInputToUtcISO } from "@/lib/time";
import { resolveDomainList } from "@/lib/domain";
import { invalidateExamCache } from "@/lib/exam-cache";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const id = z.string().uuid().parse((await params).id);
    const [drive, stats, lockedDomains] = await Promise.all([getDrive(id), getDriveStats(id), getLockedDomains(id)]);
    return NextResponse.json({ drive, stats, lockedDomains });
  } catch (e) { return handleError(e); }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const id = z.string().uuid().parse((await params).id);
    const patch = drivePatchSchema.parse(await req.json());
    const db = createAdminClient();

    const current = await getDrive(id);
    const updates: Record<string, unknown> = {};
    if (patch.name !== undefined) updates.name = patch.name;
    if (patch.collegeId !== undefined) updates.college_id = patch.collegeId;
    if (patch.durationMinutes !== undefined) updates.duration_minutes = patch.durationMinutes;
    if (patch.loginWindowMinutes !== undefined) updates.login_window_minutes = patch.loginWindowMinutes;
    if (patch.scheduledStart !== undefined) {
      try { updates.scheduled_start = istInputToUtcISO(patch.scheduledStart); }
      catch { throw new ApiError(400, "VALIDATION_ERROR", "Enter a valid date and time"); }
    }

    if (patch.domains !== undefined) {
      const nextDomains = await resolveDomainList(db, patch.domains);
      const currentIds = new Set(current.domains.map((d) => d.id));
      const nextIds = new Set(nextDomains.map((d) => d.id));
      const toAdd = nextDomains.filter((d) => !currentIds.has(d.id));
      const toRemove = current.domains.filter((d) => !nextIds.has(d.id));

      if (toAdd.length > 0) {
        unwrap(await db.from("drive_domains").insert(toAdd.map((d) => ({ drive_id: id, domain_id: d.id }))));
      }
      for (const d of toRemove) {
        const del = await db.from("drive_domains").delete().eq("drive_id", id).eq("domain_id", d.id);
        if (del.error) {
          if (del.error.code === "23514") {
            throw new ApiError(409, "DOMAIN_IN_USE", `Cannot remove ${d.name} (${d.id}): ${del.error.message}`);
          }
          unwrap(del);
        }
        await invalidateExamCache(id, d.id);
      }
    }

    if (Object.keys(updates).length > 0) {
      unwrap(await db.from("drives").update(updates).eq("id", id));
    }
    return NextResponse.json({ ok: true, drive: await getDrive(id) });
  } catch (e) { return handleError(e); }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const id = z.string().uuid().parse((await params).id);
    const force = new URL(req.url).searchParams.get("force") === "true";
    const db = createAdminClient();

    const drive = await getDrive(id);
    const { count: attemptCount, error: countErr } = await db
      .from("attempts")
      .select("id", { count: "exact", head: true })
      .eq("drive_id", id);
    if (countErr) {
      console.error(countErr);
      throw new ApiError(500, "DB_ERROR", "Database error");
    }

    if ((attemptCount ?? 0) > 0 && !force) {
      throw new ApiError(
        409,
        "DRIVE_HAS_ATTEMPTS",
        `This drive has ${attemptCount} student attempt(s). Confirm force delete to remove the drive and all its attempts, answers, and logs.`
      );
    }

    // Delete attempts first (cascades attempt_answers & attempt_logs while avoiding answers_immutable),
    // then drive_students, then drives (cascades drive_domains & questions).
    unwrap(await db.from("attempts").delete().eq("drive_id", id));
    unwrap(await db.from("drive_students").delete().eq("drive_id", id));
    unwrap(await db.from("drives").delete().eq("id", id));

    await Promise.all(drive.domains.map((d) => invalidateExamCache(id, d.id)));
    return NextResponse.json({ ok: true });
  } catch (e) { return handleError(e); }
}
