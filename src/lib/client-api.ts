export type ApiResult<T> = { ok: true; data: T } | { ok: false; message: string; code?: string };

/** Small fetch wrapper for client components. */
export async function api<T = any>(url: string, method: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, message: json?.error?.message ?? "Request failed", code: json?.error?.code };
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, message: "Network error. Please try again." };
  }
}
