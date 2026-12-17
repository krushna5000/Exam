import type { ExamData } from "@/lib/exam-cache";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Props = { exam: ExamData; answers: Record<string, string>; onConfirm: () => void; onCancel: () => void };

export default function SubmitDialog({ exam, answers, onConfirm, onCancel }: Props) {
  const total = exam.questions.length;
  const answered = exam.questions.filter((q) => answers[q.id]).length;
  return (
    <Dialog open={true} onOpenChange={(open) => { if (!open) onCancel(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Submit examination?</DialogTitle>
          <DialogDescription>You cannot change your answers after submitting.</DialogDescription>
        </DialogHeader>
        <dl className="mt-4 grid grid-cols-3 gap-2.5 text-center text-sm">
          <div className="rounded-lg border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs text-muted-foreground">Total</dt>
            <dd className="mt-1 text-base font-semibold tabular-nums">{total}</dd>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
            <dt className="text-xs text-emerald-700">Answered</dt>
            <dd className="mt-1 text-base font-semibold text-emerald-800 tabular-nums">{answered}</dd>
          </div>
          <div className="rounded-lg border border-border bg-zinc-50/70 p-3">
            <dt className="text-xs text-muted-foreground">Unanswered</dt>
            <dd className="mt-1 text-base font-semibold text-foreground tabular-nums">{total - answered}</dd>
          </div>
        </dl>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="button" onClick={onConfirm}>Confirm Submit</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
