import { NextResponse } from "next/server";
import { z } from "zod";
import { handleError } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { getAttemptAnswers } from "@/lib/attempt-data";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    return NextResponse.json(await getAttemptAnswers(z.string().uuid().parse((await params).id)));
  } catch (e) { return handleError(e); }
}
