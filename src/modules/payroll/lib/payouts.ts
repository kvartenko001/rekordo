import { useOrgSection } from "@/shared/api/orgSettings";

/** Payout status per person and month, kept in organizations.settings.payouts as { "<staffId>:<YYYY-MM>": status }. */
export type PayoutStatus = "pending" | "paid_out";
export const payoutKey = (staffId: number, year: number, month: number) => `${staffId}:${year}-${String(month).padStart(2, "0")}`;

export function usePayouts() {
  return useOrgSection<Record<string, PayoutStatus>>("payouts", {}).data;
}

export function shiftHours(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins < 0) mins += 24 * 60;
  return mins / 60;
}

interface Rates { payment_type?: string | null; hourly_rate?: number | null; daily_rate?: number | null; monthly_salary?: number | null }
/** What someone earned for a set of shifts, from their own pay type and rate. */
export function payFor(staff: Rates, shifts: { start_time: string; end_time: string }[]): number {
  const type = staff.payment_type || "daily";
  if (type === "hourly") return (staff.hourly_rate ?? 0) * shifts.reduce((a, s) => a + shiftHours(s.start_time, s.end_time), 0);
  if (type === "monthly") return shifts.length > 0 ? staff.monthly_salary ?? 0 : 0;
  return (staff.daily_rate ?? 0) * shifts.length;
}
