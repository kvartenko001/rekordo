import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import { db } from "@/shared/api/db";
import { orderStaff } from "@/core/staff/lib/order";
import { cn } from "@/shared/lib/utils";

interface StaffLite { id: number; name: string; position: string | null; staff_code: string | null; role: string | null }

export const useStaffList = () => useQuery({
  queryKey: ["staff-lite"],
  staleTime: 60_000,
  queryFn: async () => {
    const { data, error } = await db.from("staff").select("id, name, position, staff_code, role");
    if (error) throw error;
    return orderStaff((data ?? []) as StaffLite[]);
  },
});

/** People on one booking. Saved with saveTeam(). */
export function TeamPicker({ value, onChange, exclude, disabled }:
  { value: number[]; onChange: (ids: number[]) => void; exclude?: number | null; disabled?: boolean }) {
  const { t } = useTranslation();
  const staff = useStaffList();
  const list = (staff.data ?? []).filter((s) => s.id !== exclude);
  if (!list.length) return null;
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="flex flex-wrap gap-2">
      {list.map((s) => {
        const on = value.includes(s.id);
        return (
          <button key={s.id} type="button" disabled={disabled} onClick={() => toggle(s.id)}
            title={s.position ?? undefined}
            className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
              on ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:border-primary",
              disabled && "opacity-60 cursor-not-allowed")}>
            {on && <Check className="h-3.5 w-3.5" />}{s.name}
          </button>
        );
      })}
      {disabled && <span className="text-xs text-muted-foreground self-center">{t("team.managersOnly")}</span>}
    </div>
  );
}

/** Current team of a booking, ordered by who was added first (the first one is the lead). */
export async function loadTeam(appointmentId: number): Promise<number[]> {
  const { data, error } = await db.from("appointment_staff").select("staff_id, created_at")
    .eq("appointment_id", appointmentId).order("created_at");
  if (error) throw error;
  return (data ?? []).map((r: { staff_id: number }) => Number(r.staff_id));
}

/** Make the booking's team equal to `ids`: adds and removes rows (each change notifies that person). */
export async function saveTeam(appointmentId: number, ids: number[]) {
  const current = await loadTeam(appointmentId);
  const add = ids.filter((id) => !current.includes(id));
  const remove = current.filter((id) => !ids.includes(id));
  if (add.length) {
    const { error } = await db.from("appointment_staff").insert(add.map((staff_id) => ({ appointment_id: appointmentId, staff_id })));
    if (error) throw error;
  }
  if (remove.length) {
    const { error } = await db.from("appointment_staff").delete().eq("appointment_id", appointmentId).in("staff_id", remove);
    if (error) throw error;
  }
}
