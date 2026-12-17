"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { api } from "@/lib/client-api";
import { Button } from "@/components/ui/button";

export default function StudentActions({ id, status }: { id: string; status: "active" | "disabled" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function toggle() {
    setBusy(true); setMsg(null);
    const r = await api(`/api/admin/students/${id}`, "PATCH", { status: status === "active" ? "disabled" : "active" });
    setBusy(false);
    if (!r.ok) return setMsg(r.message);
    router.refresh();
  }

  async function reset() {
    if (!confirm("Generate a new password for this student?")) return;
    setBusy(true); setMsg(null);
    const r = await api<{ password: string }>(`/api/admin/students/${id}`, "PATCH", { resetPassword: true });
    setBusy(false);
    setMsg(r.ok ? `New password: ${r.data.password}` : r.message);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={toggle}>
        {status === "active" ? "Disable" : "Enable"}
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={reset}>
        <KeyRound className="h-3.5 w-3.5" />
        <span>Reset password</span>
      </Button>
      {msg && (
        <span className="rounded border border-border bg-zinc-50 px-2 py-0.5 font-mono text-xs text-foreground">
          {msg}
        </span>
      )}
    </div>
  );
}
