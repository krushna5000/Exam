import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { ApiError, handleError } from "@/lib/errors";
import { getExamData } from "@/lib/exam-cache";
import { listTestDomains } from "@/lib/test-papers";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  domainId: z.string().trim().min(1).max(80).regex(/^[A-Z0-9_]+$/),
});

/**
 * Loads the paper for the requested domain from the latest drive that has one.
 * Writes nothing to the database and never sends correct_option_id.
 */
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const { domainId } = bodySchema.parse(await req.json().catch(() => ({})));

    const domains = await listTestDomains();
    const target = domains.find((d) => d.id === domainId);
    if (!target) throw new ApiError(404, "DOMAIN_NOT_FOUND", "Domain not found");
    if (!target.driveId || !target.driveName || target.questionCount === 0) {
      throw new ApiError(404, "PAPER_NOT_READY", `No questions have been added for ${target.name} yet`);
    }

    const exam = await getExamData(target.driveId, target.id);
    if (exam.questions.length === 0) {
      throw new ApiError(404, "PAPER_NOT_READY", `No questions have been added for ${target.name} yet`);
    }

    const now = new Date();
    return NextResponse.json({
      testId: randomUUID(),
      serverNow: now.toISOString(),
      drive: { id: target.driveId, name: target.driveName, domainId: target.id, domainName: target.name },
      tester: { id: admin.id, email: admin.email },
      exam,
    });
  } catch (e) {
    return handleError(e);
  }
}
