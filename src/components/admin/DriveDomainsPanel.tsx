"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, AlertTriangle, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/client-api";
import type { DomainBreakdown } from "@/lib/admin-data";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function DriveDomainsPanel({
  driveId,
  breakdown,
  allDomains,
}: {
  driveId: string;
  breakdown: DomainBreakdown[];
  allDomains: { id: string; name: string }[];
}) {
  const router = useRouter();
  const attachedIds = new Set(breakdown.map((b) => b.id));
  const available = allDomains.filter((d) => !attachedIds.has(d.id));

  const [choice, setChoice] = useState(available[0]?.id ?? "__new__");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addDomain(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const body = choice === "__new__" ? { domainName: newName } : { domainId: choice };
    const r = await api(`/api/admin/drives/${driveId}/domains`, "POST", body);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setNewName("");
    router.refresh();
  }

  async function removeDomain(b: DomainBreakdown) {
    const msg = b.questionCount > 0
      ? `Remove ${b.name} (${b.id}) from this drive? This will also delete its ${b.questionCount} question(s).`
      : `Remove ${b.name} (${b.id}) from this drive?`;
    if (!confirm(msg)) return;
    setBusy(true); setError(null);
    const r = await api(`/api/admin/drives/${driveId}/domains?domainId=${encodeURIComponent(b.id)}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.message);
    router.refresh();
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col gap-3 border-b border-border sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Domains in this drive</CardTitle>
          <CardDescription>Per-domain paper readiness, participation, and domain management.</CardDescription>
        </div>
        <form onSubmit={addDomain} className="flex flex-wrap items-center gap-2">
          <Select
            className="w-52"
            value={choice}
            onChange={(e) => { setChoice(e.target.value); setError(null); }}
          >
            {available.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.id})</option>)}
            <option value="__new__">+ Add new domain…</option>
          </Select>
          {choice === "__new__" && (
            <Input
              className="w-52"
              placeholder="New domain name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
          )}
          <Button type="submit" size="sm" disabled={busy}>
            <Plus className="h-3.5 w-3.5" />
            <span>Add domain</span>
          </Button>
        </form>
      </CardHeader>

      {error && (
        <div className="border-b border-border px-5 py-3">
          <Alert variant="destructive" className="text-xs">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </Alert>
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Domain</TableHead>
            <TableHead className="text-right">Students</TableHead>
            <TableHead className="text-right">Questions</TableHead>
            <TableHead className="text-right">Max marks</TableHead>
            <TableHead className="text-right">Started</TableHead>
            <TableHead className="text-right">Submitted</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {breakdown.map((b) => {
            const warnings: string[] = [];
            if (b.questionCount === 0) warnings.push("No questions");
            if (b.registered === 0) warnings.push("No students");
            return (
              <TableRow key={b.id}>
                <TableCell>
                  <div className="font-medium text-foreground">{b.name}</div>
                  <div className="font-mono text-xs text-muted-foreground">{b.id}</div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{b.registered}</TableCell>
                <TableCell className="text-right tabular-nums">{b.questionCount}</TableCell>
                <TableCell className="text-right tabular-nums">{b.maxMarks}</TableCell>
                <TableCell className="text-right tabular-nums">{b.started}</TableCell>
                <TableCell className="text-right tabular-nums">{b.submitted}</TableCell>
                <TableCell>
                  {warnings.length > 0 ? (
                    <Badge variant="warning">
                      <AlertTriangle className="h-3 w-3" />
                      <span>{warnings.join(" · ")}</span>
                    </Badge>
                  ) : (
                    <Badge variant="success">Ready</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={busy}
                    onClick={() => removeDomain(b)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
