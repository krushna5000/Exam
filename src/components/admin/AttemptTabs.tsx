"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Filter, X } from "lucide-react";
import { api } from "@/lib/client-api";
import { formatIST } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function useLoad<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<T>(url, "GET").then((r) => (r.ok ? setData(r.data) : setError(r.message))); }, [url]);
  return { data, error };
}

const resultVariant: Record<string, "success" | "destructive" | "secondary"> = {
  correct: "success", incorrect: "destructive", not_attempted: "secondary",
};
const resultLabel: Record<string, string> = { correct: "Correct", incorrect: "Incorrect", not_attempted: "Not Attempted" };

type EventTone = "red" | "green" | "yellow";

const EVENT_TONE: Record<string, EventTone> = {
  // Light Red: unusual or potentially suspicious activities
  fullscreen_exit: "red",
  tab_switch: "red",
  window_blur: "red",
  screen_changed: "red",
  shortcut_blocked: "red",
  context_menu_blocked: "red",
  copy_paste_blocked: "red",
  navigation_blocked: "red",

  // Light Green: safe and expected lifecycle activities
  exam_login: "green",
  attempt_created: "green",
  exam_started: "green",
  exam_submitted: "green",
  submission_received: "green",
  exam_timeout: "green",
  fullscreen_entered: "green",
  window_focus: "green",

  // Light Yellow: normal examination activities
  question_viewed: "yellow",
  answer_selected: "yellow",
  answer_changed: "yellow",
  answer_cleared: "yellow",
};

const TONE_CLASSES: Record<EventTone, string> = {
  red: "border-red-200 bg-red-50 text-red-700",
  green: "border-emerald-200 bg-emerald-50 text-emerald-700",
  yellow: "border-yellow-200 bg-yellow-50 text-yellow-800",
};

const DOT_CLASSES: Record<EventTone, string> = {
  red: "bg-red-500",
  green: "bg-emerald-500",
  yellow: "bg-yellow-500",
};

const KNOWN_EVENTS = [
  "fullscreen_exit",
  "fullscreen_entered",
  "shortcut_blocked",
  "tab_switch",
  "window_blur",
  "window_focus",
  "screen_changed",
  "context_menu_blocked",
  "copy_paste_blocked",
  "navigation_blocked",
  "exam_login",
  "attempt_created",
  "exam_started",
  "question_viewed",
  "answer_selected",
  "answer_changed",
  "answer_cleared",
  "exam_submitted",
  "submission_received",
  "exam_timeout",
];

function eventTone(eventType: string): EventTone {
  return EVENT_TONE[eventType] ?? "yellow";
}

