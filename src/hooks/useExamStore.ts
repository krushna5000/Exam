import { useCallback, useEffect, useRef, useState } from "react";
import { saveBlob, type ClientLog, type ExamBlob } from "@/lib/exam-storage";

const MAX_LOGS = 5000;

function pushLog(b: ExamBlob, eventType: string, description: string, extra: Partial<ClientLog> = {}): ClientLog[] {
  const logs = [...b.logs, { eventType, description, timestamp: new Date(Date.now() + b.serverOffsetMs).toISOString(), ...extra }];
  if (logs.length > MAX_LOGS) {
    const i = logs.findIndex((l) => l.eventType === "question_viewed");
    logs.splice(i >= 0 ? i : 0, 1);
  }
  return logs;
}

/**
 * Exam state. Every change updates React state AND localStorage synchronously; there are no network calls.
 * Once a submission is pending the state is read-only.
 */
export function useExamStore(initial: ExamBlob) {
  const ref = useRef(initial);
  const [blob, setBlob] = useState(initial);
  const [storageOk, setStorageOk] = useState(true);

  const commit = useCallback((fn: (b: ExamBlob) => ExamBlob, force = false) => {
    if (ref.current.pendingSubmission && !force) return;
    const next = fn(ref.current);
    ref.current = next;
    setBlob(next);
    setStorageOk(saveBlob(next));
  }, []);

  const select = (questionId: string, optionId: string) =>
    commit((b) => {
      const prev = b.answers[questionId];
      if (prev === optionId) return b;
      const logs = pushLog(b, prev ? "answer_changed" : "answer_selected", prev ? "Answer changed" : "Answer selected", {
        questionId,
      });
      return { ...b, answers: { ...b.answers, [questionId]: optionId }, logs };
    });

  const clear = (questionId: string) =>
    commit((b) => {
      if (!b.answers[questionId]) return b;
      const { [questionId]: _, ...answers } = b.answers;
      return { ...b, answers, logs: pushLog(b, "answer_cleared", "Answer cleared", { questionId }) };
    });

  const goto = (questionId: string) =>
    commit((b) => ({ ...b, currentQuestionId: questionId }));

  const toggleLegend = () => commit((b) => ({ ...b, legendOpen: !b.legendOpen }));

  const addLog = useCallback(
    (eventType: string, description: string, extra: Partial<ClientLog> = {}) =>
      commit((b) => ({
        ...b,
        logs: pushLog(b, eventType, description, {
          ...(b.currentQuestionId ? { questionId: b.currentQuestionId } : {}),
          ...extra,
        }),
      })),
    [commit]
  );

  const setPending = (p: ExamBlob["pendingSubmission"]) => commit((b) => ({ ...b, pendingSubmission: p }), true);

  // question_viewed: debounced, skips repeats of the same question
  const lastViewed = useRef<string>("");
  const qid = blob.currentQuestionId;
  useEffect(() => {
    if (!qid || qid === lastViewed.current) return;
    const t = setTimeout(() => {
      lastViewed.current = qid;
      commit((b) => ({ ...b, logs: pushLog(b, "question_viewed", "Question viewed", { questionId: qid }) }));
    }, 300);
    return () => clearTimeout(t);
  }, [qid, commit]);

  return { blob, ref, storageOk, select, clear, goto, toggleLegend, addLog, setPending };
}
