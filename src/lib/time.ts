import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const APP_TIMEZONE = "Asia/Kolkata";

/** Display a UTC timestamp in IST. */
export function formatIST(value: string | Date, pattern = "dd MMM yyyy, hh:mm:ss a") {
  return formatInTimeZone(value, APP_TIMEZONE, pattern);
}

/** Convert an admin-entered "YYYY-MM-DDTHH:mm" (IST wall time) to a UTC ISO string. */
export function istInputToUtcISO(localDateTime: string) {
  return fromZonedTime(localDateTime, APP_TIMEZONE).toISOString();
}
