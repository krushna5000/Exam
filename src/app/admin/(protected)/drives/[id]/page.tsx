import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, unwrap } from "@/lib/errors";
import { getDrive, getDriveStats, listDomains } from "@/lib/admin-data";
import { formatIST } from "@/lib/time";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import DriveHeader from "@/components/admin/DriveHeader";
import DriveDomainsPanel from "@/components/admin/DriveDomainsPanel";
import CreateDriveForm from "@/components/admin/CreateDriveForm";

export default async function DriveDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const drive = await getDrive(id).catch((e) => { if (e instanceof ApiError && e.status === 404) notFound(); throw e; });
  const [stats, colleges, domains] = await Promise.all([
    getDriveStats(id),
    createAdminClient().from("colleges").select("id,name").order("name").then((r) => unwrap(r) as { id: string; name: string }[]),
    listDomains(),
  ]);

  const cards: [string, number][] = [
    ["Registered", stats.registered], ["Started", stats.started], ["Submitted", stats.submitted],
    ["Pending", stats.pending], ["Completed attempts", stats.completed],
  ];

  return (
    <div className="space-y-6">
      <DriveHeader drive={drive} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map(([l, n]) => (
          <Card key={l}>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{l}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{n}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="grid gap-4 p-5 text-sm sm:grid-cols-3">
          <div className="rounded-md border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Starts</dt>
            <dd className="mt-1 font-medium text-foreground tabular-nums">{formatIST(drive.scheduled_start, "dd MMM yyyy, hh:mm a")} IST</dd>
          </div>
          <div className="rounded-md border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Duration</dt>
            <dd className="mt-1 font-medium text-foreground tabular-nums">{drive.duration_minutes} minutes</dd>
          </div>
          <div className="rounded-md border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs font-medium text-muted-foreground">Login window</dt>
            <dd className="mt-1 font-medium text-foreground tabular-nums">{drive.login_window_minutes} minutes</dd>
          </div>
        </CardContent>
      </Card>

      <DriveDomainsPanel driveId={drive.id} breakdown={stats.byDomain} allDomains={domains} />

      <Card>
        <CardHeader>
          <CardTitle>Edit drive</CardTitle>
          <CardDescription>Update schedule, duration, college, or included domains.</CardDescription>
        </CardHeader>
        <CardContent>
          <CreateDriveForm
            colleges={colleges}
            domains={domains}
            initial={{
              id: drive.id,
              name: drive.name,
              college_id: drive.college_id,
              domainIds: drive.domains.map((d) => d.id),
              scheduledStartLocal: formatIST(drive.scheduled_start, "yyyy-MM-dd'T'HH:mm"),
              duration_minutes: drive.duration_minutes,
              login_window_minutes: drive.login_window_minutes,
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
