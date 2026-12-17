import ExcelJS from "exceljs";
import { z } from "zod";
import { ApiError, handleError } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { getDrive } from "@/lib/admin-data";
import { getLeaderboard } from "@/lib/leaderboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sheetName = (id: string) => id.replace(/[*?:\\/[\]]/g, "_").slice(0, 31) || "Sheet";

/** Top-X export: names only in rank order. Single domain = 1 sheet; all domains = 1 sheet per domain. */
export async function GET(req: Request, { params }: { params: Promise<{ driveId: string }> }) {
  try {
    await requireAdmin();
    const id = z.string().uuid().parse((await params).driveId);
    const url = new URL(req.url);
    const top = z.coerce.number().int().min(1, "top must be at least 1").max(10000, "top must be at most 10000")
      .parse(url.searchParams.get("top"));
    const domainParam = url.searchParams.get("domainId");
    const domainId = domainParam && domainParam !== "all"
      ? z.string().trim().min(1).max(80).regex(/^[A-Z0-9_]+$/).parse(domainParam)
      : undefined;

    const [drive, board] = await Promise.all([getDrive(id), getLeaderboard(id, domainId)]);
    if (domainId && !board.domains.some((d) => d.id === domainId)) {
      throw new ApiError(404, "DOMAIN_NOT_IN_DRIVE", "Domain not found in this drive");
    }

    const wb = new ExcelJS.Workbook();
    const targetDomains = domainId
      ? board.domains.filter((d) => d.id === domainId)
      : board.domains;

    const addSheet = (title: string, names: string[]) => {
      const ws = wb.addWorksheet(sheetName(title));
      ws.addRow(["Student Name"]);
      names.forEach((n) => ws.addRow([n]));
      ws.getColumn(1).width = 32;
      ws.getRow(1).font = { bold: true };
    };

    if (targetDomains.length === 0) {
      addSheet("Selected Students", []);
    } else {
      for (const dom of targetDomains) {
        const names = board.rows
          .filter((r) => r.domainId === dom.id)
          .slice(0, top)
          .map((r) => r.studentName);
        addSheet(dom.id, names);
      }
    }

    const slug = drive.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "drive";
    const suffix = domainId ? `-${domainId.toLowerCase()}` : "";
    return new Response((await wb.xlsx.writeBuffer()) as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="devanta-top-${top}-${slug}${suffix}.xlsx"`,
      },
    });
  } catch (e) { return handleError(e); }
}
