export type DriveStatus = "scheduled" | "active" | "completed";

/** Status is derived from time: scheduled -> active (start..start+duration) -> completed. */
export function effectiveStatus(
  d: { scheduled_start: string; duration_minutes: number },
  now = new Date()
): DriveStatus {
  const start = new Date(d.scheduled_start).getTime();
  const end = start + d.duration_minutes * 60_000;
  const t = now.getTime();
  return t < start ? "scheduled" : t < end ? "active" : "completed";
}
