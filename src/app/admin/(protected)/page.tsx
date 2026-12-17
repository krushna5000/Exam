import Link from "next/link";
import { CalendarClock, CheckCircle2, PlayCircle, ArrowRight } from "lucide-react";
import { listDrives } from "@/lib/admin-data";
import { formatIST } from "@/lib/time";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import StatusBadge from "@/components/admin/StatusBadge";

export default async function AdminDashboard() {
  const drives = await listDrives();
  const count = (s: string) => drives.filter((d) => d.status === s).length;
  const current = drives.filter((d) => d.status !== "completed").reverse();

  const summary = [
    { label: "Upcoming drives", value: count("scheduled"), icon: CalendarClock },
    { label: "Ongoing drives", value: count("active"), icon: PlayCircle },
    { label: "Previous drives", value: count("completed"), icon: CheckCircle2 },
  ];

  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">Overview of scheduled, active, and completed placement drives.</p>
        </div>
        <Link
          href="/admin/drives"
          className="inline-flex h-9 items-center gap-1.5 self-start rounded-md border border-input bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
        >
          <span>Manage all drives</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {summary.map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-zinc-50 text-muted-foreground">
                <Icon className="h-4 w-4" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="text-sm font-semibold text-foreground">Ongoing and upcoming drives</h2>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">{current.length} scheduled</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Drive</TableHead>
              <TableHead>Domains</TableHead>
              <TableHead>College</TableHead>
              <TableHead>Start (IST)</TableHead>
              <TableHead className="text-right">Students</TableHead>
              <TableHead className="text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {current.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Nothing scheduled.</TableCell>
              </TableRow>
            )}
            {current.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="font-medium">
                  <Link className="text-foreground underline-offset-4 hover:underline" href={`/admin/drives/${d.id}`}>
                    {d.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {d.domains.map((dom) => (
                      <Badge key={dom.id} variant="outline" className="rounded-md font-normal">{dom.name}</Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{d.college}</TableCell>
                <TableCell className="text-muted-foreground tabular-nums">{formatIST(d.scheduled_start, "dd MMM, hh:mm a")}</TableCell>
                <TableCell className="text-right tabular-nums">{d.registered}</TableCell>
                <TableCell className="text-right"><StatusBadge status={d.status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </section>
  );
}
