"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export default function LoginForm({ portal }: { portal: "student" | "admin" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, portal }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.error?.message ?? "Login failed");
        return;
      }
      router.push(body.redirectTo);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center">
          <img
            src="/company/devanta-logo.svg"
            alt="Devanta.Tech"
            className="mb-3 h-7 w-auto object-contain"
          />
          <p className="text-sm text-muted-foreground">Campus recruitment &amp; assessment platform</p>
        </div>

        <Card className="rounded-xl">
          <CardHeader className="space-y-2 pb-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold tracking-tight">Sign in</h2>
              <Badge variant="outline" className="font-normal">
                {portal === "admin" ? "Admin Portal" : "Student Portal"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {portal === "admin"
                ? "Enter your administrator credentials to manage drives."
                : "Sign in with the credentials provided for your assessment."}
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="username"
                  placeholder={portal === "admin" ? "admin@devanta.tech" : "student@college.edu"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <Input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {error && (
                <Alert variant="destructive" className="text-xs">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </Alert>
              )}

              <Button type="submit" disabled={loading} className="w-full">
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
