import { NextResponse } from "next/server";
import { z } from "zod";
import { handleError } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { getDriveStats } from "@/lib/admin-data";
import { getLeaderboard } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ driveId: string }> }) {
  try {
    await requireAdmin();
    const id = z.string().uuid().parse((await params).driveId);
    const domainParam = new URL(req.url).searchParams.get("domainId");
    const domainId = domainParam && domainParam !== "all"
      ? z.string().trim().min(1).max(80).regex(/^[A-Z0-9_]+$/).parse(domainParam)
      : undefined;

    const [board, stats] = await Promise.all([getLeaderboard(id, domainId), getDriveStats(id)]);
    return NextResponse.json({ ...board, stats });
  } catch (e) { return handleError(e); }
}
