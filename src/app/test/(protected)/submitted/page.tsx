import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function TestSubmittedPage() {
  return (
    <Card className="mx-auto mt-8 w-full max-w-md rounded-xl">
      <CardContent className="p-8 text-center">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Test run completed</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          No answers or logs were saved to the database. You can return and test another domain.
        </p>
        <Link href="/test" className={buttonVariants({ className: "mt-6 w-full" })}>
          <ArrowLeft className="h-4 w-4" />
          <span>Back to domains</span>
        </Link>
      </CardContent>
    </Card>
  );
}
