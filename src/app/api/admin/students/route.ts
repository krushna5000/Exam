import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleError, unwrap } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { registerStudentsSchema } from "@/lib/validation/admin";
import { generatePassword } from "@/lib/credentials";
import { listDriveStudents } from "@/lib/admin-data";
import { resolveStudentDomain } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const driveId = z.string().uuid().parse(url.searchParams.get("driveId"));
    const domainIdParam = url.searchParams.get("domainId");
    const domainId = domainIdParam && domainIdParam !== "all"
      ? z.string().trim().min(1).max(80).regex(/^[A-Z0-9_]+$/).parse(domainIdParam)
      : undefined;

    const drive = unwrap(
      await createAdminClient().from("drives").select("id").eq("id", driveId).maybeSingle()
    ) as { id: string } | null;
    if (!drive) throw new ApiError(404, "DRIVE_NOT_FOUND", "Drive not found");

    return NextResponse.json({ students: await listDriveStudents(driveId, domainId) });
  } catch (e) { return handleError(e); }
}

type RowResult = { email: string; status: "created" | "existing" | "error"; password?: string; error?: string };

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const { driveId, students } = registerStudentsSchema.parse(await req.json());
    const db = createAdminClient();

    const [drive, driveDomains] = await Promise.all([
      db.from("drives").select("id,college_id").eq("id", driveId).maybeSingle()
        .then((r) => unwrap(r) as { id: string; college_id: string } | null),
      db.from("drive_domains").select("domain_id,domains(name)").eq("drive_id", driveId)
        .then((r) => unwrap(r) as any[]),
    ]);
    if (!drive) throw new ApiError(404, "DRIVE_NOT_FOUND", "Drive not found");

    const allowed = new Map<string, string>(
      driveDomains.map((dd) => [dd.domain_id as string, (dd.domains?.name ?? dd.domain_id) as string])
    );

    const results: RowResult[] = [];

    for (const s of students) {
      try {
        let resolved: { id: string; name: string };
        try {
          resolved = await resolveStudentDomain(db, s.domain);
        } catch (err) {
          results.push({ email: s.email, status: "error", error: err instanceof ApiError ? err.message : "Invalid domain" });
          continue;
        }

        if (!allowed.has(resolved.id)) {
          results.push({
            email: s.email,
            status: "error",
            error: `This drive does not include domain ${resolved.name} (${resolved.id})`,
          });
          continue;
        }

        const existing = unwrap(
          await db.from("students").select("id,domain_id").eq("email", s.email).maybeSingle()
        ) as { id: string; domain_id: string } | null;

        let studentId: string;
        let password: string | undefined;

        if (existing) {
          if (existing.domain_id !== resolved.id) {
            results.push({
              email: s.email,
              status: "error",
              error: `Student already exists with domain ${existing.domain_id} and cannot be registered under ${resolved.id}`,
            });
            continue;
          }
          studentId = existing.id; // reuse account; do not touch its password
        } else {
          password = generatePassword();
          const created = await db.auth.admin.createUser({
            email: s.email, password, email_confirm: true, app_metadata: { role: "student" },
          });
          if (created.error || !created.data.user) {
            results.push({ email: s.email, status: "error", error: "Email is already in use by another account" });
            continue;
          }
          const ins = await db.from("students").insert({
            auth_user_id: created.data.user.id, full_name: s.fullName, email: s.email,
            college_id: drive.college_id, domain_id: resolved.id, roll_number: s.rollNumber,
          }).select("id").single();

          if (ins.error || !ins.data) {
            await db.auth.admin.deleteUser(created.data.user.id); // no orphan auth users
            results.push({
              email: s.email, status: "error",
              error: ins.error?.code === "23505" ? "Roll number already exists for this college" : "Could not save student",
            });
            continue;
          }
          studentId = ins.data.id;
        }

        const map = await db.from("drive_students")
          .upsert({ drive_id: driveId, student_id: studentId }, { onConflict: "drive_id,student_id", ignoreDuplicates: true });
        if (map.error) {
          results.push({
            email: s.email, status: "error",
            error: map.error.code === "23514" ? `This drive does not include domain ${resolved.id}` : "Could not assign student to drive",
          });
          continue;
        }

        results.push({ email: s.email, status: existing ? "existing" : "created", password });
      } catch (err) {
        console.error("Register student failed:", err);
        results.push({ email: s.email, status: "error", error: "Unexpected error" });
      }
    }
    return NextResponse.json({ results });
  } catch (e) { return handleError(e); }
}
