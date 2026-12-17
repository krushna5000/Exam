import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { ApiError } from "@/lib/errors";
import { getAttemptDetail } from "@/lib/attempt-data";
import { formatIST } from "@/lib/time";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import AttemptTabs from "@/components/admin/AttemptTabs";

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const parsed = z.string().uuid().safeParse((await params).id);
  if (!parsed.success) notFound();
  const a = await getAttemptDetail(parsed.data!).catch((e) => { if (e instanceof ApiError && e.status === 404) notFound(); throw e; });

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href={`/admin/drives/${a.driveId}/leaderboard`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Leaderboard</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{a.student.name}</h1>
          <Badge variant="outline" className="rounded-md font-normal">{a.domainName} ({a.domainId})</Badge>
        </div>
        <p className="text-sm text-muted-foreground">{a.student.roll} · {a.student.email} · {a.driveName}</p>
      </div>

      <Card>
        <CardContent className="grid gap-4 p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Status</dt>
            <dd className="mt-1.5">
              <Badge variant={a.status === "submitted" ? "success" : a.status === "timed_out" ? "warning" : "info"}>
                {a.status}
              </Badge>
            </dd>
          </div>
          <div className="rounded-md border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Started</dt>
            <dd className="mt-1.5 font-medium tabular-nums">{formatIST(a.startedAt)}</dd>
          </div>
          <div className="rounded-md border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Submitted</dt>
            <dd className="mt-1.5 font-medium tabular-nums">{a.submittedAt ? formatIST(a.submittedAt) : "—"}</dd>
          </div>
          <div className="rounded-md border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Total Score</dt>
            <dd className="mt-1.5 text-lg font-semibold tabular-nums">{a.totalScore ?? "—"}</dd>
          </div>
        </CardContent>
      </Card>

      <AttemptTabs attemptId={a.id} />
    </div>
  );
}
