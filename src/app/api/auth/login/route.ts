import { NextResponse } from "next/server";
import { ApiError, handleError } from "@/lib/errors";
import { loginSchema } from "@/lib/validation/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { email, password, portal } = loginSchema.parse(await req.json());
    const supabase = await createClient();

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const role = data.user.app_metadata?.role as "admin" | "student" | undefined;
    const allowed = portal === "admin" ? role === "admin" : role === "student" || role === "admin";

    if (!allowed) {
      await supabase.auth.signOut();
      throw new ApiError(403, "WRONG_PORTAL", "This account cannot sign in here");
    }

    if (role === "student") {
      const { data: student } = await createAdminClient()
        .from("students")
        .select("status")
        .eq("auth_user_id", data.user.id)
        .maybeSingle();

      if (!student || student.status !== "active") {
        await supabase.auth.signOut();
        throw new ApiError(403, "ACCOUNT_DISABLED", "Your account is not active");
      }
    }

    const redirectTo = portal === "admin" ? "/admin" : role === "admin" ? "/test" : "/exam";
    return NextResponse.json({ role, redirectTo });
  } catch (err) {
    return handleError(err);
  }
}
