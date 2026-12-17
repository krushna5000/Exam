import { CheckCircle2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function Submitted() {
  return (
    <Card className="mx-auto mt-8 w-full max-w-md rounded-xl">
      <CardContent className="p-8 text-center">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Your examination has been submitted</h1>
        <p className="mt-2 text-sm text-muted-foreground">You may now sign out. Results are not shown to students.</p>
      </CardContent>
    </Card>
  );
}
