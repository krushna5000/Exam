import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleError } from "@/lib/errors";
import { listTestDomains } from "@/lib/test-papers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    const domains = await listTestDomains();
    return NextResponse.json({ domains });
  } catch (e) {
    return handleError(e);
  }
}
