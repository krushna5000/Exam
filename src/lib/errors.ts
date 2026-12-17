import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

/** Converts any thrown value into the standard { error: { code, message } } response. */
export function handleError(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: err.issues[0]?.message ?? "Invalid input" } },
      { status: 400 }
    );
  }
  console.error("Unhandled API error:", err);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong" } },
    { status: 500 }
  );
}

/** Unwraps a Supabase response. Logs real DB errors, returns safe API errors. */
export function unwrap<T>(res: { data: T; error: { code?: string; message: string } | null }): T {
  if (res.error) {
    if (res.error.code === "23505") {
      throw new ApiError(409, "DUPLICATE", "A record with the same unique value already exists");
    }
    if (res.error.code === "23503") {
      throw new ApiError(409, "IN_USE", "This record is referenced by other data");
    }
    console.error("Database error:", res.error);
    throw new ApiError(500, "DB_ERROR", "Database error");
  }
  return res.data;
}
