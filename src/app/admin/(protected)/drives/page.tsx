import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { unwrap } from "@/lib/errors";
import { listDomains, listDrives, type When } from "@/lib/admin-data";
import { formatIST } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import StatusBadge from "@/components/admin/StatusBadge";
import CreateDriveForm from "@/components/admin/CreateDriveForm";
import DriveActions from "@/components/admin/DriveActions";

const filters: [string, When | undefined][] = [["All", undefined], ["Upcoming", "upcoming"], ["Ongoing", "ongoing"], ["Previous", "previous"]];

export default async function DrivesPage({ searchParams }: { searchParams: Promise<{ when?: string }> }) {
  const { when } = await searchParams;
  const active = filters.find(([, w]) => w === when)?.[1];
  const [drives, colleges, domains] = await Promise.all([
    listDrives(active),
    createAdminClient().from("colleges").select("id,name").order("name").then((r) => unwrap(r) as { id: string; name: string }[]),
    listDomains(),
  ]);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Recruitment drives</h1>
        <p className="mt-1 text-sm text-muted-foreground">Schedule campus assessment drives across multiple domains and monitor active cohorts.</p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <CardTitle>Create a drive</CardTitle>
          <span className="text-xs text-muted-foreground">All times in IST (UTC+5:30)</span>
        </CardHeader>
        <CardContent>
          <CreateDriveForm colleges={colleges} domains={domains} />
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {filters.map(([label, w]) => (
              <Link
                key={label}
                href={w ? `/admin/drives?when=${w}` : "/admin/drives"}
                className={cn(
                  "inline-flex h-8 items-center rounded-full px-3.5 text-xs font-medium transition-colors",
                  w === active
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                {label}
              </Link>
            ))}
          </div>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            Showing {drives.length} {drives.length === 1 ? "drive" : "drives"}
          </span>
        </div>

        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Drive</TableHead>
                <TableHead>Domains</TableHead>
                <TableHead>College</TableHead>
                <TableHead>Start (IST)</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead className="text-right">Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drives.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">No drives found.</TableCell>
                </TableRow>
              )}
              {drives.map((d) => (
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
                  <TableCell className="text-muted-foreground tabular-nums">{formatIST(d.scheduled_start, "dd MMM yyyy, hh:mm a")}</TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{d.duration_minutes} min</TableCell>
                  <TableCell className="text-right tabular-nums">{d.registered}</TableCell>
                  <TableCell className="text-right"><StatusBadge status={d.status} /></TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end">
                      <DriveActions
                        drive={d}
                        scheduledStartLocal={formatIST(d.scheduled_start, "yyyy-MM-dd'T'HH:mm")}
                        colleges={colleges}
                        domains={domains}
                        compact
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </section>
  );
}
