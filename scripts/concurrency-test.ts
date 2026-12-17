/**
 * Integration + concurrency test against a DEDICATED TEST Supabase project.
 * Run: npm run concurrency-test   (needs .env.local with the service-role key)
 * All data is prefixed "zz_test_" and removed at the end.
 */
import { createClient } from "@supabase/supabase-js";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const tag = `zz_test_${Date.now()}`;
const N = 201; // student 0 = main AI_ENG, 1..200 = load AI_ENG
const min = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const results: [string, boolean][] = [];
const check = (name: string, ok: boolean) => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); };
const ok = (r: { data: any; error: any }): any => { if (r.error) throw new Error(r.error.message); return r.data; };
const rpc = async (fn: string, args: object) => ok(await db.rpc(fn, args)) as any;
const count = async (table: string, col: string, id: string) =>
  ok(await db.from(table).select("id", { count: "exact", head: true }).eq(col, id).then((r) => ({ data: r.count ?? 0, error: r.error })));

const ids = {
  college: "", drive: "",
  students: [] as string[], users: [] as string[],
  aiQuestions: [] as string[], fsQuestions: [] as string[],
  fsStudent: "", fsUser: "",
  unlinkedStudent: "", unlinkedUser: "",
  emptyPaperStudent: "", emptyPaperUser: "",
};

async function createStudent(suffix: string, domainId: string, register = true) {
  const u = ok(await db.auth.admin.createUser({
    email: `${tag}_${suffix}@example.test`, password: "Test-pass-12345", email_confirm: true, app_metadata: { role: "student" },
  })).user;
  const s = ok(await db.from("students").insert({
    auth_user_id: u.id, full_name: `${tag} ${suffix}`, email: u.email, college_id: ids.college, domain_id: domainId, roll_number: `R_${suffix}`,
  }).select("id").single()).id;
  if (register) ok(await db.from("drive_students").insert({ drive_id: ids.drive, student_id: s }));
  return { userId: u.id as string, studentId: s as string };
}

async function setup() {
  ids.college = ok(await db.from("colleges").insert({ name: tag }).select("id").single()).id;
  ids.drive = ok(await db.from("drives").insert({
    name: tag, college_id: ids.college, scheduled_start: min(-2), duration_minutes: 30, login_window_minutes: 30,
  }).select("id").single()).id;

  // Attach AI_ENG, FULL_STACK (with questions) and DATA_ANALYST (0 questions -> PAPER_NOT_READY)
  ok(await db.from("drive_domains").insert([
    { drive_id: ids.drive, domain_id: "AI_ENG" },
    { drive_id: ids.drive, domain_id: "FULL_STACK" },
    { drive_id: ids.drive, domain_id: "DATA_ANALYST" },
  ]));

  for (let q = 0; q < 5; q++) {
    ids.aiQuestions.push(ok(await db.from("questions").insert({
      drive_id: ids.drive, domain_id: "AI_ENG", question_text: `AI Q${q + 1}`, marks: 1, display_order: q + 1, correct_option_id: "a",
      options: [{ id: "a", text: "right" }, { id: "b", text: "wrong" }],
    }).select("id").single()).id);
  }
  for (let q = 0; q < 3; q++) {
    ids.fsQuestions.push(ok(await db.from("questions").insert({
      drive_id: ids.drive, domain_id: "FULL_STACK", question_text: `FS Q${q + 1}`, marks: 2, display_order: q + 1, correct_option_id: "a",
      options: [{ id: "a", text: "right" }, { id: "b", text: "wrong" }],
    }).select("id").single()).id);
  }

  for (let i = 0; i < N; i += 20) {
    await Promise.all(Array.from({ length: Math.min(20, N - i) }, async (_, k) => {
      const idx = i + k;
      const res = await createStudent(String(idx), "AI_ENG", true);
      ids.users.push(res.userId);
      ids.students[idx] = res.studentId;
    }));
  }

  const fs = await createStudent("fs", "FULL_STACK", true);
  ids.fsUser = fs.userId; ids.fsStudent = fs.studentId;

  const unlinked = await createStudent("dataeng", "DATA_ENG", false);
  ids.unlinkedUser = unlinked.userId; ids.unlinkedStudent = unlinked.studentId;

  const empty = await createStudent("da", "DATA_ANALYST", true);
  ids.emptyPaperUser = empty.userId; ids.emptyPaperStudent = empty.studentId;
}

const start = (i: number) => rpc("start_attempt", { p_drive_id: ids.drive, p_student_id: ids.students[i] });
const attemptOf = async (studentId: string) =>
  ok(await db.from("attempts").select("id,domain_id,status,started_at,total_score").eq("drive_id", ids.drive).eq("student_id", studentId).single()) as any;
const submit = (attemptId: string, studentId: string, submissionId: string, answers: object[], trigger = "manual") =>
  rpc("submit_attempt", { p_attempt_id: attemptId, p_student_id: studentId, p_submission_id: submissionId, p_answers: answers, p_logs: [], p_trigger: trigger, p_grace_seconds: 60 });
