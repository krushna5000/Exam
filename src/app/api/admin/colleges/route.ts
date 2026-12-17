import { NextResponse } from "next/server";
import { handleError, unwrap } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { collegeSchema } from "@/lib/validation/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    const data = unwrap(await createAdminClient().from("colleges").select("id,name,created_at").order("name"));
    return NextResponse.json({ colleges: data });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const { name } = collegeSchema.parse(await req.json());
    const data = unwrap(await createAdminClient().from("colleges").insert({ name }).select("id,name").single());
    return NextResponse.json({ college: data }, { status: 201 });
  } catch (e) { return handleError(e); }
}
