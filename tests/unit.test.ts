import { describe, expect, it, vi } from "vitest";
import { istInputToUtcISO } from "@/lib/time";
import { effectiveStatus } from "@/lib/drive-status";
import { rankAllDomains, rankRows } from "@/lib/leaderboard";
import { generateDomainId } from "@/lib/domain";
import { loadBlob, saveBlob, saveActive, loadActive, clearTestStorage, EXAM_BLOB_VERSION } from "@/lib/exam-storage";
import { isCodeOption, splitQuestionContent, tokenizeCode } from "@/lib/code-format";
import { submitSchema } from "@/lib/validation/exam";
import { drivePatchSchema, driveSchema, questionCreateSchema, questionSchema, registerStudentsSchema } from "@/lib/validation/admin";

const hoisted = vi.hoisted(() => {
  const selects: string[] = [];
  const rows: Record<string, unknown[]> = {
    questions: [{
      id: "q1", drive_id: "d1", domain_id: "AI_ENG", question_text: "2+2?", marks: 1, display_order: 1,
      options: [{ id: "a", text: "4" }, { id: "b", text: "5" }], correct_option_id: "a",
    }],
  };
  const from = (table: string) => {
    const q: any = {
      select: (c: string) => { selects.push(c); return q; },
      eq: () => q, in: () => q, order: () => q,
      then: (res: (v: unknown) => unknown) => res({ data: rows[table], error: null }),
    };
    return q;
  };
  return { selects, from };
});
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: hoisted.from }) }));
vi.mock("@/lib/redis", () => ({ getRedis: () => null }));

describe("time", () => {
  it("converts IST wall time to UTC", () => {
    expect(istInputToUtcISO("2026-12-20T10:00")).toBe("2026-12-20T04:30:00.000Z");
  });
  it("derives drive status at the boundaries", () => {
    const d = { scheduled_start: "2026-01-01T10:00:00.000Z", duration_minutes: 60 };
    const at = (iso: string) => effectiveStatus(d, new Date(iso));
    expect(at("2026-01-01T09:59:59.999Z")).toBe("scheduled");
    expect(at("2026-01-01T10:00:00.000Z")).toBe("active");
    expect(at("2026-01-01T10:59:59.999Z")).toBe("active");
    expect(at("2026-01-01T11:00:00.000Z")).toBe("completed");
  });
});

describe("domain ids", () => {
  it("generates uppercase underscore ids from names", () => {
    expect(generateDomainId("Cloud Engineer Intern")).toBe("CLOUD_ENGINEER_INTERN");
    expect(generateDomainId("  AI / ML & Data!  ")).toBe("AI_ML_DATA");
    expect(generateDomainId("---")).toBe("DOMAIN");
  });
});

describe("leaderboard ranking", () => {
  const r = (name: string, total: number, at: string, domainId = "AI_ENG", domainName = "AI Engineer Intern") =>
    ({ attemptId: `${domainId}-${name}`, studentName: name, domainId, domainName, total, maxMarks: 10, submittedAt: at, status: "submitted" });

  it("ties share a rank, next rank skips, earlier submission wins the order", () => {
    const rows = rankRows([
      r("C", 5, "2026-01-01T10:00:00Z"), r("A", 8, "2026-01-01T10:05:00Z"),
      r("B", 8, "2026-01-01T10:01:00Z"), r("D", 2, "2026-01-01T10:00:00Z"),
    ]);
    expect(rows.map((x) => [x.studentName, x.rank])).toEqual([["B", 1], ["A", 1], ["C", 3], ["D", 4]]);
  });

  it("falls back to name when total and time are equal", () => {
    const rows = rankRows([r("Zed", 1, "2026-01-01T10:00:00Z"), r("Amy", 1, "2026-01-01T10:00:00Z")]);
    expect(rows.map((x) => x.studentName)).toEqual(["Amy", "Zed"]);
  });

  it("ranks within each domain only in all-domains view", () => {
    const rows = rankAllDomains([
      r("Asha", 10, "2026-01-01T10:00:00Z", "FULL_STACK", "Full Stack Developer Intern"),
      r("Vikram", 4, "2026-01-01T10:00:00Z", "AI_ENG", "AI Engineer Intern"),
      r("Neha", 8, "2026-01-01T10:00:00Z", "FULL_STACK", "Full Stack Developer Intern"),
      r("Rohan", 9, "2026-01-01T10:00:00Z", "AI_ENG", "AI Engineer Intern"),
    ]);
    expect(rows.map((x) => [x.domainId, x.studentName, x.rank])).toEqual([
      ["AI_ENG", "Rohan", 1],
      ["AI_ENG", "Vikram", 2],
      ["FULL_STACK", "Asha", 1],
      ["FULL_STACK", "Neha", 2],
    ]);
  });
});

