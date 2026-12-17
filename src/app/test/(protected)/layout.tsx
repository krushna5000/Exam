import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";

export const dynamic = "force-dynamic";

export default async function TestLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") redirect("/login");

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/company/devanta-logo.svg"
              alt="Devanta.Tech"
              className="h-5 w-auto object-contain"
            />
            <span className="hidden border-l border-border pl-2.5 text-xs font-medium text-muted-foreground sm:inline">
              Admin Test Mode
            </span>
          </div>
          <LogoutButton redirectTo="/login" />
        </div>
      </header>
      <main className="flex flex-1 flex-col px-4 py-8 sm:px-6 sm:py-12">{children}</main>
    </div>
  );
}
