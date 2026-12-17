import { Building2 } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { unwrap } from "@/lib/errors";
import { formatIST } from "@/lib/time";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import AddCollegeForm from "@/components/admin/AddCollegeForm";

export default async function CollegesPage() {
  const colleges = unwrap(await createAdminClient().from("colleges").select("id,name,created_at").order("name")) as
    { id: string; name: string; created_at: string }[];

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Colleges</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage partner institutions available for recruitment drives.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add a college</CardTitle>
          <CardDescription>Register a new college before scheduling a drive for its students.</CardDescription>
        </CardHeader>
        <CardContent>
          <AddCollegeForm />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            <span>Registered colleges</span>
          </div>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">{colleges.length} total</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Name</TableHead>
              <TableHead className="text-right">Added</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {colleges.length === 0 && (
              <TableRow>
                <TableCell colSpan={2} className="py-8 text-center text-muted-foreground">No colleges yet.</TableCell>
              </TableRow>
            )}
            {colleges.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium text-foreground">{c.name}</TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">{formatIST(c.created_at, "dd MMM yyyy")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </section>
  );
}
