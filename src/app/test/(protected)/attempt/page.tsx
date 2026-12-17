"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { loadActive, loadBlob, type ExamBlob } from "@/lib/exam-storage";
import ExamRunner from "@/components/exam/ExamRunner";

export default function TestAttemptPage() {
  const router = useRouter();
  const [blob, setBlob] = useState<ExamBlob | null>(null);

  useEffect(() => {
    const active = loadActive(true);
    const b = active && loadBlob(active.attemptId, true);
    if (b) setBlob(b);
    else router.replace("/test");
  }, [router]);

  return blob ? (
    <ExamRunner initial={blob} isTest />
  ) : (
    <div className="mx-auto flex items-center justify-center py-16 text-sm text-muted-foreground">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      <span>Loading test paper…</span>
    </div>
  );
}
