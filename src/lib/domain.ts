import { ApiError, unwrap } from "@/lib/errors";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Generates an uppercase underscore ID from a domain display name. */
export function generateDomainId(name: string): string {
  const cleaned = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "DOMAIN";
}

export async function resolveOrCreateDomain(
  db: SupabaseClient,
  input: { domainId?: string; domainName?: string }
): Promise<{ id: string; name: string }> {
  const trimmedName = input.domainName?.trim();
  if (trimmedName) {
    const existing = unwrap(
      await db.from("domains").select("id,name").ilike("name", trimmedName).maybeSingle()
    ) as { id: string; name: string } | null;
    if (existing) return existing;

    const base = generateDomainId(trimmedName);
    const similar = unwrap(
      await db.from("domains").select("id").like("id", `${base}%`)
    ) as { id: string }[];
    const taken = new Set(similar.map((d) => d.id));
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;

    const ins = await db.from("domains").insert({ id, name: trimmedName }).select("id,name").single();
    if (!ins.error && ins.data) return ins.data as { id: string; name: string };
    if (ins.error?.code === "23505") {
      const retry = unwrap(
        await db.from("domains").select("id,name").ilike("name", trimmedName).maybeSingle()
      ) as { id: string; name: string } | null;
      if (retry) return retry;
    }
    return unwrap(ins) as unknown as { id: string; name: string };
  }

  if (input.domainId) {
    const dom = unwrap(
      await db.from("domains").select("id,name").eq("id", input.domainId).maybeSingle()
    ) as { id: string; name: string } | null;
    if (!dom) throw new ApiError(404, "DOMAIN_NOT_FOUND", "Domain not found");
    return dom;
  }

  throw new ApiError(400, "VALIDATION_ERROR", "Select or enter a domain");
}

export async function resolveDomainList(
  db: SupabaseClient,
  items: { domainId?: string; domainName?: string }[]
): Promise<{ id: string; name: string }[]> {
  const out: { id: string; name: string }[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const d = await resolveOrCreateDomain(db, item);
    if (!seen.has(d.id)) {
      seen.add(d.id);
      out.push(d);
    }
  }
  return out;
}

/** Resolves a domain id (e.g. AI_ENG) or exact domain name (case-insensitive). */
export async function resolveStudentDomain(
  db: SupabaseClient,
  raw: string
): Promise<{ id: string; name: string }> {
  const val = raw.trim();
  if (!val) throw new ApiError(400, "INVALID_DOMAIN", "Domain is required");

  const byId = unwrap(
    await db.from("domains").select("id,name").eq("id", val.toUpperCase()).maybeSingle()
  ) as { id: string; name: string } | null;
  if (byId) return byId;

  const byName = unwrap(
    await db.from("domains").select("id,name").ilike("name", val).maybeSingle()
  ) as { id: string; name: string } | null;
  if (byName) return byName;

  throw new ApiError(400, "INVALID_DOMAIN", `Unknown domain "${val}"`);
}
