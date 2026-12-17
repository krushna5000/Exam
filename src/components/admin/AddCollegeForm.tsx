"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { api } from "@/lib/client-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function AddCollegeForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const r = await api("/api/admin/colleges", "POST", { name });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setName(""); router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <div className="w-full sm:w-80">
        <Input placeholder="Enter college name (e.g. IIT Madras)" value={name} onChange={(e) => setName(e.target.value)} required />
        {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
      </div>
      <Button type="submit" disabled={busy} className="shrink-0">
        <Plus className="h-4 w-4" />
        <span>{busy ? "Adding…" : "Add college"}</span>
      </Button>
    </form>
  );
}
