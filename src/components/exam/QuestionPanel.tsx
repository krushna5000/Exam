import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ExamQuestion } from "@/lib/exam-cache";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OptionText, QuestionBody } from "./QuestionText";

type Props = {
  question: ExamQuestion; number: number; total: number; selected?: string;
  hasPrev: boolean; hasNext: boolean;
  onSelect: (optionId: string) => void; onClear: () => void; onPrev: () => void; onNext: () => void;
};

export default function QuestionPanel({ question, number, total, selected, hasPrev, hasNext, onSelect, onClear, onPrev, onNext }: Props) {
  return (
    <div className="mx-auto w-full max-w-3xl min-w-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted-foreground tabular-nums">
          Question {number} of {total}
        </h2>
        <Badge variant="outline" className="rounded-md font-normal text-muted-foreground tabular-nums">
          Multiple Choice · {question.marks} {question.marks === 1 ? "mark" : "marks"}
        </Badge>
      </div>

      <QuestionBody text={question.text} />

      <div className="mt-6 space-y-3">
        {question.options.map((o) => {
          const isSelected = selected === o.id;
          return (
            <label
              key={o.id}
              className={cn(
                "flex min-w-0 cursor-pointer items-start gap-3.5 rounded-xl border p-4 text-sm transition-colors",
                isSelected
                  ? "border-blue-600 bg-blue-50/50 ring-1 ring-blue-600"
                  : "border-border bg-card hover:bg-zinc-50/80"
              )}
            >
              <input
                type="radio"
                name={question.id}
                checked={isSelected}
                onChange={() => onSelect(o.id)}
                className="sr-only"
              />
              <span
                className={cn(
                  "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold uppercase transition-colors",
                  isSelected
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-border bg-zinc-50 text-muted-foreground"
                )}
              >
                {o.id}
              </span>
              <OptionText text={o.text} />
            </label>
          );
        })}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="button" variant="outline" onClick={onPrev} disabled={!hasPrev}>
            <ArrowLeft className="h-4 w-4" />
            <span>Previous</span>
          </Button>
          {selected && (
            <Button type="button" variant="ghost" onClick={onClear} className="text-muted-foreground hover:text-foreground">
              Clear Selection
            </Button>
          )}
        </div>
        <Button type="button" onClick={onNext} disabled={!hasNext}>
          <span>Next</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
