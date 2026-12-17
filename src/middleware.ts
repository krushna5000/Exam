import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll(list: { name: string; value: string; options: CookieOptions }[]) {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    }
  );

  // Refreshes the session cookie when needed and verifies the JWT.
  const { data } = await supabase.auth.getUser();
  const role = data.user?.app_metadata?.role;
  const path = req.nextUrl.pathname;

  const isAdminArea = path.startsWith("/admin") && path !== "/admin/login";
  const isExamArea = path.startsWith("/exam");
  const isTestArea = path.startsWith("/test");

  if (isAdminArea && role !== "admin") {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }
  if (isExamArea && role !== "student") {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  if (isTestArea && role !== "admin") {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return res;
}

// Role is ALSO enforced in layouts and API routes; middleware is not the only boundary.
export const config = { matcher: ["/admin/:path*", "/exam/:path*", "/test/:path*"] };
