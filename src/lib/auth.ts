import "server-only";
import { ApiError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type Role = "admin" | "student";

/** Verified user (getUser() validates the JWT with Supabase, unlike getSession()). */
export async function getCurrentUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const role = data.user.app_metadata?.role as Role | undefined;
  return { id: data.user.id, email: data.user.email ?? "", role };
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in");
  if (user.role !== "admin") throw new ApiError(403, "FORBIDDEN", "Admin access required");
  return user;
}

/** Returns the student's DB row. Rejects non-students and disabled accounts. */
export async function requireStudent() {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in");
  if (user.role !== "student") throw new ApiError(403, "FORBIDDEN", "Student access required");

  const { data: student } = await createAdminClient()
    .from("students")
    .select("id, full_name, email, college_id, domain_id, status")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!student) throw new ApiError(403, "NOT_REGISTERED", "Student account is not registered");
  if (student.status !== "active") throw new ApiError(403, "ACCOUNT_DISABLED", "Your account has been disabled");
  return { authUserId: user.id, ...student };
}
