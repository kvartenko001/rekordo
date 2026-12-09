import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/shared/api/supabase/client";

export type Mode = "day" | "month" | "year";

export interface RJob {
  id: number; start_time: string; end_time: string | null; status: string | null;
  price: number | null; actual_cost: number | null; estimated_cost: number | null; service_type: string | null;
  client_id: number | null; staff_id: number | null;
  services: { name: string } | null; clients: { name: string } | null;
  vehicles: { brand: string; model: string; license_plate: string | null } | null;
  appointment_staff: { staff_id: number }[] | null;
  payments: { amount: number | null; payment_method: string | null }[] | null;
}
export interface RPay { amount: number | null; payment_method: string | null; payment_date: string; appointment_id: number | null }
export interface RShift { staff_id: number | null; shift_date: string; start_time: string; end_time: string; staff: { id: number; name: string; phone: string | null; job_position: string | null } | null }

export const jobValue = (j: Pick<RJob, "actual_cost" | "price" | "estimated_cost">) => Number(j.actual_cost ?? j.price ?? j.estimated_cost ?? 0);
export const jobTeam = (j: Pick<RJob, "appointment_staff" | "staff_id">) =>
  j.appointment_staff?.length ? j.appointment_staff.map((x) => Number(x.staff_id)) : j.staff_id ? [Number(j.staff_id)] : [];
export const normMethod = (m: string | null | undefined) => {
  const v = (m ?? "other").toLowerCase();
  return v === "certificate" || v === "gift_certificate" ? "gift" : v;
};

/** The period around a date: a day, a month or a year; plus the one before it, to compare. */
export function periodOf(mode: Mode, at: Date) {
  const d = new Date(at); d.setHours(0, 0, 0, 0);
  if (mode === "day") return { from: d, to: new Date(d.getTime() + 864e5), prevFrom: new Date(d.getTime() - 864e5) };
  if (mode === "month") { const f = new Date(d.getFullYear(), d.getMonth(), 1); return { from: f, to: new Date(d.getFullYear(), d.getMonth() + 1, 1), prevFrom: new Date(d.getFullYear(), d.getMonth() - 1, 1) }; }
  const f = new Date(d.getFullYear(), 0, 1);
  return { from: f, to: new Date(d.getFullYear() + 1, 0, 1), prevFrom: new Date(d.getFullYear() - 1, 0, 1) };
}
export const shiftPeriod = (mode: Mode, at: Date, step: number) => {
  const d = new Date(at);
  if (mode === "day") d.setDate(d.getDate() + step);
  else if (mode === "month") { d.setDate(1); d.setMonth(d.getMonth() + step); }
  else d.setFullYear(d.getFullYear() + step);
  return d;
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Jobs, payments, shifts and new clients for the period and the one before it. */
export function useReport(mode: Mode, at: Date) {
  const p = periodOf(mode, at);
  return useQuery({
    queryKey: ["report", mode, iso(p.from)],
    queryFn: async () => {
      const [jobs, pays, shifts, clients] = await Promise.all([
        supabase.from("appointments")
          .select("id, start_time, end_time, status, price, actual_cost, estimated_cost, service_type, client_id, staff_id, services(name), clients(name), vehicles(brand, model, license_plate), appointment_staff(staff_id), payments(amount, payment_method)")
          .gte("start_time", p.prevFrom.toISOString()).lt("start_time", p.to.toISOString()).order("start_time"),
        supabase.from("payments").select("amount, payment_method, payment_date, appointment_id")
          .gte("payment_date", p.prevFrom.toISOString()).lt("payment_date", p.to.toISOString()),
        supabase.from("shifts").select("staff_id, shift_date, start_time, end_time, staff(id, name, phone, job_position)")
          .gte("shift_date", iso(p.from)).lt("shift_date", iso(p.to)),
        supabase.from("clients").select("id, created_at").gte("created_at", p.prevFrom.toISOString()).lt("created_at", p.to.toISOString()),
      ]);
      const inCur = (s: string) => new Date(s) >= p.from && new Date(s) < p.to;
      const allJobs = (jobs.data ?? []) as unknown as RJob[];
      const allPays = (pays.data ?? []) as unknown as RPay[];
      const allClients = (clients.data ?? []) as { id: number; created_at: string }[];
      return {
        ...p,
        jobs: allJobs.filter((j) => inCur(j.start_time)),
        prevJobs: allJobs.filter((j) => !inCur(j.start_time)),
        pays: allPays.filter((x) => inCur(x.payment_date)),
        prevPays: allPays.filter((x) => !inCur(x.payment_date)),
        shifts: (shifts.data ?? []) as unknown as RShift[],
        newClients: allClients.filter((c) => inCur(c.created_at)).length,
        prevNewClients: allClients.filter((c) => !inCur(c.created_at)).length,
      };
    },
  });
}
