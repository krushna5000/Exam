import { Clock, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");
export function formatRemaining(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

type Props = {
  driveName: string; studentName: string; remainingMs: number; disabled: boolean;
  isTest?: boolean; onSubmit: () => void; onMenu: () => void;
};

export default function ExamHeader({ driveName, studentName, remainingMs, disabled, isTest = false, onSubmit, onMenu }: Props) {
  const lowTime = !isTest && remainingMs < 300_000;
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onMenu}
          className="h-9 w-9 shrink-0 md:hidden"
          aria-label="Questions"
        >
          <Menu className="h-4 w-4" />
        </Button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{driveName}</p>
          <p className="truncate text-xs text-muted-foreground">{studentName}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
        {isTest ? (
          <div className="inline-flex items-center rounded-lg border border-border bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-muted-foreground">
            Test Mode · Untimed
          </div>
        ) : (
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-sm font-semibold tabular-nums tracking-tight",
              lowTime
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-border bg-zinc-50 text-foreground"
            )}
          >
            <Clock className={cn("h-4 w-4", lowTime ? "text-red-600" : "text-muted-foreground")} />
            <span>{formatRemaining(remainingMs)}</span>
          </div>
        )}
        <Button type="button" onClick={onSubmit} disabled={disabled}>
          Submit Test
        </Button>
      </div>
    </header>
  );
}
