"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, FileText, Loader2 } from "lucide-react";
import { api } from "@/lib/client-api";
import type { ExamData } from "@/lib/exam-cache";
import { clearTestStorage, EXAM_BLOB_VERSION, saveActive, saveBlob, type ExamBlob } from "@/lib/exam-storage";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type DomainItem = {
  id: string;
  name: string;
  questionCount: number;
  driveId: string | null;
  driveName: string | null;
};

export default function TestDomainsPage() {
  const router = useRouter();
  const [domains, setDomains] = useState<DomainItem[] | null>(null);
  const [error, setError] = useState("");
  const [startingId, setStartingId] = useState<string | null>(null);

  useEffect(() => {
    api<{ domains: DomainItem[] }>("/api/test/domains", "GET").then((r) => {
      if (!r.ok) return setError(r.message);
      setDomains(r.data.domains);
    });
  }, []);

  async function startDomain(domainId: string) {
    if (typeof document !== "undefined" && document.fullscreenEnabled && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    setStartingId(domainId);
    setError("");
    const r = await api<{
      testId: string;
      serverNow: string;
      drive: { id: string; name: string; domainId: string; domainName: string };
      tester: { id: string; email: string };
      exam: ExamData;
    }>("/api/test/start", "POST", { domainId });
    if (!r.ok) {
      setStartingId(null);
      return setError(r.message);
    }

    const d = r.data;
    clearTestStorage();
    const blob: ExamBlob = {
      v: EXAM_BLOB_VERSION,
      attemptId: d.testId,
      driveId: d.drive.id,
      domainId: d.drive.domainId,
      domainName: d.drive.domainName,
      studentId: d.tester.id,
      studentName: d.tester.email || "Admin Test",
      driveName: `${d.drive.name} (${d.drive.domainName})`,
      startedAt: d.serverNow,
      deadline: new Date(Date.now() + 365 * 86_400_000).toISOString(),
      serverOffsetMs: Date.parse(d.serverNow) - Date.now(),
      exam: d.exam,
      answers: {},
      currentQuestionId: d.exam.questions[0]?.id ?? "",
      legendOpen: true,
      logs: [{ eventType: "exam_started", description: "Test session started", timestamp: d.serverNow }],
      pendingSubmission: null,
      isTest: true,
    };
    saveBlob(blob);
    saveActive({ attemptId: blob.attemptId, studentId: blob.studentId }, true);
    router.push("/test/attempt");
  }

  if (!domains && !error) {
    return (
      <div className="mx-auto flex w-full max-w-2xl items-center justify-center py-16 text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        <span>Loading domains…</span>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Test a Domain Paper</h1>
          <Badge variant="outline" className="font-normal">Admin Only</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Select a domain to open its latest paper in full exam mode without saving results to the database.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {(domains ?? []).map((dom) => {
          const ready = dom.questionCount > 0;
          const busy = startingId === dom.id;
          return (
            <Card key={dom.id} className="rounded-xl">
              <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold tracking-tight text-foreground">{dom.name}</h2>
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {ready ? `${dom.questionCount} questions` : "No paper uploaded yet"}
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={!ready || startingId !== null}
                  onClick={() => startDomain(dom.id)}
                  className="w-full justify-between"
                >
                  <span>{busy ? "Opening paper…" : "Start Test"}</span>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
