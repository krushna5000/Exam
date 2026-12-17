import type { ExamBlob, SubmitPayload } from "@/lib/exam-storage";

/** crypto.randomUUID only exists in secure contexts (https/localhost); fall back for plain-http LAN access. */
function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Built once per submission; the same payload and submissionId are reused on every retry. */
export function buildPayload(b: ExamBlob, trigger: "manual" | "auto"): SubmitPayload {
  const now = new Date(Date.now() + b.serverOffsetMs).toISOString();
  const last = trigger === "auto"
    ? { eventType: "exam_timeout", description: "Examination time expired", timestamp: now }
    : { eventType: "exam_submitted", description: "Student submitted the examination", timestamp: now };
  return {
    attemptId: b.attemptId, studentId: b.studentId, driveId: b.driveId,
    submissionId: uuid(), trigger,
    answers: Object.entries(b.answers).map(([questionId, optionId]) => ({ questionId, optionId })),
    logs: [...b.logs, last].slice(-5000),
    submittedAt: now,
  };
}

export type SubmitOutcome = { kind: "done" } | { kind: "retry" } | { kind: "fatal"; message: string };

export async function postSubmission(p: SubmitPayload): Promise<SubmitOutcome> {
  try {
    const res = await fetch("/api/student/exam/submit", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p),
    });
    if (res.ok) return { kind: "done" };
    if (res.status >= 500) return { kind: "retry" };
    const err = (await res.json().catch(() => ({})))?.error;
    // Already submitted (e.g. another tab): the exam is over either way.
    if (err?.code === "ALREADY_SUBMITTED") return { kind: "done" };
    return { kind: "fatal", message: err?.message ?? "Submission was rejected" };
  } catch {
    return { kind: "retry" };
  }
}
