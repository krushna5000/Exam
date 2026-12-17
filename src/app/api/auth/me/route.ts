import { NextResponse } from "next/server";
import { ApiError, handleError } from "@/lib/errors";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || !user.role) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in");

    let fullName: string | undefined;
    if (user.role === "student") {
      const { data } = await createAdminClient()
        .from("students")
        .select("full_name")
        .eq("auth_user_id", user.id)
        .maybeSingle();
      fullName = data?.full_name;
    }
    return NextResponse.json({ id: user.id, role: user.role, email: user.email, fullName });
  } catch (err) {
    return handleError(err);
  }
}
