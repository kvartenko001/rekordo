import { useEffect, useMemo, useState } from "react";
import { absentOn, useAbsences, ymd } from "@/modules/payroll/lib/absence";
import { KIND_TONE, KindIcon, spanText } from "@/modules/payroll/components/AbsenceBadge";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { Crown, MessageCircle, Pencil, Phone, CarFront, Clock3, Moon } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { formatMoney, currentLocaleTag } from "@/shared/lib/money";
import { supabase } from "@/shared/api/supabase/client";
import { orderStaff, isOwnerStaff } from "@/core/staff/lib/order";
import { StaffProfileDialog } from "@/core/staff/components/StaffProfileDialog";
import { EditStaffDialog } from "@/core/staff/components/EditStaffDialog";
import { Plate } from "@/modules/appointments/components/BookingCard";
import { monthName, payTermsLabel, usePayroll, jobTeam, type PayStaff } from "@/modules/payroll/lib/pay";

type StaffMember = PayStaff & Record<string, unknown>;

interface NextJob {
  id: number; start_time: string; end_time: string; staff_id: number | null; service_type: string | null;
  vehicles: { brand: string; model: string; license_plate: string | null } | null;
  appointment_staff: { staff_id: number }[] | null;
}

interface StaffCardsProps { refreshTrigger: number }