function Answers({ id }: { id: string }) {
  const { data, error } = useLoad<any[]>(`/api/admin/attempts/${id}/answers`);
  if (!data) return <p className="text-sm text-muted-foreground">{error || "Loading…"}</p>;
  const ans = (oid: string | null, text: string | null) => (oid ? `${oid.toUpperCase()}. ${text}` : "—");
  return (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {["No.", "Question", "Student Answer", "Correct Answer", "Result"].map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((a) => (
            <TableRow key={a.questionId ?? a.number} className="align-top">
              <TableCell className="font-medium tabular-nums text-muted-foreground">{a.number}</TableCell>
              <TableCell className="max-w-md whitespace-pre-wrap">{a.questionText}</TableCell>
              <TableCell className="text-muted-foreground">{ans(a.selectedOptionId, a.selectedText)}</TableCell>
              <TableCell className="font-medium text-foreground">{ans(a.correctOptionId, a.correctText)}</TableCell>
              <TableCell>
                <Badge variant={resultVariant[a.result] ?? "secondary"}>{resultLabel[a.result]}</Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

function Logs({ id }: { id: string }) {
  const { data, error } = useLoad<any[]>(`/api/admin/attempts/${id}/logs`);
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const { eventOptions, counts } = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of data ?? []) {
      map.set(l.eventType, (map.get(l.eventType) ?? 0) + 1);
    }
    const ordered = Array.from(new Set([...KNOWN_EVENTS, ...map.keys()]));
    return { eventOptions: ordered, counts: map };
  }, [data]);

  if (!data) return <p className="text-sm text-muted-foreground">{error || "Loading…"}</p>;

  const latestId = data[data.length - 1]?.id;
  const filtered = selectedEvents.length === 0
    ? data
    : data.filter((l) => selectedEvents.includes(l.eventType));

  const toggleEvent = (eventType: string) => {
    setSelectedEvents((prev) =>
      prev.includes(eventType) ? prev.filter((x) => x !== eventType) : [...prev, eventType]
    );
  };

  const triggerLabel =
    selectedEvents.length === 0
      ? "All events"
      : selectedEvents.length === 1
      ? selectedEvents[0]
      : `${selectedEvents.length} events selected`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative" ref={dropdownRef}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="gap-2"
            >
              <Filter className="h-3.5 w-3.5 text-muted-foreground" />
              <span className={selectedEvents.length === 1 ? "font-mono text-xs" : ""}>{triggerLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </Button>

            {open && (
              <div className="absolute left-0 z-30 mt-1.5 w-72 rounded-lg border border-border bg-card p-1.5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setSelectedEvents([])}
                  className={cn(
                    "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent",
                    selectedEvents.length === 0 && "bg-zinc-100 font-medium text-foreground"
                  )}
                >
                  <span>All events</span>
                  <span className="flex items-center gap-2 text-muted-foreground tabular-nums">
                    <span>({data.length})</span>
                    {selectedEvents.length === 0 && <Check className="h-3.5 w-3.5 text-foreground" />}
                  </span>
                </button>
                <div className="my-1 border-t border-border" />
                <div className="max-h-64 space-y-0.5 overflow-y-auto">
                  {eventOptions.map((ev) => {
                    const checked = selectedEvents.includes(ev);
                    const tone = eventTone(ev);
                    const n = counts.get(ev) ?? 0;
                    return (
                      <button
                        key={ev}
                        type="button"
                        onClick={() => toggleEvent(ev)}
                        className={cn(
                          "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent",
                          checked && "bg-zinc-100 font-medium text-foreground"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT_CLASSES[tone])} />
                          <span className="truncate font-mono">{ev}</span>
                        </span>
                        <span className="ml-2 flex shrink-0 items-center gap-2 text-muted-foreground tabular-nums">
                          <span>({n})</span>
                          <span
                            className={cn(
                              "flex h-3.5 w-3.5 items-center justify-center rounded border",
                              checked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card"
                            )}
                          >
                            {checked && <Check className="h-2.5 w-2.5" />}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {selectedEvents.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedEvents([])}
              className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
              <span>Reset</span>
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500" /> Unusual
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Safe
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-yellow-500" /> Activity
          </span>
          <span className="font-medium tabular-nums">
            Showing {filtered.length} of {data.length}
          </span>
        </div>
      </div>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {["Time (IST)", "Event", "Description", "Question", "Source"].map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  No logs match the selected event filter.
                </TableCell>
              </TableRow>
            )}
            {filtered.map((l) => {
              const tone = eventTone(l.eventType);
              return (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground tabular-nums">
                    {formatIST(l.time)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-medium",
                          TONE_CLASSES[tone]
                        )}
                      >
                        {l.eventType}
                      </span>
                      {l.id === latestId && <Badge variant="info">Latest</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{l.description}</TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">{l.questionNo ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="rounded-md font-normal">{l.source}</Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

export default function AttemptTabs({ attemptId }: { attemptId: string }) {
  const [tab, setTab] = useState<"answers" | "logs">("answers");
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg border border-border bg-zinc-100/70 p-1">
        {(["answers", "logs"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
              tab === t ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t === "answers" ? "Answers" : "Logs"}
          </button>
        ))}
      </div>
      {tab === "answers" ? <Answers id={attemptId} /> : <Logs id={attemptId} />}
    </div>
  );
}