describe("schemas", () => {
  const uuid = "6f1c7d5e-2b1a-4c1e-9d3a-0a1b2c3d4e5f";
  const base = { attemptId: uuid, studentId: uuid, driveId: uuid, submissionId: uuid, trigger: "manual", answers: [], logs: [], submittedAt: "x" };
  it("accepts a valid submit payload including security logs", () => {
    expect(submitSchema.safeParse(base).success).toBe(true);
    const withSecurity = {
      ...base,
      logs: [
        { eventType: "fullscreen_entered", description: "Entered fullscreen", timestamp: "2026-01-01T00:00:00Z" },
        { eventType: "fullscreen_exit", description: "Exited fullscreen", timestamp: "2026-01-01T00:00:01Z" },
        { eventType: "tab_switch", description: "Tab switched", timestamp: "2026-01-01T00:00:02Z" },
        { eventType: "window_blur", description: "Lost focus", timestamp: "2026-01-01T00:00:03Z" },
        { eventType: "shortcut_blocked", description: "Ctrl+C blocked", timestamp: "2026-01-01T00:00:04Z" },
        { eventType: "context_menu_blocked", description: "Right-click blocked", timestamp: "2026-01-01T00:00:05Z" },
        { eventType: "copy_paste_blocked", description: "Copy blocked", timestamp: "2026-01-01T00:00:06Z" },
        { eventType: "navigation_blocked", description: "Back blocked", timestamp: "2026-01-01T00:00:07Z" },
      ],
    };
    expect(submitSchema.safeParse(withSecurity).success).toBe(true);
  });
  it("rejects too many answers, bad ids and unknown or removed events", () => {
    const answers = Array.from({ length: 501 }, () => ({ questionId: uuid, optionId: "a" }));
    expect(submitSchema.safeParse({ ...base, answers }).success).toBe(false);
    expect(submitSchema.safeParse({ ...base, answers: [{ questionId: "nope", optionId: "a" }] }).success).toBe(false);
    expect(submitSchema.safeParse({ ...base, logs: [{ eventType: "hack", description: "", timestamp: "2026-01-01T00:00:00Z" }] }).success).toBe(false);
    expect(submitSchema.safeParse({ ...base, logs: [{ eventType: "section_navigation", description: "", timestamp: "2026-01-01T00:00:00Z" }] }).success).toBe(false);
    expect(submitSchema.safeParse({ ...base, trigger: "other" }).success).toBe(false);
  });

  it("validates multi-domain drive and student registration schemas", () => {
    const d = { name: "Drive 1", collegeId: uuid, scheduledStart: "2026-12-20T10:00", durationMinutes: 60 };
    expect(driveSchema.safeParse({ ...d, domains: [] }).success).toBe(false);
    expect(driveSchema.safeParse({ ...d, domains: [{ domainId: "AI_ENG" }, { domainId: "AI_ENG" }] }).success).toBe(false);
    expect(driveSchema.safeParse({ ...d, domains: [{ domainName: "Cloud" }, { domainName: "cloud" }] }).success).toBe(false);
    expect(driveSchema.safeParse({ ...d, domains: [{ domainId: "AI_ENG" }, { domainName: "Cloud Engineer" }] }).success).toBe(true);

    expect(drivePatchSchema.safeParse({}).success).toBe(false);
    expect(drivePatchSchema.safeParse({ name: "Renamed Drive" }).success).toBe(true);
    expect(drivePatchSchema.safeParse({ domains: [] }).success).toBe(false);

    expect(registerStudentsSchema.safeParse({
      driveId: uuid,
      students: [{ fullName: "Asha", email: "asha@example.com", rollNumber: "R1" }],
    }).success).toBe(false);
    expect(registerStudentsSchema.safeParse({
      driveId: uuid,
      students: [{ fullName: "Asha", email: "asha@example.com", rollNumber: "R1", domain: "AI_ENG" }],
    }).success).toBe(true);
  });

  const q = { questionText: "Q", marks: 1, options: [{ id: "a", text: "x" }, { id: "b", text: "y" }], correctOptionId: "a" };
  it("validates question options and per-domain creation schema", () => {
    expect(questionSchema.safeParse(q).success).toBe(true);
    expect(questionCreateSchema.safeParse({ driveId: uuid, questions: [q] }).success).toBe(false);
    expect(questionCreateSchema.safeParse({ driveId: uuid, domainId: "AI_ENG", questions: [q] }).success).toBe(true);
    expect(questionSchema.safeParse({ ...q, correctOptionId: "z" }).success).toBe(false);
    expect(questionSchema.safeParse({ ...q, options: [{ id: "a", text: "x" }, { id: "a", text: "y" }] }).success).toBe(false);
    expect(questionSchema.safeParse({ ...q, options: [{ id: "a", text: "x" }] }).success).toBe(false);
  });
});

