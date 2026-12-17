import { NextResponse } from "next/server";
import { handleError } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { domainSchema } from "@/lib/validation/admin";
import { listDomains } from "@/lib/admin-data";
import { resolveOrCreateDomain } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ domains: await listDomains() });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const { name } = domainSchema.parse(await req.json());
    const domain = await resolveOrCreateDomain(createAdminClient(), { domainName: name });
    return NextResponse.json({ domain }, { status: 201 });
  } catch (e) { return handleError(e); }
}
