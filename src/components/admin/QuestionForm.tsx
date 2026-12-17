"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Plus, X } from "lucide-react";
import { api } from "@/lib/client-api";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";

export type QuestionInitial = {
  id: string; domainId: string; questionText: string;
  options: { id: string; text: string }[]; correctOptionId: string; marks: number;
};

const letters = ["a", "b", "c", "d", "e", "f"];

/** Creates a question (driveId + domainId) or edits one (initial). Option ids are positional letters a..f. */
export default function QuestionForm({
  driveId, domainId, initial, onDone,
}: {
  driveId?: string; domainId: string; initial?: QuestionInitial; onDone?: () => void;
}) {
  const router = useRouter();
  const [text, setText] = useState(initial?.questionText ?? "");
  const [opts, setOpts] = useState(initial ? initial.options.map((o) => o.text) : ["", "", "", ""]);
  const [correct, setCorrect] = useState(
    initial ? Math.max(initial.options.findIndex((o) => o.id === initial.correctOptionId), 0) : 0
  );
  const [marks, setMarks] = useState(String(initial?.marks ?? 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const options = opts.map((t, i) => ({ id: letters[i], text: t }));
    const q = { questionText: text, options, correctOptionId: letters[correct], marks };
    const r = initial
      ? await api(`/api/admin/questions/${initial.id}`, "PATCH", { ...q, domainId })
      : await api("/api/admin/questions", "POST", { driveId, domainId, questions: [q] });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    if (!initial) { setText(""); setOpts(["", "", "", ""]); setCorrect(0); setMarks("1"); }
    router.refresh();
    onDone?.();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={`q-text-${initial?.id ?? "new"}`}>Question prompt</Label>
        <Textarea
          id={`q-text-${initial?.id ?? "new"}`}
          className="min-h-[88px]"
          placeholder="Enter the question statement…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          required
        />
      </div>

      <div className="space-y-2.5">
        <Label>Options (select the correct answer)</Label>
        <div className="space-y-2">
          {opts.map((o, i) => (
            <div key={i} className="flex items-center gap-2.5">
              <input
                type="radio"
                name={`correct-${initial?.id ?? "new"}`}
                checked={correct === i}
                onChange={() => setCorrect(i)}
                className="h-4 w-4 accent-zinc-900"
                aria-label={`Mark option ${letters[i].toUpperCase()} as correct`}
              />
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-zinc-50 text-xs font-semibold uppercase text-muted-foreground">
                {letters[i]}
              </span>
              <Input
                value={o}
                placeholder={`Option ${letters[i].toUpperCase()}`}
                required
                onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))}
              />
              {opts.length > 2 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setOpts(opts.filter((_, j) => j !== i));
                    setCorrect(correct === i ? 0 : correct > i ? correct - 1 : correct);
                  }}
                  aria-label="Remove option"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
        {opts.length < 6 && (
          <Button type="button" variant="outline" size="sm" onClick={() => setOpts([...opts, ""])}>
            <Plus className="h-3.5 w-3.5" />
            <span>Add option</span>
          </Button>
        )}
      </div>

      <div className="w-32 space-y-1.5">
        <Label htmlFor={`q-marks-${initial?.id ?? "new"}`}>Marks</Label>
        <Input
          id={`q-marks-${initial?.id ?? "new"}`}
          type="number"
          min={1}
          value={marks}
          onChange={(e) => setMarks(e.target.value)}
          required
        />
      </div>

      {error && (
        <Alert variant="destructive" className="text-xs">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      <div className="flex items-center gap-2.5 pt-1">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : initial ? "Save changes" : "Add question"}
        </Button>
        {initial && (
          <Button type="button" variant="outline" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
