import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { supabase } from "@/shared/api/supabase/client";
import { useOrgSection } from "@/shared/api/orgSettings";
import { formatMoney, currentLocaleTag } from "@/shared/lib/money";
import { payoutKey, shiftHours, usePayouts, type PayoutStatus } from "@/modules/payroll/lib/payouts";

/**
 * One place that works out what each person earned, used by the staff cards and the Payroll menu,
 * so both always show the same numbers.
 *
 * Pay = base (hourly × hours, per shift × shifts, or a fixed monthly salary if they worked that month)
 *     + an optional percent of completed jobs they worked on, split evenly across the team on the job.
 * The percent lives in organizations.settings.pay_terms as { "<staffId>": { percent } }.
 */

export interface PayStaff {
  id: number;
  name: string;
  staff_code?: string | null;
  role?: string | null;
  job_position?: string | null;
  position?: string | null;
  phone?: string | null;
  email?: string | null;
  profile_photo?: string | null;
  skills?: string[] | null;
  date_of_employment?: string | null;
  payment_type?: string | null;
  hourly_rate?: number | null;
  daily_rate?: number | null;
  monthly_salary?: number | null;
}
export interface PayShift { id: number; staff_id: number | null; shift_date: string; start_time: string; end_time: string }
export interface PayJob {
  id: number;
  start_time: string;
  status: string | null;
  service_type: string | null;
  price: number | null;
  estimated_cost: number | null;
  actual_cost: number | null;
  staff_id: number | null;
  vehicles: { brand: string; model: string; license_plate: string | null } | null;
  appointment_staff: { staff_id: number }[] | null;
}
export interface PayTerms { percent?: number }

export const jobValue = (j: Pick<PayJob, "actual_cost" | "price" | "estimated_cost">) =>
  Number(j.actual_cost ?? j.price ?? j.estimated_cost ?? 0);
export const jobTeam = (j: Pick<PayJob, "appointment_staff" | "staff_id">): number[] => {
  const ids = (j.appointment_staff ?? []).map((r) => Number(r.staff_id));
  return ids.length ? ids : j.staff_id != null ? [Number(j.staff_id)] : [];
};

export function usePayTerms() {
  return useOrgSection<Record<string, PayTerms>>("pay_terms", {}).data;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Staff, shifts and completed jobs between two dates (from inclusive, to exclusive). */
export function usePayrollData(from: Date, to: Date, enabled = true) {
  return useQuery({
    queryKey: ["payroll", iso(from), iso(to)],
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const [staff, shifts, jobs] = await Promise.all([
        supabase.from("staff").select("*").order("name"),
        supabase.from("shifts").select("id, staff_id, shift_date, start_time, end_time")
          .gte("shift_date", iso(from)).lt("shift_date", iso(to)).order("shift_date"),
        supabase.from("appointments")
          .select("id, start_time, status, service_type, price, estimated_cost, actual_cost, staff_id, vehicles(brand, model, license_plate), appointment_staff(staff_id)")
          .eq("status", "completed").gte("start_time", from.toISOString()).lt("start_time", to.toISOString())
          .order("start_time"),
      ]);
      if (staff.error) throw staff.error;
      return {
        staff: (staff.data ?? []) as unknown as PayStaff[],
        shifts: (shifts.data ?? []) as unknown as PayShift[],
        jobs: (jobs.data ?? []) as unknown as PayJob[],
      };
    },
  });
}

export interface JobShare { job: PayJob; value: number; team: number; share: number }
export interface MonthPay {
  staffId: number; year: number; month: number;
  shifts: PayShift[]; hours: number; base: number;
  jobs: JobShare[]; commission: number; percent: number;
  total: number; status: PayoutStatus | null;
}

export function monthPay(
  data: { shifts: PayShift[]; jobs: PayJob[] } | undefined,
  person: PayStaff,
  year: number,
  month: number,
  terms: Record<string, PayTerms>,
  payouts: Record<string, PayoutStatus>,
): MonthPay {
  const ym = `${year}-${String(month).padStart(2, "0")}`;
  const shifts = (data?.shifts ?? []).filter((s) => s.staff_id === person.id && s.shift_date.startsWith(ym));
  const hours = shifts.reduce((a, s) => a + shiftHours(s.start_time, s.end_time), 0);
  const type = person.payment_type || "hourly";
  const base =
    type === "hourly" ? (person.hourly_rate ?? 0) * hours
    : type === "daily" ? (person.daily_rate ?? 0) * shifts.length
    : shifts.length > 0 ? person.monthly_salary ?? 0 : 0;
  const percent = Number(terms[String(person.id)]?.percent ?? 0);
  const jobs: JobShare[] = (data?.jobs ?? [])
    .filter((j) => {
      const d = new Date(j.start_time);
      return d.getFullYear() === year && d.getMonth() + 1 === month && jobTeam(j).includes(person.id);
    })
    .map((job) => {
      const value = jobValue(job), team = Math.max(1, jobTeam(job).length);
      return { job, value, team, share: (value * percent) / 100 / team };
    });
  const commission = jobs.reduce((a, j) => a + j.share, 0);
  const round = (n: number) => Math.round(n * 100) / 100;
  const total = round(base + commission);
  return {
    staffId: person.id, year, month, shifts, hours: round(hours), base: round(base),
    jobs, commission: round(commission), percent, total,
    status: payouts[payoutKey(person.id, year, month)] ?? null,
  };
}

/** Convenience: payroll data plus the settings it depends on. */
export function usePayroll(from: Date, to: Date, enabled = true) {
  const q = usePayrollData(from, to, enabled);
  const terms = usePayTerms();
  const payouts = usePayouts();
  return {
    ...q,
    terms,
    payouts,
    pay: (person: PayStaff, year: number, month: number) => monthPay(q.data, person, year, month, terms, payouts),
  };
}

/** "24,00 € / h + 10% of jobs" in the interface language. */
export function payTermsLabel(p: PayStaff, terms: Record<string, PayTerms>, t: TFunction): string {
  const type = p.payment_type || "hourly";
  const base =
    type === "monthly" && p.monthly_salary ? `${formatMoney(p.monthly_salary, undefined, 0)} / ${t("staffCard.month")}`
    : type === "daily" && p.daily_rate ? `${formatMoney(p.daily_rate, undefined, 0)} / ${t("staffCard.shift")}`
    : type === "hourly" && p.hourly_rate ? `${formatMoney(p.hourly_rate)} / ${t("staffCard.hour")}`
    : "";
  const pct = Number(terms[String(p.id)]?.percent ?? 0);
  const extra = pct ? t("pay.percentOfJobs", { pct }) : "";
  if (!base && !extra) return t("pay.notSet");
  return [base, extra].filter(Boolean).join(" + ");
}

export const payTypeLabel = (type: string | null | undefined, t: TFunction) =>
  t(`pay.type.${type || "hourly"}`);

export const monthName = (year: number, month: number, form: "long" | "short" = "long") => {
  const s = new Date(year, month - 1, 1).toLocaleDateString(currentLocaleTag(), { month: form });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
