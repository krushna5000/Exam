"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Download, Trophy } from "lucide-react";
import { api } from "@/lib/client-api";
import type { DomainSummary } from "@/lib/admin-data";
import { useLeaderboardRealtime } from "@/hooks/useLeaderboardRealtime";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type Data = {
  domainId: string | null;
  maxMarks: number | null;
  domains: { id: string; name: string; maxMarks: number }[];
  rows: {
    rank: number; attemptId: string; studentName: string;
    domainId: string; domainName: string; total: number; maxMarks: number;
  }[];
  stats: { registered: number; started: number; submitted: number; pending: number; completed: number };
};

export default function LeaderboardView({ driveId, domains }: { driveId: string; domains: DomainSummary[] }) {
  const [selectedDomain, setSelectedDomain] = useState<string>(domains[0]?.id ?? "all");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [top, setTop] = useState(10);

  const load = useCallback(async () => {
    const q = selectedDomain === "all" ? "all" : encodeURIComponent(selectedDomain);
    const r = await api<Data>(`/api/admin/results/${driveId}?domainId=${q}`, "GET");
    if (r.ok) { setData(r.data); setError(""); } else setError(r.message);
  }, [driveId, selectedDomain]);

  const live = useLeaderboardRealtime(driveId, load);

  if (!data) return <p className={`text-sm ${error ? "text-red-600" : "text-muted-foreground"}`}>{error || "Loading…"}</p>;

  const s = data.stats;
  const stats: [string, number][] = [
    ["Registered", s.registered], ["Started", s.started], ["Submitted", s.submitted], ["Pending", s.pending], ["Completed", s.completed],
  ];
  const isAll = selectedDomain === "all";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {stats.map(([l, n]) => (
          <Card key={l}>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{l}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{n}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Select
            aria-label="Filter leaderboard by domain"
            className="w-60"
            value={selectedDomain}
            onChange={(e) => setSelectedDomain(e.target.value)}
          >
            {data.domains.map((d) => (
              <option key={d.id} value={d.id}>{d.name} ({d.id})</option>
            ))}
            <option value="all">All domains (ranked per domain)</option>
          </Select>

          <Badge variant={live ? "success" : "warning"}>
            <span className={cn("h-1.5 w-1.5 rounded-full", live ? "bg-emerald-600" : "bg-amber-600")} />
            {live ? "Live updates active" : "Reconnecting live updates…"}
          </Badge>
          {error && <span className="text-xs text-red-600">{error}</span>}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {isAll ? "Top per domain" : "Top"}
          </span>
          <Input
            type="number"
            min={1}
            max={10000}
            value={top}
            onChange={(e) => setTop(Number(e.target.value))}
            className="w-20 tabular-nums"
          />
          <a
            href={`/api/admin/export/${driveId}?top=${top}&domainId=${encodeURIComponent(selectedDomain)}`}
            className={buttonVariants({ variant: "default" })}
            aria-disabled={!(top >= 1)}
          >
            <Download className="h-4 w-4" />
            <span>Download Excel</span>
          </a>
        </div>
      </div>

      {data.rows.length === 0 ? (
        <Card className="p-10 text-center">
          <Trophy className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <p className="mt-2 text-sm text-muted-foreground">No submissions yet</p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {isAll && <TableHead>Domain</TableHead>}
                <TableHead className="w-28">{isAll ? "Rank in domain" : "Rank"}</TableHead>
                <TableHead>Student</TableHead>
                <TableHead className="text-right">
                  Total{!isAll && data.maxMarks !== null ? ` (out of ${data.maxMarks})` : ""}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((r) => (
                <TableRow key={r.attemptId}>
                  {isAll && (
                    <TableCell>
                      <Badge variant="outline" className="rounded-md font-normal">{r.domainName}</Badge>
                    </TableCell>
                  )}
                  <TableCell className="font-medium tabular-nums">#{r.rank}</TableCell>
                  <TableCell>
                    <Link href={`/admin/attempts/${r.attemptId}`} className="font-medium text-foreground underline-offset-4 hover:underline">
                      {r.studentName}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {r.total} <span className="font-normal text-muted-foreground">/ {r.maxMarks}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
