import { isCodeOption, splitQuestionContent, tokenizeCode, type CodeTokenType } from "@/lib/code-format";
import { cn } from "@/lib/utils";

const TOKEN_CLASS: Record<CodeTokenType, string> = {
  keyword: "font-semibold text-blue-700",
  builtin: "text-violet-700",
  string: "text-emerald-700",
  number: "text-amber-700",
  comment: "italic text-zinc-500",
  operator: "text-zinc-600",
  plain: "text-zinc-900",
};

function HighlightedCode({ code }: { code: string }) {
  const tokens = tokenizeCode(code);
  return (
    <>
      {tokens.map((t, i) =>
        t.type === "plain" ? (
          t.value
        ) : (
          <span key={i} className={TOKEN_CLASS[t.type]}>
            {t.value}
          </span>
        )
      )}
    </>
  );
}

/**
 * Renders question text with separated prose and syntax-highlighted, horizontally
 * scrollable Python/SQL code blocks. Never uses raw HTML injection.
 */
export function QuestionBody({ text, className }: { text: string; className?: string }) {
  const segments = splitQuestionContent(text);
  return (
    <div className={cn("min-w-0 space-y-3", className)}>
      {segments.map((seg, i) =>
        seg.kind === "code" ? (
          <pre
            key={i}
            className="min-w-0 max-w-full overflow-x-auto rounded-lg border border-border bg-zinc-50 px-3.5 py-3 font-mono text-xs leading-relaxed text-zinc-900 sm:text-[13px]"
          >
            <code className="whitespace-pre">
              <HighlightedCode code={seg.text} />
            </code>
          </pre>
        ) : (
          <p key={i} className="whitespace-pre-wrap text-base font-medium leading-relaxed text-foreground sm:text-lg">
            {seg.text}
          </p>
        )
      )}
    </div>
  );
}

/**
 * Renders an MCQ option: multi-line code as a scrollable monospace block,
 * single-line code expressions in monospace, and plain text in the normal font.
 */
export function OptionText({ text, className }: { text: string; className?: string }) {
  if (text.includes("\n")) {
    return (
      <pre
        className={cn(
          "min-w-0 max-w-full flex-1 overflow-x-auto whitespace-pre rounded-md border border-border/80 bg-zinc-50/90 px-3 py-2 font-mono text-xs leading-relaxed text-zinc-900 sm:text-[13px]",
          className
        )}
      >
        <code>
          <HighlightedCode code={text} />
        </code>
      </pre>
    );
  }

  if (isCodeOption(text)) {
    return (
      <code
        className={cn(
          "min-w-0 max-w-full flex-1 overflow-x-auto whitespace-pre font-mono text-xs leading-relaxed text-zinc-900 sm:text-[13.5px]",
          className
        )}
      >
        <HighlightedCode code={text} />
      </code>
    );
  }

  return (
    <span className={cn("min-w-0 flex-1 whitespace-pre-wrap leading-relaxed text-foreground sm:text-[15px]", className)}>
      {text}
    </span>
  );
}
