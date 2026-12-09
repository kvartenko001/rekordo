import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/shared/api/supabase/client";
import type { CardBooking } from "@/modules/appointments/components/BookingCard";

export interface DashBooking extends CardBooking {
  staff_id: number | null;
  appointment_staff: { staff_id: number }[];
}
export interface DashPayment { amount: number | null; payment_method: string | null; payment_date: string; appointments: { service_type: string | null } | null }

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const BOOKING = "id, start_time, end_time, status, readiness_status, service_type, price, staff_id, clients(name), vehicles(brand, model, license_plate), services(name, duration_minutes), appointment_staff(staff_id)";

/** Everything the home screen widgets show, loaded once and refreshed every two minutes. */
export function useDashboardData() {
  return useQuery({
    queryKey: ["dashboard"],
    refetchInterval: 120_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const today = startOfToday(), tomorrow = addDays(today, 1), monday = mondayOf(today);
      const from60 = addDays(today, -60);
      const todayIso = today.toLocaleDateString("sv-SE");
      const [week, pays, done, clients, vehicles, shifts, stock, hours] = await Promise.all([
        supabase.from("appointments").select(BOOKING).gte("start_time", addDays(monday, -1).toISOString()).lt("start_time", addDays(monday, 7).toISOString()).order("start_time"),
        supabase.from("payments").select("amount, payment_method, payment_date, appointments(service_type)").gte("payment_date", from60.toISOString()),
        supabase.from("appointments").select("id, price, start_time, payments(id)").eq("status", "completed").gte("start_time", from60.toISOString()),
        supabase.from("clients").select("id, name, date_of_birth, created_at"),
        supabase.from("vehicles").select("id", { count: "exact", head: true }),
        supabase.from("shifts").select("staff_id, start_time, end_time").eq("shift_date", todayIso),
        supabase.from("warehouse_items").select("id, name, quantity, unit, min_stock_level, low_stock_at"),
        supabase.from("booking_settings" as never).select("hours, capacity").maybeSingle(),
      ]);
      const bookings = ((week.data ?? []) as unknown as DashBooking[]);
      const overlapsToday = (b: DashBooking) => {
        if (!b.start_time) return false;
        const s = new Date(b.start_time).getTime(), e = b.end_time ? new Date(b.end_time).getTime() : s + 3600e3;
        return s < tomorrow.getTime() && e > today.getTime();
      };
      return {
        today, monday,
        todayBookings: bookings.filter(overlapsToday),
        weekBookings: bookings.filter((b) => b.start_time && new Date(b.start_time) >= monday),
        payments: (pays.data ?? []) as unknown as DashPayment[],
        unpaid: ((done.data ?? []) as unknown as { id: number; price: number | null; payments: { id: number }[] }[]).filter((a) => !a.payments?.length),
        clients: (clients.data ?? []) as unknown as { id: number; name: string; date_of_birth: string | null; created_at: string | null }[],
        vehicleCount: vehicles.count ?? 0,
        shifts: (shifts.data ?? []) as { staff_id: number; start_time: string; end_time: string }[],
        stock: ((stock.data ?? []) as { id: number; name: string; quantity: number | null; unit: string | null; min_stock_level: number | null; low_stock_at: number | null }[])
          .filter((i) => (i.quantity ?? 0) <= Math.max(i.min_stock_level ?? 0, i.low_stock_at ?? 0) && Math.max(i.min_stock_level ?? 0, i.low_stock_at ?? 0) > 0),
        hours: (hours.data as { hours: Record<string, [string, string] | null>; capacity: number } | null) ?? null,
      };
    },
  });
}
export type DashData = NonNullable<ReturnType<typeof useDashboardData>["data"]>;
