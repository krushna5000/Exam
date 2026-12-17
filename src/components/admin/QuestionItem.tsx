"use client";
import { useState } from "react";
import { Check, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import DeleteButton from "./DeleteButton";
import QuestionForm, { type QuestionInitial } from "./QuestionForm";

export default function QuestionItem({ q, number, locked }: { q: QuestionInitial; number: number; locked: boolean }) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <li className="bg-zinc-50/50 p-5">
        <QuestionForm initial={q} domainId={q.domainId} onDone={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className="space-y-3 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground tabular-nums">Q{number}</span>
            <Badge variant="outline" className="rounded-md font-normal tabular-nums">
              {q.marks} {q.marks === 1 ? "mark" : "marks"}
            </Badge>
          </div>
          <p className="whitespace-pre-wrap text-sm font-medium leading-relaxed text-foreground">{q.questionText}</p>
        </div>
        {!locked && (
          <div className="flex shrink-0 items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </Button>
            <DeleteButton url={`/api/admin/questions/${q.id}`} confirmText="Delete this question?" />
          </div>
        )}
      </div>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {q.options.map((o) => {
          const isCorrect = o.id === q.correctOptionId;
          return (
            <li
              key={o.id}
              className={cn(
                "flex items-center gap-2 rounded-md border px-3 py-2 text-sm",
                isCorrect
                  ? "border-emerald-200 bg-emerald-50/70 font-medium text-emerald-900"
                  : "border-border/70 bg-zinc-50/40 text-muted-foreground"
              )}
            >
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-current/20 text-[11px] font-semibold uppercase">
                {o.id}
              </span>
              <span className="flex-1">{o.text}</span>
              {isCorrect && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
            </li>
          );
        })}
      </ul>
    </li>
  );
}
