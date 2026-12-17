/**
 * Imports data-analyst.json and data-engineering.json into their respective
 * domain papers on the active drive, matched by domainId.
 *
 * Idempotent: skips if exact 50 questions already exist; aborts if differing
 * questions exist unless --replace is explicitly passed.
 *
 * Usage: npx tsx --env-file=.env.local scripts/import-domain-papers.ts [--replace]
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { Redis } from "@upstash/redis";

interface RawOption {
  id: string;
  text: string;
}

interface RawQuestion {
  questionText: string;
  options: RawOption[];
  correctOptionId: string;
  marks: number;
}

interface DomainPaperFile {
  domainId: string;
  questions: RawQuestion[];
}

const PAPER_PATHS = [
  "initial_data/domain_paper/data-analyst.json",
  "initial_data/domain_paper/data-engineering.json",
];

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }

  const replace = process.argv.includes("--replace");
  const db = createClient(url, key, { auth: { persistSession: false } });

  const { data: drives, error: dErr } = await db
    .from("drives")
    .select("id,name,created_at,colleges(name)")
    .order("created_at", { ascending: false });
  if (dErr) throw dErr;

  if (!drives || drives.length === 0) {
    console.error("No drives found in database.");
    process.exit(1);
  }

  const drive =
    drives.find((d: any) => /DIEMS|Deogiri/i.test(d.colleges?.name ?? "") || /DIEMS/i.test(d.name ?? "")) ?? drives[0];

  console.log(`Target drive: ${drive.name} (${drive.id})`);

  const redis =
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN ? Redis.fromEnv() : null;

  for (const relPath of PAPER_PATHS) {
    const absPath = resolve(process.cwd(), relPath);
    const paper = JSON.parse(readFileSync(absPath, "utf8")) as DomainPaperFile;
    const { domainId, questions } = paper;

    // Verify domain exists
    const { data: domainRow, error: domErr } = await db
      .from("domains")
      .select("id,name")
      .eq("id", domainId)
      .maybeSingle();
    if (domErr) throw domErr;
    if (!domainRow) {
      console.error(`Domain ${domainId} not found in domains table.`);
      process.exit(1);
    }

    // Ensure drive_domains link exists
    const { error: ddErr } = await db
      .from("drive_domains")
      .upsert({ drive_id: drive.id, domain_id: domainId }, { onConflict: "drive_id,domain_id", ignoreDuplicates: true });
    if (ddErr) throw ddErr;

    // Check existing questions for (drive.id, domainId)
    const { data: existing, error: exErr } = await db
      .from("questions")
      .select("id,question_text,display_order")
      .eq("drive_id", drive.id)
      .eq("domain_id", domainId)
      .order("display_order");
    if (exErr) throw exErr;

    const existingCount = existing?.length ?? 0;
    if (existingCount > 0) {
      const sameLength = existingCount === questions.length;
      const sameTexts =
        sameLength && existing!.every((row, idx) => row.question_text === questions[idx].questionText);

      if (sameTexts && !replace) {
        console.log(`${domainId}: already imported (${existingCount}/${questions.length}), skipping.`);
        continue;
      }

      if (!replace) {
        console.error(
          `${domainId}: already has ${existingCount} existing question(s). Re-run with --replace to replace them.`
        );
        process.exit(1);
      }

      const { error: delErr } = await db
        .from("questions")
        .delete()
        .eq("drive_id", drive.id)
        .eq("domain_id", domainId);
      if (delErr) throw delErr;
      console.log(`${domainId}: deleted ${existingCount} existing question(s).`);
    }

    const rows = questions.map((q, idx) => ({
      drive_id: drive.id,
      domain_id: domainId,
      question_text: q.questionText,
      options: q.options,
      correct_option_id: q.correctOptionId,
      marks: q.marks,
      display_order: idx + 1,
    }));

    const { error: insErr } = await db.from("questions").insert(rows);
    if (insErr) throw insErr;

    if (redis) {
      await redis.del(`exam:drive:${drive.id}:domain:${domainId}:questions`).catch(() => {});
    }

    const { count, error: cErr } = await db
      .from("questions")
      .select("id", { count: "exact", head: true })
      .eq("drive_id", drive.id)
      .eq("domain_id", domainId);
    if (cErr) throw cErr;

    console.log(`${domainId} (${domainRow.name}): imported ${count ?? 0} questions.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
