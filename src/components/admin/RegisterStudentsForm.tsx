"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, AlertTriangle, Download, UserPlus } from "lucide-react";
import { api } from "@/lib/client-api";
import type { DomainSummary } from "@/lib/admin-data";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Result = { email: string; status: "created" | "existing" | "error"; password?: string; error?: string };

export default function RegisterStudentsForm({
  driveId, driveDomains,
}: {
  driveId: string;
  driveDomains: DomainSummary[];
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setResults([]);
    const rows = text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const [fullName, email, rollNumber, domain] = l.split(",").map((x) => x.trim());
      return { fullName, email, rollNumber, domain };
    });
    if (rows.some((r) => !r.fullName || !r.email || !r.rollNumber || !r.domain)) {
      return setError("Each line must be: name, email, roll number, domain (id or exact name)");
    }
    setNames(Object.fromEntries(rows.map((r) => [r.email.toLowerCase(), r.fullName])));
    setBusy(true);
    const all: Result[] = [];
    let hadTopError = false;
    for (let i = 0; i < rows.length; i += 25) {           // chunks keep serverless calls short
      const r = await api<{ results: Result[] }>("/api/admin/students", "POST", {
        driveId, students: rows.slice(i, i + 25),
      });
      if (!r.ok) { setError(r.message); hadTopError = true; break; }
      all.push(...r.data.results);
      setResults([...all]);
    }
    setBusy(false);
    if (!hadTopError) setText("");
    router.refresh();
  }

  function downloadCsv() {
    const lines = ["name,email,password", ...results.filter((r) => r.password)
      .map((r) => `"${names[r.email] ?? ""}",${r.email},${r.password}`)];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = "student-credentials.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  const created = results.filter((r) => r.password);
  const sampleDomain = driveDomains[0]?.id ?? "AI_ENG";

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Register students</CardTitle>
          <CardDescription>
            Paste one student per line as <code>name, email, roll number, domain</code> (domain id or exact domain name).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>Drive domains:</span>
              {driveDomains.map((d) => (
                <Badge key={d.id} variant="outline" className="rounded-md font-normal">
                  {d.name} (<span className="font-mono">{d.id}</span>)
                </Badge>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-students">Student list</Label>
              <Textarea
                id="reg-students"
                className="min-h-[128px] font-mono text-xs"
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
                placeholder={`Asha Rao, asha@example.com, 21CS001, ${sampleDomain}\nVikram Shah, vikram@example.com, 21CS002, ${driveDomains[1]?.id ?? sampleDomain}`}
              />
            </div>

            {error && (
              <Alert variant="destructive" className="text-xs">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </Alert>
            )}

            <div className="flex items-center justify-end">
              <Button type="submit" disabled={busy}>
                <UserPlus className="h-4 w-4" />
                <span>{busy ? "Registering…" : "Register students"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {results.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-amber-50/70 px-5 py-3">
            <div className="flex items-center gap-2 text-sm text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Passwords are shown only once. Download them now.</span>
            </div>
            {created.length > 0 && (
              <Button type="button" size="sm" onClick={downloadCsv}>
                <Download className="h-3.5 w-3.5" />
                <span>Download credentials (CSV)</span>
              </Button>
            )}
          </div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Email</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Password</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {results.map((r) => (
                <TableRow key={r.email}>
                  <TableCell className="font-medium">{r.email}</TableCell>
                  <TableCell>
                    {r.status === "error" ? (
                      <span className="text-red-600">{r.error}</span>
                    ) : r.status === "existing" ? (
                      <Badge variant="outline">Existing account added to drive</Badge>
                    ) : (
                      <Badge variant="success">Created</Badge>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{r.password ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
