import { ChevronDown, ChevronUp } from "lucide-react";
import type { ExamBlob } from "@/lib/exam-storage";
import { cn } from "@/lib/utils";

type Props = {
  blob: ExamBlob; open: boolean; onClose: () => void;
  onGoto: (questionId: string) => void; onToggleLegend: () => void;
};

function StatusLegend({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const item = (cls: string, label: string) => (
    <li className="flex items-center gap-2.5">
      <span className={cn("h-4 w-4 shrink-0 rounded", cls)} />
      <span>{label}</span>
    </li>
  );
  return (
    <div className="border-t border-border p-4 text-xs">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <span>Legend</span>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
      </button>
      {open && (
        <ul className="mt-3 space-y-2 text-muted-foreground">
          {item("border border-blue-200 bg-blue-50", "Answered")}
          {item("border border-border bg-card", "Unanswered")}
          {item("border border-border bg-card ring-2 ring-blue-600 ring-offset-1", "Current question")}
        </ul>
      )}
    </div>
  );
}

export default function Sidebar({ blob, open, onClose, onGoto, onToggleLegend }: Props) {
  const answeredCount = blob.exam.questions.filter((q) => blob.answers[q.id]).length;
  const totalCount = blob.exam.questions.length;

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-zinc-950/30 md:hidden" onClick={onClose} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-border bg-card transition-transform md:static md:z-0 md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex-1 overflow-y-auto p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Questions</p>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {answeredCount} / {totalCount} answered
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {blob.exam.questions.map((q, i) => {
              const answered = Boolean(blob.answers[q.id]);
              const current = blob.currentQuestionId === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => { onGoto(q.id); onClose(); }}
                  className={cn(
                    "h-10 min-w-10 rounded-lg border text-xs font-medium tabular-nums transition-colors",
                    answered
                      ? "border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100/70"
                      : "border-border bg-card text-muted-foreground hover:bg-zinc-50 hover:text-foreground",
                    current && "ring-2 ring-blue-600 ring-offset-1 font-semibold text-foreground"
                  )}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
        <StatusLegend open={blob.legendOpen} onToggle={onToggleLegend} />
      </aside>
    </>
  );
}