const moveStart = (m: number) => db.from("drives").update({ scheduled_start: min(m) }).eq("id", ids.drive).then((r) => ok(r));

async function run() {
  const [q1, q2, , q4] = ids.aiQuestions;
  const [fs1] = ids.fsQuestions;
  const uuid = () => crypto.randomUUID();

  // 1. Multi-domain isolation & DB invariants
  const mismatch = await db.from("drive_students").insert({ drive_id: ids.drive, student_id: ids.unlinkedStudent });
  check("student of domain not in drive rejected at DB level", !!mismatch.error && /domain_mismatch/.test(mismatch.error.message));

  const domChange = await db.from("students").update({ domain_id: "FULL_STACK" }).eq("id", ids.students[0]);
  check("changing registered student's domain is blocked", !!domChange.error && /student_domain_locked/.test(domChange.error.message));

  const emptyStart = await rpc("start_attempt", { p_drive_id: ids.drive, p_student_id: ids.emptyPaperStudent });
  check("start on domain with 0 questions -> PAPER_NOT_READY and no attempt", emptyStart.code === "PAPER_NOT_READY" && (await count("attempts", "student_id", ids.emptyPaperStudent)) === 0);

  // Remove empty DATA_ANALYST (must remove empty student link first, then domain; and block while student exists)
  const blockedRemove = await db.from("drive_domains").delete().eq("drive_id", ids.drive).eq("domain_id", "DATA_ANALYST");
  check("removing domain with registered student is blocked", !!blockedRemove.error && /drive_domain_in_use/.test(blockedRemove.error.message));
  ok(await db.from("drive_students").delete().eq("drive_id", ids.drive).eq("student_id", ids.emptyPaperStudent));
  const okRemove = await db.from("drive_domains").delete().eq("drive_id", ids.drive).eq("domain_id", "DATA_ANALYST");
  check("removing domain with 0 students and 0 attempts succeeds", !okRemove.error);

  // Concurrent start across two domains (AI_ENG + FULL_STACK)
  const [aiStart, fsStart] = await Promise.all([
    start(0),
    rpc("start_attempt", { p_drive_id: ids.drive, p_student_id: ids.fsStudent }),
  ]);
  check("students of two domains in same drive start concurrently with own domain_id",
    aiStart.ok && aiStart.domain_id === "AI_ENG" && fsStart.ok && fsStart.domain_id === "FULL_STACK");

  // 2. 50 parallel starts, one student
  const starts = await Promise.all(Array.from({ length: 50 }, () => start(0)));
  check("50 parallel starts succeed", starts.every((r) => r.ok));
  check("50 parallel starts create exactly 1 attempt", (await count("attempts", "student_id", ids.students[0])) === 1);

  // 3. 200 students concurrently
  const many = await Promise.all(Array.from({ length: 200 }, (_, k) => start(k + 1)));
  check("200 concurrent students all start", many.every((r) => r.ok));
  check("202 total attempts exist (201 AI_ENG + 1 FULL_STACK)", (await count("attempts", "drive_id", ids.drive)) === 202);

  // Per-paper lock: AI_ENG has attempts (locked), whereas attaching a fresh domain DATA_ENG has 0 attempts (editable)
  ok(await db.from("drive_domains").insert({ drive_id: ids.drive, domain_id: "DATA_ENG" }));
  const aiAttempts = await count("attempts", "domain_id", "AI_ENG");
  const { count: dataEngAttempts } = await db.from("attempts").select("id", { count: "exact", head: true }).eq("drive_id", ids.drive).eq("domain_id", "DATA_ENG");
  check("AI_ENG paper is locked while DATA_ENG paper in same drive has 0 attempts", aiAttempts > 0 && (dataEngAttempts ?? 0) === 0);

  // 4 + 7. 10 parallel submits, same submission id; scoring against the key + cross-domain isolation
  const a0 = await attemptOf(ids.students[0]), sid = uuid();
  const answers = [
    { question_id: q1, option_id: "a" }, { question_id: q2, option_id: "b" },
    { question_id: q4, option_id: "a" },
  ];
  const subs = await Promise.all(Array.from({ length: 10 }, () => submit(a0.id, ids.students[0], sid, answers)));
  check("10 parallel identical submits all succeed", subs.every((r) => r.ok));
  check("exactly one set of answers", (await count("attempt_answers", "attempt_id", a0.id)) === 3);
  check("total score is 2, status submitted", (await attemptOf(ids.students[0])).status === "submitted" &&
    (await attemptOf(ids.students[0])).total_score === 2);

  // Submit FULL_STACK attempt separately -> independent scoring
  const afs = await attemptOf(ids.fsStudent);
  const fsSub = await submit(afs.id, ids.fsStudent, uuid(), [{ question_id: fs1, option_id: "a" }]);
  check("FULL_STACK attempt scores independently (2 marks)", fsSub.ok && (await attemptOf(ids.fsStudent)).total_score === 2);

  check("different submission id -> ALREADY_SUBMITTED", (await submit(a0.id, ids.students[0], uuid(), answers)).code === "ALREADY_SUBMITTED");
  check("another student's attempt id -> ATTEMPT_NOT_FOUND", (await submit(a0.id, ids.students[1], uuid(), [])).code === "ATTEMPT_NOT_FOUND");
  const mut = await db.from("attempt_answers").update({ is_correct: true }).eq("attempt_id", a0.id);
  check("update on submitted answers blocked (attempt_immutable)", !!mut.error && /attempt_immutable/.test(mut.error.message));

  // invalid payloads write nothing (including question from other domain in SAME drive)
  const a1 = await attemptOf(ids.students[1]);
  const bad: [string, object[]][] = [
    ["invalid option id", [{ question_id: q1, option_id: "zzz" }]],
    ["duplicate question ids", [{ question_id: q1, option_id: "a" }, { question_id: q1, option_id: "b" }]],
    ["foreign question id", [{ question_id: uuid(), option_id: "a" }]],
    ["other domain question in same drive", [{ question_id: fs1, option_id: "a" }]],
  ];
  for (const [name, p] of bad) check(`${name} -> INVALID_PAYLOAD`, (await submit(a1.id, ids.students[1], uuid(), p)).code === "INVALID_PAYLOAD");
  check("invalid payloads wrote nothing", (await count("attempt_answers", "attempt_id", a1.id)) === 0 && (await attemptOf(ids.students[1])).status === "in_progress");
  const boom = await db.rpc("submit_attempt", { p_attempt_id: a1.id, p_student_id: ids.students[1], p_submission_id: uuid(), p_answers: [{ question_id: q1, option_id: "a" }], p_logs: [{ event_type: "x", description: "", timestamp: "not-a-date" }], p_trigger: "manual", p_grace_seconds: 60 });
  check("mid-function error rolls everything back", !!boom.error && (await count("attempt_answers", "attempt_id", a1.id)) === 0 && (await attemptOf(ids.students[1])).status === "in_progress");

  // 5. window matrix
  check("unknown drive -> DRIVE_NOT_FOUND", (await rpc("start_attempt", { p_drive_id: uuid(), p_student_id: ids.students[0] })).code === "DRIVE_NOT_FOUND");
  check("unregistered student -> NOT_ELIGIBLE", (await rpc("start_attempt", { p_drive_id: ids.drive, p_student_id: uuid() })).code === "NOT_ELIGIBLE");
  await moveStart(10);
  check("before start -> NOT_STARTED", (await start(2)).code === "NOT_STARTED");
  await moveStart(-31);
  const fresh = ids.students[N - 1];
  await db.from("attempts").delete().eq("student_id", fresh).then((r) => ok(r));
  check("no attempt, window closed -> LOGIN_WINDOW_CLOSED", (await rpc("start_attempt", { p_drive_id: ids.drive, p_student_id: fresh })).code === "LOGIN_WINDOW_CLOSED");
  check("attempt exists, window closed -> TEST_ALREADY_BEGAN", (await start(1)).code === "TEST_ALREADY_BEGAN");
  await moveStart(-5);
  check("inside window, in_progress -> existing attempt", (await start(1)).ok === true);
  check("submitted attempt -> ALREADY_SUBMITTED", (await start(0)).code === "ALREADY_SUBMITTED");

  // 6. deadline + grace
  await db.from("attempts").update({ started_at: min(-40) }).eq("id", a1.id).then((r) => ok(r));
  check("after deadline + grace -> DEADLINE_PASSED", (await submit(a1.id, ids.students[1], uuid(), [])).code === "DEADLINE_PASSED");
}

async function cleanup() {
  try {
    await db.from("attempts").delete().eq("drive_id", ids.drive); // cascades answers/logs
    await db.from("drive_students").delete().eq("drive_id", ids.drive);
    await db.from("drives").delete().eq("id", ids.drive); // cascades drive_domains/questions
    const allStudents = [...ids.students, ids.fsStudent, ids.unlinkedStudent, ids.emptyPaperStudent].filter(Boolean);
    if (allStudents.length) await db.from("students").delete().in("id", allStudents);
    for (const u of [...ids.users, ids.fsUser, ids.unlinkedUser, ids.emptyPaperUser].filter(Boolean)) await db.auth.admin.deleteUser(u);
    await db.from("colleges").delete().eq("id", ids.college);
  } catch (e) { console.error("cleanup incomplete, remove rows prefixed", tag, e); }
}

(async () => {
  try { await setup(); await run(); } catch (e) { console.error(e); check("script ran without throwing", false); }
  await cleanup();
  const failed = results.filter(([, p]) => !p).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
