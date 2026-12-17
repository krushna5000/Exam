import Link from "next/link";
import { Users } from "lucide-react";
import { getDrive, getDriveStats, listDriveStudents } from "@/lib/admin-data";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import DriveHeader from "@/components/admin/DriveHeader";
import RegisterStudentsForm from "@/components/admin/RegisterStudentsForm";
import StudentActions from "@/components/admin/StudentActions";

export default async function DriveStudents({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ domain?: string }>;
}) {
  const { id } = await params;
  const { domain: requestedDomain } = await searchParams;
  const [drive, stats] = await Promise.all([getDrive(id), getDriveStats(id)]);

  const activeDomain = drive.domains.some((d) => d.id === requestedDomain) ? requestedDomain : undefined;
  const students = await listDriveStudents(id, activeDomain);

  return (
    <div className="space-y-6">
      <DriveHeader drive={drive} />
      <RegisterStudentsForm driveId={id} driveDomains={drive.domains} />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/drives/${id}/students`}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors",
              !activeDomain
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <span>All domains</span>
            <span className="tabular-nums opacity-75">({stats.registered})</span>
          </Link>
          {stats.byDomain.map((d) => (
            <Link
              key={d.id}
              href={`/admin/drives/${id}/students?domain=${encodeURIComponent(d.id)}`}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors",
                activeDomain === d.id
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <span>{d.name}</span>
              <span className="tabular-nums opacity-75">({d.registered})</span>
            </Link>
          ))}
        </div>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Users className="h-4 w-4 text-muted-foreground" />
              <span>Registered students</span>
            </div>
            <Badge variant="secondary" className="rounded-md font-normal tabular-nums">{students.length} shown</Badge>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Roll no.</TableHead>
                <TableHead>Domain</TableHead>
                <TableHead>Access</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    No students registered{activeDomain ? ` for ${activeDomain}` : ""} yet.
                  </TableCell>
                </TableRow>
              )}
              {students.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium text-foreground">{s.full_name}</TableCell>
                  <TableCell className="text-muted-foreground">{s.email}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{s.roll_number}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="rounded-md font-normal">{s.domain}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={s.status === "active" ? "success" : "destructive"}>
                      {s.status === "active" ? "Active" : "Disabled"}
                    </Badge>
                  </TableCell>
                  <TableCell><StudentActions id={s.id} status={s.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
