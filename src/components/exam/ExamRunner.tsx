"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Maximize2, ShieldAlert } from "lucide-react";
import { useExamStore } from "@/hooks/useExamStore";
import { useExamSecurity } from "@/hooks/useExamSecurity";
import { useExamTimer } from "@/hooks/useExamTimer";
import { clearTestStorage, markSubmitted, type ExamBlob } from "@/lib/exam-storage";
import { buildPayload, postSubmission } from "@/lib/submit-exam";
import { Button } from "@/components/ui/button";
import ExamHeader from "./ExamHeader";
import Sidebar from "./Sidebar";
import QuestionPanel from "./QuestionPanel";
import SubmitDialog from "./SubmitDialog";

const RETRY_DELAYS = [2000, 4000, 8000];

export default function ExamRunner({ initial, isTest = false }: { initial: ExamBlob; isTest?: boolean }) {
  const router = useRouter();
  const store = useExamStore(initial);
  const { blob } = store;
  const { remainingMs, expired } = useExamTimer(blob.deadline, blob.serverOffsetMs);
  const [drawer, setDrawer] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "retrying" | "fatal">("idle");
  const [fatal, setFatal] = useState("");
  const running = useRef(false);
  const wake = useRef<(() => void) | undefined>(undefined);

  const questions = blob.exam.questions;
  const pos = questions.findIndex((q) => q.id === blob.currentQuestionId);
  const question = pos >= 0 ? questions[pos] : questions[0];
  const number = pos >= 0 ? pos + 1 : 1;
  const pending = blob.pendingSubmission;

  const security = useExamSecurity({
    active: !pending,
    onEvent: store.addLog,
  });

  const move = (d: number) => {
    const next = questions[(pos >= 0 ? pos : 0) + d];
    if (next) store.goto(next.id);
  };

  const submit = (trigger: "manual" | "auto") => {
    if (store.ref.current.pendingSubmission) return;
    if (trigger === "auto") store.addLog("exam_timeout", "Examination time expired");
    const payload = buildPayload(store.ref.current, trigger);
    store.setPending({ submissionId: payload.submissionId, payload });
    setConfirming(false);
  };

  // Send (and retry) the pending submission. Same payload and submissionId every time.
  // In admin test mode, clear local test state only and never write to the database.
  useEffect(() => {
    if (!pending || running.current) return;
    running.current = true;
    if (isTest) {
      clearTestStorage(blob.attemptId);
      if (typeof document !== "undefined" && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      router.replace("/test/submitted");
      return;
    }
    (async () => {
      for (let i = 0; ; i++) {
        setState("sending");
        const r = await postSubmission(pending.payload);
        if (r.kind === "done") {
          markSubmitted(blob.attemptId);
          if (typeof document !== "undefined" && document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
          }
          router.replace("/exam/submitted");
          return;
        }
        if (r.kind === "fatal") { setFatal(r.message); setState("fatal"); running.current = false; return; }
        setState("retrying");
        await new Promise<void>((res) => { wake.current = res; setTimeout(res, RETRY_DELAYS[i] ?? 15000); });
      }
    })();
  }, [pending, blob.attemptId, isTest, router]);

  // Auto-submit at timeout (also covers loading an already-expired attempt). Disabled in test mode.
  useEffect(() => { if (!isTest && expired) submit("auto"); /* eslint-disable-next-line */ }, [expired, isTest]);

  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);

  const requireFullscreenOverlay =
    security.fullscreenSupported && !security.isFullscreen && !security.fullscreenBlocked && !pending;

  return (
    <div className="fixed inset-0 z-20 flex select-none flex-col bg-card print:hidden">
      <ExamHeader driveName={blob.driveName} studentName={blob.studentName} remainingMs={remainingMs}
        disabled={!!pending} isTest={isTest} onSubmit={() => setConfirming(true)} onMenu={() => setDrawer(true)} />
      {!store.storageOk && (
        <p className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
          Browser storage is unavailable. Your answers are kept in memory only: do not refresh or close this tab.
        </p>
      )}
      {security.notice && !pending && (
        <p className="border-b border-amber-200 bg-amber-50/90 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
          {security.notice}
        </p>
      )}
      {pending && (
        <div className="border-b border-blue-200 bg-blue-50 px-4 py-2 text-center text-sm">
          {state === "fatal" ? <span className="text-red-700">{fatal}</span>
            : state === "retrying" ? <>Submission failed, retrying… <button className="ml-2 font-medium underline" onClick={() => wake.current?.()}>Retry now</button></>
            : "Submitting your examination…"}
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <Sidebar blob={blob} open={drawer} onClose={() => setDrawer(false)} onGoto={store.goto}
          onToggleLegend={store.toggleLegend} />
        <main className="min-w-0 flex-1 overflow-y-auto px-4 py-6 md:px-10 md:py-10">
          {question ? (
            <QuestionPanel question={question} number={number} total={questions.length} selected={blob.answers[question.id]}
              hasPrev={number > 1} hasNext={number < questions.length}
              onSelect={(o) => store.select(question.id, o)} onClear={() => store.clear(question.id)}
              onPrev={() => move(-1)} onNext={() => move(1)} />
          ) : <p className="text-sm text-muted-foreground">This examination has no questions.</p>}
        </main>
      </div>
      {requireFullscreenOverlay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-zinc-50 text-foreground">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold tracking-tight text-foreground">Fullscreen mode required</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              This examination must be taken in fullscreen mode. Fullscreen exits and tab switches are recorded.
            </p>
            <Button type="button" className="mt-5 w-full" onClick={security.enterFullscreen}>
              <Maximize2 className="h-4 w-4" />
              <span>Enter Fullscreen</span>
            </Button>
          </div>
        </div>
      )}
      {confirming && <SubmitDialog exam={blob.exam} answers={blob.answers} onConfirm={() => submit("manual")} onCancel={() => setConfirming(false)} />}
    </div>
  );
}
