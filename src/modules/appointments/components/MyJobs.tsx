import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Car, Users } from "lucide-react";
import { db } from "@/shared/api/db";
import { currentLocaleTag } from "@/shared/lib/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { useStaffList } from "@/modules/appointments/components/TeamPicker";

interface Job {
  appointments: {
    id: number; start_time: string | null; end_time: string | null; status: string | null; readiness_status: string | null;
    service_type: string | null; special_instructions: string | null;
    vehicles: { brand: string; model: string; license_plate: string } | null;
    clients: { name: string } | null;
    appointment_staff: { staff_id: number }[];
  } | null;
}

const dayKey = (d: Date) => d.toLocaleDateString("sv-SE"); // yyyy-mm-dd in local time
const fmt = (iso: string | null, o: Intl.DateTimeFormatOptions) => (iso ? new Date(iso).toLocaleString(currentLocaleTag(), o) : "");

/** The cars this person works on in the next two weeks, grouped by day, with colleagues on the same car. */
export function MyJobs({ staffId }: { staffId: number }) {
  const { t } = useTranslation();
  const staff = useStaffList();
  const name = (id: number) => staff.data?.find((s) => s.id === Number(id))?.name ?? "?";

  const jobs = useQuery({
    queryKey: ["my-jobs", staffId],
    refetchInterval: 120_000,
    queryFn: async () => {
      const from = new Date(); from.setHours(0, 0, 0, 0);
      const to = new Date(from.getTime() + 15 * 864e5);
      const { data, error } = await db.from("appointment_staff")
        .select("appointments!inner(id, start_time, end_time, status, readiness_status, service_type, special_instructions, vehicles(brand, model, license_plate), clients(name), appointment_staff(staff_id))")
        .eq("staff_id", staffId)
        .gte("appointments.start_time", from.toISOString())
        .lt("appointments.start_time", to.toISOString())
        .not("appointments.status", "in", "(canceled,no_show)");
      if (error) throw error;
      return ((data ?? []) as unknown as Job[]).map((j) => j.appointments!).filter(Boolean)
        .sort((a, b) => (a.start_time ?? "").localeCompare(b.start_time ?? ""));
    },
  });

  const today = dayKey(new Date());
  const tomorrow = dayKey(new Date(Date.now() + 864e5));
  const groups = new Map<string, NonNullable<Job["appointments"]>[]>();
  for (const a of jobs.data ?? []) {
    const k = a.start_time ? dayKey(new Date(a.start_time)) : "";
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  const label = (k: string) => k === today ? t("myJobs.today") : k === tomorrow ? t("myJobs.tomorrow")
    : new Date(`${k}T12:00:00`).toLocaleDateString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long" });
  const hours = (jobs.data ?? []).reduce((h, a) => h + (a.start_time && a.end_time ? Math.min(12, (Date.parse(a.end_time) - Date.parse(a.start_time)) / 36e5) : 0), 0);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base flex items-center gap-2"><Car className="h-4 w-4" />{t("myJobs.title")}</CardTitle>
        {(jobs.data?.length ?? 0) > 0 && (
          <span className="text-sm text-muted-foreground">{t("myJobs.summary", { count: jobs.data!.length, hours: Math.round(hours * 10) / 10 })}</span>
        )}
      </CardHeader>
      <CardContent className="space-y-5">
        {!jobs.isLoading && !jobs.data?.length && <p className="text-sm text-muted-foreground">{t("myJobs.empty")}</p>}
        {[...groups.entries()].map(([k, list]) => (
          <div key={k} className="space-y-2">
            <div className={`text-sm font-semibold ${k === today || k === tomorrow ? "text-accent" : "text-muted-foreground"} capitalize`}>{label(k)}</div>
            {list.map((a) => {
              const mates = a.appointment_staff.map((r) => Number(r.staff_id)).filter((id) => id !== Number(staffId));
              return (
                <div key={a.id} className="rounded-lg border p-3 grid grid-cols-[64px_1fr] gap-3">
                  <div className="tabular-nums text-sm">
                    <div className="font-semibold">{fmt(a.start_time, { hour: "2-digit", minute: "2-digit" })}</div>
                    <div className="text-muted-foreground">{fmt(a.end_time, { hour: "2-digit", minute: "2-digit" })}</div>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="font-medium flex flex-wrap items-center gap-2">
                      {a.vehicles ? `${a.vehicles.brand} ${a.vehicles.model}` : "—"}
                      {a.vehicles?.license_plate && <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-muted">{a.vehicles.license_plate}</span>}
                      {a.readiness_status && a.readiness_status !== "not_started" && (
                        <Badge variant="secondary" className="text-xs">{t(`status.readiness.${a.readiness_status}`)}</Badge>
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground">{a.service_type}{a.clients?.name ? ` · ${a.clients.name}` : ""}</div>
                    {mates.length > 0 && (
                      <div className="text-sm text-muted-foreground flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{t("myJobs.with", { names: mates.map(name).join(", ") })}</div>
                    )}
                    {a.special_instructions && <div className="text-sm italic text-muted-foreground">“{a.special_instructions}”</div>}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
