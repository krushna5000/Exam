"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, CalendarX2, Loader2 } from "lucide-react";
import { api } from "@/lib/client-api";
import { formatIST } from "@/lib/time";
import { EXAM_BLOB_VERSION, findResumable, saveActive, saveBlob, type ExamBlob } from "@/lib/exam-storage";
import type { ExamData } from "@/lib/exam-cache";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Info = {
  studentId: string; studentName: string; serverNow: string;
  domain: { id: string; name: string };
  drive: {
    id: string; name: string; domainId: string; domainName: string;
    scheduledStart: string; durationMinutes: number; loginWindowMinutes: number;
  };
  attempt: null | { id: string; status: string };
};

const fmt = (ms: number) => {
  const s = Math.ceil(ms / 1000), p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};

export default function ExamHome() {
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [resume, setResume] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Info>("/api/student/exam", "GET").then((r) => {
      if (!r.ok) return setError(r.message);
      if (r.data.attempt && r.data.attempt.status !== "in_progress") return router.replace("/exam/submitted");
      setOffset(Date.parse(r.data.serverNow) - Date.now());
      setResume(!!findResumable(r.data.studentId));
      setInfo(r.data);
    });
  }, [router]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  async function start() {
    if (!info) return;
    if (typeof document !== "undefined" && document.fullscreenEnabled && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    setBusy(true); setError("");
    const r = await api<{
      attempt: { id: string; startedAt: string; deadline: string }; serverNow: string;
      drive: { id: string; name: string; domainId: string; domainName: string };
      student: { id: string; fullName: string }; exam: ExamData;
    }>("/api/student/exam/start", "POST", { driveId: info.drive.id });
    if (!r.ok) { setBusy(false); return setError(r.message); }

    const d = r.data;
    const blob: ExamBlob = {
      v: EXAM_BLOB_VERSION, attemptId: d.attempt.id, driveId: d.drive.id,
      domainId: d.drive.domainId, domainName: d.drive.domainName,
      studentId: d.student.id, studentName: d.student.fullName, driveName: d.drive.name,
      startedAt: d.attempt.startedAt, deadline: d.attempt.deadline,
      serverOffsetMs: Date.parse(d.serverNow) - Date.now(), exam: d.exam,
      answers: {}, currentQuestionId: d.exam.questions[0]?.id ?? "", legendOpen: true,
      logs: [{ eventType: "exam_started", description: "Examination started", timestamp: d.serverNow }],
      pendingSubmission: null,
    };
    saveBlob(blob);
    saveActive({ attemptId: blob.attemptId, studentId: blob.studentId });
    router.push("/exam/attempt");
  }

  if (error && !info) {
    return (
      <Card className="mx-auto w-full max-w-xl rounded-xl">
        <CardContent className="p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-zinc-50 text-muted-foreground">
              <CalendarX2 className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-semibold tracking-tight text-foreground">No active or upcoming examination</h1>
              <p className="text-sm text-muted-foreground">{error}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!info) {
    return (
      <div className="mx-auto flex w-full max-w-xl items-center justify-center py-16 text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        <span>Loading examination details…</span>
      </div>
    );
  }

  const untilStart = new Date(info.drive.scheduledStart).getTime() - (now + offset);
  const { drive } = info;

  return (
    <Card className="mx-auto w-full max-w-xl rounded-xl">
      <CardContent className="p-6 sm:p-8">
        <div className="space-y-3">
          <Badge variant="outline" className="uppercase tracking-wider text-muted-foreground">
            {drive.domainName}
          </Badge>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{drive.name}</h1>
            <p className="text-sm text-muted-foreground">Welcome, {info.studentName}</p>
          </div>
        </div>

        <dl className="my-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Domain</dt>
            <dd className="mt-1 text-sm font-semibold text-foreground">{drive.domainName}</dd>
          </div>
          <div className="rounded-lg border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Starts</dt>
            <dd className="mt-1 text-sm font-semibold text-foreground tabular-nums">{formatIST(drive.scheduledStart, "dd MMM, hh:mm a")} IST</dd>
          </div>
          <div className="rounded-lg border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Duration</dt>
            <dd className="mt-1 text-sm font-semibold text-foreground tabular-nums">{drive.durationMinutes} min</dd>
          </div>
          <div className="rounded-lg border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Login window</dt>
            <dd className="mt-1 text-sm font-semibold text-foreground tabular-nums">{drive.loginWindowMinutes} min</dd>
          </div>
        </dl>

        <hr className="my-6 border-border" />

        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Exam Instructions</h2>
          <ol className="list-inside list-decimal space-y-2 text-sm leading-relaxed text-muted-foreground">
            <li>The timer is controlled by the server and keeps running if you refresh.</li>
            <li>Answers are saved in this browser and sent only when you submit.</li>
            <li>Fullscreen mode is required; tab switches, window focus loss, and blocked shortcuts are recorded.</li>
            <li>Do not clear browser data during the examination.</li>
            <li>The test submits automatically when time ends.</li>
          </ol>
        </div>

        {error && (
          <Alert variant="destructive" className="mt-5 text-xs">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </Alert>
        )}

        <div className="mt-7">
          {resume ? (
            <Button
              type="button"
              size="lg"
              className="w-full"
              onClick={() => {
                if (typeof document !== "undefined" && document.fullscreenEnabled && !document.fullscreenElement) {
                  document.documentElement.requestFullscreen?.().catch(() => {});
                }
                router.push("/exam/attempt");
              }}
            >
              <span>Resume Exam</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button type="button" size="lg" className="w-full" disabled={busy || untilStart > 0} onClick={start}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span className="tabular-nums">
                {untilStart > 0 ? `Starts in ${fmt(untilStart)}` : busy ? "Starting…" : "Start Exam"}
              </span>
              {untilStart <= 0 && !busy && <ArrowRight className="h-4 w-4" />}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
