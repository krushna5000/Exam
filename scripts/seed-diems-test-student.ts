/**
 * Creates one AI_ENG test student account in Supabase Auth + students + drive_students
 * for the latest DIEMS drive, and prints the generated temporary password once.
 *
 * Usage: npx tsx --env-file=.env.local scripts/seed-diems-test-student.ts [--reset]
 */
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { Redis } from "@upstash/redis";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
function generatePassword(length = 12) {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }

  const db = createClient(url, key, { auth: { persistSession: false } });

  const { data: drives, error: dErr } = await db
    .from("drives")
    .select("id,name,college_id,scheduled_start,created_at,colleges(name)")
    .order("created_at", { ascending: false })
    .order("scheduled_start", { ascending: false });
  if (dErr) throw dErr;

  const drive = (drives ?? []).find((d: any) =>
    /DIEMS|Deogiri/i.test(d.colleges?.name ?? "") || /DIEMS/i.test(d.name ?? "")
  );
  if (!drive) {
    console.error("No DIEMS drive found.");
    process.exit(1);
  }

  // Ensure AI_ENG is attached to the drive
  const { error: ddErr } = await db
    .from("drive_domains")
    .upsert({ drive_id: drive.id, domain_id: "AI_ENG" }, { onConflict: "drive_id,domain_id", ignoreDuplicates: true });
  if (ddErr) throw ddErr;

  const email = "ai_eng.diems@ocean.com";
  const fullName = "AI_ENG (DIEMS)";
  const rollNumber = "AI_ENG_TEST_04";

  const { data: existing } = await db
    .from("students")
    .select("id,domain_id,roll_number")
    .eq("email", email)
    .maybeSingle();

  let studentId: string;
  let tempPassword: string | null = null;
  const reset = process.argv.includes("--reset");

  if (existing) {
    if (existing.domain_id !== "AI_ENG") {
      console.error(`Existing student ${email} has domain ${existing.domain_id}, expected AI_ENG.`);
      process.exit(1);
    }
    studentId = existing.id;
    if (reset) {
      const { data: stuRow } = await db.from("students").select("auth_user_id").eq("id", studentId).single();
      if (stuRow) {
        tempPassword = generatePassword();
        const upd = await db.auth.admin.updateUserById(stuRow.auth_user_id, { password: tempPassword });
        if (upd.error) {
          console.error("Failed to reset password:", upd.error.message);
          process.exit(1);
        }
      }
    }
  } else {
    tempPassword = generatePassword();
    const created = await db.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      app_metadata: { role: "student" },
    });
    if (created.error || !created.data.user) {
      console.error("Failed to create Auth user:", created.error?.message);
      process.exit(1);
    }

    const ins = await db
      .from("students")
      .insert({
        auth_user_id: created.data.user.id,
        full_name: fullName,
        email,
        college_id: drive.college_id,
        domain_id: "AI_ENG",
        roll_number: rollNumber,
      })
      .select("id")
      .single();

    if (ins.error || !ins.data) {
      await db.auth.admin.deleteUser(created.data.user.id);
      console.error("Failed to insert student row:", ins.error?.message);
      process.exit(1);
    }
    studentId = ins.data.id;
  }

  const { error: mapErr } = await db
    .from("drive_students")
    .upsert({ drive_id: drive.id, student_id: studentId }, { onConflict: "drive_id,student_id", ignoreDuplicates: true });
  if (mapErr) throw mapErr;

  // Invalidate Redis exam cache for (drive.id, AI_ENG) if configured
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    await Redis.fromEnv().del(`exam:drive:${drive.id}:domain:AI_ENG:questions`).catch(() => {});
  }

  const { count: qCount } = await db
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("drive_id", drive.id)
    .eq("domain_id", "AI_ENG");

  console.log("Drive:              ", `${drive.name} (${drive.id})`);
  console.log("Domain:             ", "AI_ENG (AI Engineer Intern)");
  console.log("AI_ENG questions:   ", qCount ?? 0);
  console.log("Student Name:       ", fullName);
  console.log("Roll / Identifier:  ", rollNumber);
  console.log("Login Email:        ", email);
  console.log("Temporary Password: ", tempPassword ?? "(existing account — password unchanged)");
  console.log("Registered in drive:", "YES");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