/** Staff cards in the landing's style: who's on shift, this month in numbers, six months of pay, the next car. */
export function StaffCards({ refreshTrigger }: StaffCardsProps) {
  const { t } = useTranslation();
  const now = new Date();
  const from = useMemo(() => new Date(now.getFullYear(), now.getMonth() - 5, 1), [now.getFullYear(), now.getMonth()]); // eslint-disable-line react-hooks/exhaustive-deps
  const to = useMemo(() => new Date(now.getFullYear(), now.getMonth() + 1, 1), [now.getFullYear(), now.getMonth()]); // eslint-disable-line react-hooks/exhaustive-deps
  const payroll = usePayroll(from, to);
  useEffect(() => { if (refreshTrigger) payroll.refetch(); }, [refreshTrigger]); // eslint-disable-line react-hooks/exhaustive-deps
  const staff = useMemo(() => orderStaff((payroll.data?.staff ?? []) as StaffMember[]), [payroll.data]);

  const upcoming = useQuery({
    queryKey: ["staff-next-jobs"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("appointments")
        .select("id, start_time, end_time, staff_id, service_type, vehicles(brand, model, license_plate), appointment_staff(staff_id)")
        .gte("end_time", new Date().toISOString())
        .not("status", "in", "(cancelled,canceled,no_show,completed)")
        .order("start_time").limit(200);
      return (data ?? []) as unknown as NextJob[];
    },
  });

  const todayKey = ymd(new Date());
  const absQ = useAbsences(todayKey, todayKey);
  const outToday = absentOn(absQ.data?.rows, todayKey);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);

  // Other screens link here with ?open=<staff id> to show that person's card.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const id = Number(params.get("open"));
    if (!id || !staff.length) return;
    const m = staff.find((x) => x.id === id);
    if (m) setSelectedStaff(m);
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, params]);

  if (payroll.isLoading) return <div className="py-8 text-center text-muted-foreground">{t("common.loading")}</div>;
  if (staff.length === 0) return <div className="py-8 text-center text-muted-foreground">{t("staffList.empty")}</div>;

  const y = now.getFullYear(), m = now.getMonth() + 1;
  const today = now.toISOString().slice(0, 10);
  const hhmm = now.toTimeString().slice(0, 5);
  const last6 = Array.from({ length: 6 }, (_, i) => { const d = new Date(y, m - 6 + i, 1); return { y: d.getFullYear(), m: d.getMonth() + 1 }; });

  return (
    <>
      <div className="rk-swipe grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {staff.map((p) => {
          const owner = isOwnerStaff(p);
          const month = payroll.pay(p, y, m);
          const history = last6.map((x) => payroll.pay(p, x.y, x.m).total);
          const maxH = Math.max(1, ...history);
          const shiftToday = (payroll.data?.shifts ?? []).find((s) => s.staff_id === p.id && s.shift_date === today);
          const away = outToday.get(p.id);
          const onShift = !away && !!shiftToday && shiftToday.start_time.slice(0, 5) <= hhmm && hhmm <= shiftToday.end_time.slice(0, 5);
          const next = (upcoming.data ?? []).find((j) => jobTeam(j).includes(p.id));
          const digits = (p.phone ?? "").replace(/[^\d]/g, "");
          const initials = p.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
          const skills = (p.skills as string[] | null) ?? [];

          return (
            <div key={p.id} role="button" tabIndex={0}
              onClick={() => setSelectedStaff(p)} onKeyDown={(e) => e.key === "Enter" && setSelectedStaff(p)}
              className={cn("group grid cursor-pointer gap-4 rounded-[22px] border bg-card p-5 text-left transition-colors hover:border-foreground/30",
                owner && "border-accent/60")}
              style={owner ? { boxShadow: "0 0 0 1px hsl(var(--accent) / .35), 0 0 32px -14px hsl(var(--accent))" } : undefined}>

              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5">
                <div className="relative">
                  <Avatar className="h-12 w-12">
                    <AvatarImage src={p.profile_photo || undefined} className="object-cover" />
                    <AvatarFallback className="text-sm font-semibold">{initials}</AvatarFallback>
                  </Avatar>
                  <span title={onShift ? t("staffList.onShift") : t("staffList.offShift")}
                    className={cn("absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-card", onShift ? "bg-accent" : away ? "bg-rose-500" : "bg-muted-foreground/40")} />
                </div>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-lg font-extrabold leading-tight">
                    <span className="truncate">{p.name}</span>
                    {owner && <Crown className="h-4 w-4 shrink-0 text-accent" aria-label={t("role.owner")} />}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {p.job_position || p.position || t(`role.${(p.role || "staff").toLowerCase()}`, { defaultValue: p.role ?? "" })}
                  </p>
                </div>
                <span className="rounded-md border px-2 py-1 font-mono text-[11px] text-muted-foreground">№ {p.staff_code || "—"}</span>
              </div>

              <div className="grid grid-cols-[1fr_1fr_1.5fr] gap-2">
                <Kpi label={t("pay.shifts")} value={String(month.shifts.length)} />
                <Kpi label={t("pay.hours")} value={String(Math.round(month.hours))} />
                <Kpi label={t("staffList.earned")} value={formatMoney(month.total, undefined, 0)} />
              </div>

              <div>
                <div className="flex h-16 items-end gap-1.5">
                  {history.map((v, i) => (
                    <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                      <i className={cn("block w-full rounded-t-[5px] rounded-b-[2px]", i === 5 ? "bg-gradient-to-t from-accent/30 to-accent" : "bg-gradient-to-t from-accent/10 to-accent/45")}
                        style={{ height: `${Math.max(4, (v / maxH) * 100)}%` }} title={formatMoney(v, undefined, 0)} />
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex gap-1.5">
                  {last6.map((x) => <span key={`${x.y}-${x.m}`} className="flex-1 text-center font-mono text-[9.5px] uppercase text-muted-foreground">{monthName(x.y, x.m, "short").replace(".", "")}</span>)}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11.5px] font-semibold text-accent">{payTermsLabel(p, payroll.terms, t)}</span>
                {skills.slice(0, 2).map((s) => <span key={s} className="rounded-full border px-2.5 py-1 text-[11.5px] font-medium">{s}</span>)}
                {skills.length > 2 && <span className="rounded-full border px-2.5 py-1 text-[11.5px] text-muted-foreground">+{skills.length - 2}</span>}
              </div>

              {away ? (
                <div className={cn("flex items-center gap-2.5 rounded-[14px] border px-3.5 py-3 text-xs", KIND_TONE[away.kind])} title={away.reason ?? undefined}>
                  <KindIcon kind={away.kind} className="h-4 w-4" />
                  <span className="font-semibold">{t(`abs.kind.${away.kind}`)}</span><span>· {spanText(away)}</span>
                </div>
              ) : onShift || next ? (
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-[14px] border border-accent/45 bg-gradient-to-r from-[#17200b] to-transparent px-3.5 py-3">
                  <i className="grid h-8 w-8 place-items-center rounded-[10px] bg-accent text-accent-foreground">
                    {next ? <CarFront className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}
                  </i>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <span className="truncate">{next ? (next.vehicles ? `${next.vehicles.brand} ${next.vehicles.model}` : next.service_type) : t("staffList.onShift")}</span>
                      {next?.vehicles?.license_plate && <Plate className="text-[10px]">{next.vehicles.license_plate}</Plate>}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {next
                        ? `${new Date(next.start_time) <= now ? t("staffList.workingNow") : t("staffList.nextCar")} · ${new Date(next.start_time).toLocaleString(currentLocaleTag(), { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`
                        : `${shiftToday!.start_time.slice(0, 5)}–${shiftToday!.end_time.slice(0, 5)}`}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 rounded-[14px] border border-dashed px-3.5 py-3 text-xs text-muted-foreground">
                  <Moon className="h-4 w-4" />{t("staffList.noJobs")}
                </div>
              )}

              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                {digits && (
                  <>
                    <Button asChild size="icon" variant="outline" className="h-9 w-9 rounded-full" title={t("bk.call", { defaultValue: "Call" })}>
                      <a href={`tel:+${digits}`}><Phone className="h-4 w-4" /></a>
                    </Button>
                    <Button asChild size="icon" variant="outline" className="h-9 w-9 rounded-full" title="WhatsApp">
                      <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" /></a>
                    </Button>
                  </>
                )}
                <Button size="icon" variant="ghost" className="h-9 w-9 rounded-full" onClick={() => setEditingStaff(p)} title={t("common.edit")}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button size="sm" className="ml-auto rounded-full" onClick={() => setSelectedStaff(p)}>{t("staffList.open")}</Button>
              </div>
            </div>
          );
        })}
      </div>

      {selectedStaff && (
        <StaffProfileDialog
          staff={selectedStaff as never}
          open={!!selectedStaff}
          onOpenChange={() => setSelectedStaff(null)}
          onStaffUpdated={() => payroll.refetch()}
        />
      )}

      {editingStaff && (
        <EditStaffDialog
          staff={editingStaff as never}
          open={!!editingStaff}
          onOpenChange={() => setEditingStaff(null)}
          onSuccess={() => { payroll.refetch(); setEditingStaff(null); }}
        />
      )}
    </>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-[14px] border bg-muted/30 px-3 py-2.5">
      <p className="truncate text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-1.5 whitespace-nowrap font-mono text-base font-semibold leading-none tabular-nums tracking-tight">{value}</p>
    </div>
  );
}
