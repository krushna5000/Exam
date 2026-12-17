"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Plus, X } from "lucide-react";
import { api } from "@/lib/client-api";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type DriveFormInitial = {
  id: string; name: string; college_id: string; domainIds: string[];
  scheduledStartLocal: string; duration_minutes: number; login_window_minutes: number;
};

export default function CreateDriveForm({
  colleges, domains, initial, onDone,
}: {
  colleges: { id: string; name: string }[];
  domains: { id: string; name: string }[];
  initial?: DriveFormInitial;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [f, setF] = useState({
    name: initial?.name ?? "",
    collegeId: initial?.college_id ?? "",
    scheduledStart: initial?.scheduledStartLocal ?? "",
    durationMinutes: String(initial?.duration_minutes ?? 60),
    loginWindowMinutes: String(initial?.login_window_minutes ?? 30),
  });
  const [selectedIds, setSelectedIds] = useState<string[]>(initial?.domainIds ?? []);
  const [newDomains, setNewDomains] = useState<string[]>([]);
  const [newDomainInput, setNewDomainInput] = useState("");
  const [showNewInput, setShowNewInput] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setSaved(false);
    setF({ ...f, [k]: e.target.value });
  };

  function toggleDomain(id: string) {
    setSaved(false);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function addNewDomain() {
    const trimmed = newDomainInput.trim();
    if (!trimmed) return;
    if (
      domains.some((d) => d.name.toLowerCase() === trimmed.toLowerCase()) ||
      newDomains.some((n) => n.toLowerCase() === trimmed.toLowerCase())
    ) {
      const match = domains.find((d) => d.name.toLowerCase() === trimmed.toLowerCase());
      if (match && !selectedIds.includes(match.id)) setSelectedIds((p) => [...p, match.id]);
      setNewDomainInput("");
      setShowNewInput(false);
      return;
    }
    setSaved(false);
    setNewDomains((prev) => [...prev, trimmed]);
    setNewDomainInput("");
    setShowNewInput(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const domainItems = [
      ...selectedIds.map((domainId) => ({ domainId })),
      ...newDomains.map((domainName) => ({ domainName })),
    ];
    if (domainItems.length === 0) {
      return setError("Select or add at least one domain.");
    }
    setBusy(true); setError(null); setSaved(false);
    const payload = {
      name: f.name,
      collegeId: f.collegeId,
      domains: domainItems,
      scheduledStart: f.scheduledStart,
      durationMinutes: f.durationMinutes,
      loginWindowMinutes: f.loginWindowMinutes,
    };
    const r = initial
      ? await api<{ drive: { id: string } }>(`/api/admin/drives/${initial.id}`, "PATCH", payload)
      : await api<{ drive: { id: string } }>("/api/admin/drives", "POST", payload);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    if (initial) {
      setSaved(true);
      setNewDomains([]);
      router.refresh();
      onDone?.();
    } else {
      router.push(`/admin/drives/${r.data.drive.id}`);
    }
  }

  if (colleges.length === 0) return <p className="text-sm text-muted-foreground">Add a college first to create a drive.</p>;

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor={`drive-name-${initial?.id ?? "new"}`}>Drive name</Label>
          <Input
            id={`drive-name-${initial?.id ?? "new"}`}
            placeholder="e.g. Autumn Campus Hiring 2025"
            value={f.name}
            onChange={set("name")}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`college-${initial?.id ?? "new"}`}>College</Label>
          <Select id={`college-${initial?.id ?? "new"}`} value={f.collegeId} onChange={set("collegeId")} required>
            <option value="">Select…</option>
            {colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`start-${initial?.id ?? "new"}`}>Start time (IST)</Label>
          <Input
            id={`start-${initial?.id ?? "new"}`}
            type="datetime-local"
            value={f.scheduledStart}
            onChange={set("scheduledStart")}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`duration-${initial?.id ?? "new"}`}>Duration (minutes)</Label>
          <Input
            id={`duration-${initial?.id ?? "new"}`}
            type="number"
            min={1}
            value={f.durationMinutes}
            onChange={set("durationMinutes")}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`window-${initial?.id ?? "new"}`}>Login window (minutes)</Label>
          <Input
            id={`window-${initial?.id ?? "new"}`}
            type="number"
            min={0}
            value={f.loginWindowMinutes}
            onChange={set("loginWindowMinutes")}
            required
          />
        </div>
      </div>

      <div className="space-y-2.5 rounded-lg border border-border bg-zinc-50/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Label>Domains in this drive (select at least one)</Label>
            <p className="mt-0.5 text-xs text-muted-foreground">Each domain gets its own independent question paper and ranking.</p>
          </div>
          {!showNewInput && (
            <Button type="button" variant="outline" size="sm" onClick={() => setShowNewInput(true)}>
              <Plus className="h-3.5 w-3.5" />
              <span>Add new domain</span>
            </Button>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {domains.map((d) => {
            const checked = selectedIds.includes(d.id);
            return (
              <label
                key={d.id}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm transition-colors",
                  checked ? "border-zinc-900 bg-card font-medium text-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDomain(d.id)}
                    className="h-4 w-4 rounded accent-zinc-900"
                  />
                  <span className="truncate">{d.name}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{d.id}</span>
              </label>
            );
          })}
        </div>

        {newDomains.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {newDomains.map((name) => (
              <Badge key={name} variant="info" className="gap-1.5">
                <span>New: {name}</span>
                <button
                  type="button"
                  onClick={() => setNewDomains((prev) => prev.filter((x) => x !== name))}
                  className="hover:text-foreground"
                  aria-label={`Remove ${name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}

        {showNewInput && (
          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
            <Input
              className="max-w-xs"
              placeholder="New domain name (e.g. Cloud Engineer Intern)"
              value={newDomainInput}
              onChange={(e) => setNewDomainInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addNewDomain(); } }}
            />
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" onClick={addNewDomain}>Add</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => { setShowNewInput(false); setNewDomainInput(""); }}>Cancel</Button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <Alert variant="destructive" className="text-xs">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      <div className="flex items-center justify-end gap-3 pt-1">
        {saved && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <Check className="h-3.5 w-3.5" /> Saved
          </span>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? (initial ? "Saving…" : "Creating…") : (initial ? "Save drive" : "Create drive")}
        </Button>
      </div>
    </form>
  );
}
