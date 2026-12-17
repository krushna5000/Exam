"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/client-api";
import { Button } from "@/components/ui/button";

export default function DeleteButton({ url, confirmText }: { url: string; confirmText: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function del() {
    if (!confirm(confirmText)) return;
    setBusy(true); setErr(null);
    const r = await api(url, "DELETE");
    setBusy(false);
    if (!r.ok) return setErr(r.message);
    router.refresh();
  }
  return (
    <span className="inline-flex items-center gap-2">
      <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={del}>
        <Trash2 className="h-3.5 w-3.5" />
        <span>{busy ? "Deleting…" : "Delete"}</span>
      </Button>
      {err && <span className="text-xs text-red-600">{err}</span>}
    </span>
  );
}