describe("exam blob storage", () => {
  it("discards old-version blobs and loads current-version blobs", () => {
    const staleV1 = "attempt-stale-v1";
    saveBlob({ v: 1, attemptId: staleV1, exam: { driveId: "d1", sections: [] } } as any);
    expect(loadBlob(staleV1)).toBeNull();

    const staleV2 = "attempt-stale-v2";
    saveBlob({ v: 2, attemptId: staleV2, exam: { driveId: "d1", questions: [] } } as any);
    expect(loadBlob(staleV2)).toBeNull();

    const freshId = "attempt-fresh";
    saveBlob({
      v: EXAM_BLOB_VERSION, attemptId: freshId, driveId: "d1", domainId: "AI_ENG", domainName: "AI Engineer Intern",
      studentId: "s1", studentName: "Asha", driveName: "Drive 1",
      startedAt: "2026-01-01T10:00:00Z", deadline: "2026-01-01T11:00:00Z",
      serverOffsetMs: 0, exam: { driveId: "d1", domainId: "AI_ENG", questions: [] }, answers: {},
      currentQuestionId: "", legendOpen: true, logs: [], pendingSubmission: null,
    });
    expect(loadBlob(freshId)?.v).toBe(EXAM_BLOB_VERSION);
    expect(loadBlob(freshId)?.domainId).toBe("AI_ENG");
  });

  it("isolates admin test storage from student storage and clears cleanly", () => {
    saveActive({ attemptId: "stu-att", studentId: "s1" });
    saveActive({ attemptId: "test-att", studentId: "admin1" }, true);
    saveBlob({
      v: EXAM_BLOB_VERSION, attemptId: "test-att", driveId: "d1", domainId: "DATA_ENG", domainName: "Data Engineer Intern",
      studentId: "admin1", studentName: "admin@example.com", driveName: "Drive 1",
      startedAt: "2026-01-01T10:00:00Z", deadline: "2027-01-01T10:00:00Z",
      serverOffsetMs: 0, exam: { driveId: "d1", domainId: "DATA_ENG", questions: [] }, answers: { q1: "a" },
      currentQuestionId: "q1", legendOpen: true, logs: [], pendingSubmission: null, isTest: true,
    });
    expect(loadBlob("test-att", true)?.answers.q1).toBe("a");
    clearTestStorage("test-att");
    expect(loadBlob("test-att", true)).toBeNull();
    expect(loadActive(true)).toBeNull();
    expect(loadActive()?.attemptId).toBe("stu-att");
  });
});

describe("code rendering helpers", () => {
  it("splits mixed prose and indented Python or multi-line SQL while preserving whitespace", () => {
    const py = "What does this code print?\n\ndef rev(n):\n    s = -1 if n < 0 else 1\n    return s * int(str(abs(n))[::-1])";
    const segs = splitQuestionContent(py);
    expect(segs).toEqual([
      { kind: "prose", text: "What does this code print?" },
      { kind: "code", text: "def rev(n):\n    s = -1 if n < 0 else 1\n    return s * int(str(abs(n))[::-1])" },
    ]);

    const sql = "What completes the statement?\n\nDELETE FROM customers WHERE id IN (\n  SELECT id FROM customers\n);";
    expect(splitQuestionContent(sql)).toEqual([
      { kind: "prose", text: "What completes the statement?" },
      { kind: "code", text: "DELETE FROM customers WHERE id IN (\n  SELECT id FROM customers\n);" },
    ]);
  });

  it("detects single-line and multi-line code options without misclassifying prose", () => {
    expect(isCodeOption("ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC)")).toBe(true);
    expect(isCodeOption("df.coalesce(10)")).toBe(true);
    expect(isCodeOption("pd.concat")).toBe(true);
    expect(isCodeOption("WHERE updated_at > :last_successful_watermark")).toBe(true);
    expect(isCodeOption("def f(s):\n    return s")).toBe(true);
    expect(isCodeOption("DELETE removes the table structure, DROP removes only rows")).toBe(false);
    expect(isCodeOption("It only works when data is sorted")).toBe(false);
  });

  it("tokenizes Python and SQL losslessly", () => {
    const code = "SELECT e.name FROM employees e\n  WHERE e.salary > 100 -- top\n    AND e.tag = 'ok'";
    const tokens = tokenizeCode(code);
    expect(tokens.map((t) => t.value).join("")).toBe(code);
    expect(tokens.some((t) => t.type === "keyword" && t.value === "SELECT")).toBe(true);
    expect(tokens.some((t) => t.type === "string" && t.value === "'ok'")).toBe(true);
    expect(tokens.some((t) => t.type === "comment" && t.value === "-- top")).toBe(true);
  });
});

describe("student exam data", () => {
  it("never selects or serialises correct answers", async () => {
    const { getExamData } = await import("@/lib/exam-cache");
    const data = await getExamData("d1", "AI_ENG");
    const json = JSON.stringify(data);
    expect(json).not.toMatch(/correct_?option_?id/i);
    expect(hoisted.selects.join(",")).not.toMatch(/correct_option_id|\*/);
    expect(data.domainId).toBe("AI_ENG");
    expect(data.questions).toHaveLength(1);
    expect(data.questions[0].options).toHaveLength(2);
  });
});
