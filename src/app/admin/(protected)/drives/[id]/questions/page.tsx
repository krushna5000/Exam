import Link from "next/link";
import { Lock, FileText } from "lucide-react";
import { getDrive, getLockedDomains, listDriveQuestions } from "@/lib/admin-data";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import DriveHeader from "@/components/admin/DriveHeader";
import QuestionForm from "@/components/admin/QuestionForm";
import QuestionItem from "@/components/admin/QuestionItem";

export default async function DriveQuestions({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ domain?: string }>;
}) {
  const { id } = await params;
  const { domain: requestedDomain } = await searchParams;
  const [drive, lockedIds] = await Promise.all([getDrive(id), getLockedDomains(id)]);
  const lockedSet = new Set(lockedIds);

  const activeDomain =
    drive.domains.find((d) => d.id === requestedDomain) ?? drive.domains[0] ?? null;

  const questions = activeDomain ? await listDriveQuestions(id, activeDomain.id) : [];
  const locked = activeDomain ? lockedSet.has(activeDomain.id) : false;
  const totalMarks = questions.reduce((a: number, q: any) => a + q.marks, 0);

  return (
    <div className="space-y-6">
      <DriveHeader drive={drive} />

      <div className="flex flex-wrap items-center gap-2">
        {drive.domains.map((d) => {
          const isActive = activeDomain?.id === d.id;
          const isLocked = lockedSet.has(d.id);
          return (
            <Link
              key={d.id}
              href={`/admin/drives/${id}/questions?domain=${encodeURIComponent(d.id)}`}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <span>{d.name}</span>
              <span className="font-mono text-[11px] opacity-75">({d.id})</span>
              {isLocked && <Lock className="h-3 w-3 opacity-80" />}
            </Link>
          );
        })}
      </div>

      {!activeDomain ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Attach at least one domain to this drive before adding questions.
        </Card>
      ) : (
        <>
          {locked && (
            <Alert variant="warning">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Students have started the <b>{activeDomain.name}</b> paper, so it is locked. Other domains in this drive remain editable unless locked.
              </span>
            </Alert>
          )}

          {!locked && (
            <Card>
              <CardHeader>
                <CardTitle>Add a question</CardTitle>
                <CardDescription>
                  Questions are added to the <b>{activeDomain.name}</b> ({activeDomain.id}) paper in display order.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <QuestionForm key={activeDomain.id} driveId={id} domainId={activeDomain.id} />
              </CardContent>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span>{activeDomain.name} Paper</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="rounded-md font-normal tabular-nums">{questions.length} questions</Badge>
                <Badge variant="secondary" className="rounded-md font-normal tabular-nums">{totalMarks} total marks</Badge>
              </div>
            </div>
            <ul className="divide-y divide-border">
              {questions.length === 0 && (
                <li className="px-5 py-8 text-center text-sm text-muted-foreground">No questions yet for {activeDomain.name}.</li>
              )}
              {questions.map((q: any, i: number) => (
                <QuestionItem
                  key={q.id}
                  number={i + 1}
                  locked={locked}
                  q={{
                    id: q.id,
                    domainId: activeDomain.id,
                    questionText: q.question_text,
                    options: q.options,
                    correctOptionId: q.correct_option_id,
                    marks: q.marks,
                  }}
                />
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
