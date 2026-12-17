"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, AlertTriangle, Loader2, Pencil, Trash2 } from "lucide-react";
import { api } from "@/lib/client-api";
import type { DriveRow } from "@/lib/admin-data";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import CreateDriveForm from "./CreateDriveForm";

type Option = { id: string; name: string };

export default function DriveActions({
  drive,
  scheduledStartLocal,
  colleges: initialColleges,
  domains: initialDomains,
  redirectAfterDelete,
  compact = false,
}: {
  drive: DriveRow;
  scheduledStartLocal: string;
  colleges?: Option[];
  domains?: Option[];
  redirectAfterDelete?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [colleges, setColleges] = useState<Option[] | undefined>(initialColleges);
  const [domains, setDomains] = useState<Option[] | undefined>(initialDomains);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [needsForce, setNeedsForce] = useState(false);

  async function openEdit() {
    setEditOpen(true);
    setMetaError(null);
    if (!colleges || !domains) {
      setLoadingMeta(true);
      const [cRes, dRes] = await Promise.all([
        colleges ? Promise.resolve(null) : api<{ colleges: Option[] }>("/api/admin/colleges", "GET"),
        domains ? Promise.resolve(null) : api<{ domains: Option[] }>("/api/admin/domains", "GET"),
      ]);
      setLoadingMeta(false);
      if (cRes && !cRes.ok) return setMetaError(cRes.message);
      if (dRes && !dRes.ok) return setMetaError(dRes.message);
      if (cRes?.ok) setColleges(cRes.data.colleges);
      if (dRes?.ok) setDomains(dRes.data.domains);
    }
  }

  function openDelete() {
    setDeleteError(null);
    setNeedsForce(false);
    setDeleteOpen(true);
  }

  async function confirmDelete(force: boolean) {
    setDeleting(true);
    setDeleteError(null);
    const url = force ? `/api/admin/drives/${drive.id}?force=true` : `/api/admin/drives/${drive.id}`;
    const r = await api<{ ok: boolean }>(url, "DELETE");
    setDeleting(false);
    if (!r.ok) {
      if (r.code === "DRIVE_HAS_ATTEMPTS") {
        setNeedsForce(true);
      }
      setDeleteError(r.message);
      return;
    }
    setDeleteOpen(false);
    if (redirectAfterDelete) {
      router.push(redirectAfterDelete);
    }
    router.refresh();
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={openEdit}>
          <Pencil className="h-3.5 w-3.5" />
          <span>{compact ? "Update" : "Update drive"}</span>
        </Button>
        <Button type="button" variant="destructive" size="sm" onClick={openDelete}>
          <Trash2 className="h-3.5 w-3.5" />
          <span>{compact ? "Delete" : "Delete drive"}</span>
        </Button>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Update drive</DialogTitle>
            <DialogDescription>Modify schedule, duration, college, or included domains for {drive.name}.</DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            {loadingMeta ? (
              <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span>Loading colleges and domains…</span>
              </div>
            ) : metaError ? (
              <Alert variant="destructive" className="text-xs">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{metaError}</span>
              </Alert>
            ) : colleges && domains ? (
              <CreateDriveForm
                key={`${drive.id}-${editOpen}`}
                colleges={colleges}
                domains={domains}
                initial={{
                  id: drive.id,
                  name: drive.name,
                  college_id: drive.college_id,
                  domainIds: drive.domains.map((d) => d.id),
                  scheduledStartLocal,
                  duration_minutes: drive.duration_minutes,
                  login_window_minutes: drive.login_window_minutes,
                }}
                onDone={() => setEditOpen(false)}
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete drive?</DialogTitle>
            <DialogDescription>
              This will permanently delete <b>{drive.name}</b>, its domain papers, all questions, and all student registrations for this drive.
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <Alert variant={needsForce ? "warning" : "destructive"} className="mt-4 text-xs">
              {needsForce ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
              <span>{deleteError}</span>
            </Alert>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={deleting} onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            {needsForce ? (
              <Button
                type="button"
                variant="destructive"
                disabled={deleting}
                onClick={() => confirmDelete(true)}
              >
                {deleting ? "Deleting…" : "Delete drive & all data"}
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                disabled={deleting}
                onClick={() => confirmDelete(false)}
              >
                {deleting ? "Deleting…" : "Delete drive"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
