import { NextResponse } from "next/server";
import { ApiError, handleError, unwrap } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { driveSchema } from "@/lib/validation/admin";
import { istInputToUtcISO } from "@/lib/time";
import { listDrives, type When } from "@/lib/admin-data";
import { resolveDomainList } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const when = new URL(req.url).searchParams.get("when") as When | null;
    return NextResponse.json({ drives: await listDrives(when ?? undefined) });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const b = driveSchema.parse(await req.json());

    let startUtc: string;
    try { startUtc = istInputToUtcISO(b.scheduledStart); }
    catch { throw new ApiError(400, "VALIDATION_ERROR", "Enter a valid date and time"); }

    const db = createAdminClient();
    const domains = await resolveDomainList(db, b.domains);

    const drive = unwrap(
      await db.from("drives").insert({
        name: b.name, college_id: b.collegeId, scheduled_start: startUtc,
        duration_minutes: b.durationMinutes, login_window_minutes: b.loginWindowMinutes,
      }).select("id").single()
    ) as { id: string };

    const link = await db.from("drive_domains").insert(
      domains.map((d) => ({ drive_id: drive.id, domain_id: d.id }))
    );
    if (link.error) {
      await db.from("drives").delete().eq("id", drive.id);
      unwrap(link);
    }

    return NextResponse.json({ drive, domains }, { status: 201 });
  } catch (e) { return handleError(e); }
}
