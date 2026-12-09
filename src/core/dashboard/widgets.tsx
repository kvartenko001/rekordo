import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/shared/api/db";
import { tierName } from "@/modules/loyalty/lib/loyalty";
import { BirthdayDialog } from "@/core/dashboard/BirthdayDialog";
import { absentOn, useAbsences, ymd } from "@/modules/payroll/lib/absence";
import { KIND_TONE, KindIcon } from "@/modules/payroll/components/AbsenceBadge";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  Wallet, Gauge, Car, CalendarDays, TrendingUp, PieChart, Users, AlertCircle, Package, Cake, UserPlus, Zap, Trophy, Warehouse, Plus, QrCode, CreditCard, MessageCircle, UserCog, Gift, Check,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { BookingCard, Plate, STATE_PILL, bookingState } from "@/modules/appointments/components/BookingCard";
import { MyJobs } from "@/modules/appointments/components/MyJobs";
import { useStaffList } from "@/modules/appointments/components/TeamPicker";
import type { DashBooking, DashData } from "@/core/dashboard/useDashboardData";

export type Size = "s" | "m" | "l";
export interface WidgetProps { data: DashData; size: Size; openBooking: (id?: number) => void; staffId: number | null }
export interface WidgetDef { id: string; icon: React.ElementType; sizes: Size[]; def: Size; roles?: ("owner" | "manager" | "staff")[]; tall?: boolean; render: (p: WidgetProps) => React.ReactNode }

const CLOSED = ["canceled", "cancelled", "no_show"];
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const hm = (d: Date) => d.toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const money0 = (v: number) => formatMoney(v, undefined, 0);
const teamOf = (b: DashBooking) => (b.appointment_staff?.length ? b.appointment_staff.map((x) => Number(x.staff_id)) : b.staff_id ? [b.staff_id] : []);
const live = (bs: DashBooking[]) => bs.filter((b) => !CLOSED.includes(b.status ?? "") && b.status !== "requested");
const dayRevenue = (data: DashData, d: Date) => sum(data.payments.filter((p) => sameDay(new Date(p.payment_date), d)).map((p) => Number(p.amount ?? 0)));

/* ---------- small building blocks ---------- */
function Head({ icon: Icon, title, right, to }: { icon: React.ElementType; title: string; right?: React.ReactNode; to?: string }) {
  const nav = useNavigate();
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <Icon className="h-3.5 w-3.5" />
      {to ? <button type="button" onClick={() => nav(to)} className="font-medium hover:text-foreground">{title}</button> : <span className="font-medium">{title}</span>}
      <span className="ml-auto">{right}</span>
    </div>
  );
}
const Big = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn("text-3xl font-bold tracking-tight tabular-nums leading-none", className)}>{children}</div>
);
function Ring({ value, label, sub }: { value: number; label: string; sub?: string }) {
  const r = 34, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative h-[92px] w-[92px] shrink-0">
      <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
        <circle cx="42" cy="42" r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="9" />
        <circle cx="42" cy="42" r={r} fill="none" stroke="hsl(var(--accent))" strokeWidth="9" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: "stroke-dashoffset 1s ease" }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div><div className="text-xl font-bold tabular-nums leading-none">{label}</div>{sub && <div className="text-[10px] text-muted-foreground mt-0.5">{sub}</div>}</div>
      </div>
    </div>
  );
}
const Initials = ({ name, on }: { name: string; on?: boolean }) => (
  <span title={name} className={cn("h-8 w-8 shrink-0 rounded-full grid place-items-center text-[11px] font-semibold", on ? "bg-accent text-accent-foreground" : "bg-muted")}>
    {name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()}
  </span>
);

/* ---------- widgets ---------- */
function RevenueToday({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const today = dayRevenue(data, data.today);
  const lastWeek = dayRevenue(data, new Date(data.today.getTime() - 7 * 864e5));
  const days = Array.from({ length: 7 }, (_, i) => new Date(data.today.getTime() - (6 - i) * 864e5));
  const vals = days.map((d) => dayRevenue(data, d)), max = Math.max(1, ...vals);
  const diff = lastWeek ? ((today - lastWeek) / lastWeek) * 100 : null;
  return (
    <div className="flex h-full flex-col">
      <Head icon={Wallet} title={t("dash.w.revenueToday")} to="/finance" />
      <Big className="mt-3">{money0(today)}</Big>
      <p className={cn("mt-1 text-xs", diff == null ? "text-muted-foreground" : diff >= 0 ? "text-emerald-500" : "text-destructive")}>
        {diff == null ? t("dash.noCompare") : t("dash.vsLastWeek", { pct: `${diff >= 0 ? "+" : ""}${diff.toFixed(0)}` })}
      </p>
      <div className="mt-auto flex items-end gap-1">
        {vals.map((v, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-1">
            <div className={cn("w-full rounded-sm", i === 6 ? "bg-accent" : "bg-accent/30")} style={{ height: Math.max(4, (v / max) * (size === "s" ? 36 : 48)) }} title={money0(v)} />
            {size !== "s" && <span className="text-[9px] text-muted-foreground uppercase">{days[i].toLocaleDateString(currentLocaleTag(), { weekday: "narrow" })}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function DayLoad({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const list = live(data.todayBookings);
  const st = list.map((b) => bookingState(b).key);
  const n = (k: string) => st.filter((x) => x === k).length;
  const finished = n("done") + n("ready");
  const bays = data.hours?.capacity ?? 0;
  const busy = n("work");
  const rows: [string, number, string][] = [
    [t("dash.st.planned"), n("planned"), "bg-muted-foreground/40"],
    [t("dash.st.work"), busy, "bg-accent/60"],
    [t("dash.st.ready"), n("ready"), "bg-accent"],
    [t("dash.st.done"), n("done"), "bg-muted"],
  ];
  return (
    <div className="flex h-full flex-col">
      <Head icon={Gauge} title={t("dash.w.dayLoad")} to="/calendar" />
      <div className={cn("mt-2 flex items-center gap-4", size === "s" && "justify-center")}>
        <Ring value={list.length ? finished / list.length : 0} label={`${finished}/${list.length}`} sub={t("dash.finished")} />
        {size !== "s" && (
          <ul className="min-w-0 flex-1 space-y-1 text-sm">
            {rows.map(([label, v, dot]) => (
              <li key={label} className="flex items-center gap-2"><i className={cn("h-2 w-2 rounded-full", dot)} /><span className="text-muted-foreground">{label}</span><b className="ml-auto tabular-nums">{v}</b></li>
            ))}
          </ul>
        )}
      </div>
      {bays > 0 && (
        <div className="mt-auto pt-2">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="truncate">{t("dash.baysNow")}</span><span className="shrink-0 tabular-nums"><b className="text-foreground">{Math.min(busy, bays)}</b> / {bays}</span>
          </div>
          <div className="mt-1 flex gap-1">{Array.from({ length: bays }, (_, i) => <i key={i} className={cn("h-1.5 flex-1 rounded-full", i < busy ? "bg-accent" : "bg-muted")} />)}</div>
        </div>
      )}
    </div>
  );
}

function Floor({ data, size, openBooking }: WidgetProps) {
  const { t } = useTranslation();
  const staff = useStaffList();
  const name = (id: number) => staff.data?.find((s) => s.id === id)?.name ?? "?";
  const order = { work: 0, ready: 1, planned: 2, requested: 3, done: 4 } as Record<string, number>;
  const list = live(data.todayBookings).sort((a, b) => (order[bookingState(a).key] ?? 9) - (order[bookingState(b).key] ?? 9) || (a.start_time ?? "").localeCompare(b.start_time ?? ""));
  const shown = size === "l" ? list.slice(0, 6) : list;
  return (
    <div className="flex h-full flex-col">
      <Head icon={Car} title={t("dash.w.floor")} to="/calendar" right={<span className="inline-flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />{hm(new Date())}</span>} />
      <div className={cn("mt-3 grid min-h-0 flex-1 content-start gap-2", size === "l" ? "overflow-hidden lg:grid-cols-2" : "-mr-1 overflow-y-auto pr-1")}>
        {shown.length === 0 && <p className="text-sm text-muted-foreground py-6 text-center">{t("dash.noCarsToday")}</p>}
        {shown.map((b) => size === "l"
          ? <BookingCard key={b.id} b={b} team={teamOf(b).map(name)} onClick={() => openBooking(b.id)} />
          : <FloorRow key={b.id} b={b} onClick={() => openBooking(b.id)} />)}
      </div>
      {list.length > shown.length && <p className="mt-auto pt-2 text-xs text-muted-foreground">{t("dash.more", { count: list.length - shown.length })}</p>}
    </div>
  );
}

/** One line per car: time, car, plate, status, with the progress as the row's underline. */
function FloorRow({ b, onClick }: { b: DashBooking; onClick: () => void }) {
  const { t } = useTranslation();
  const st = bookingState(b);
  return (
    <button type="button" onClick={onClick} className="relative flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl border px-3 py-2.5 text-left hover:border-foreground/30">
      <span className="shrink-0 font-mono text-xs text-muted-foreground">{b.start_time ? hm(new Date(b.start_time)) : ""}</span>
      <span className="min-w-0 truncate text-sm font-medium">{b.vehicles ? `${b.vehicles.brand} ${b.vehicles.model}` : b.clients?.name}</span>
      {b.vehicles?.license_plate && <Plate className="hidden shrink-0 sm:inline-block">{b.vehicles.license_plate}</Plate>}
      <span className={cn("ml-auto shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold", STATE_PILL[st.key])}>{t(`cal.state.${st.key}`)}</span>
      {(st.key === "work" || st.key === "ready") && <span className="absolute left-0 bottom-0 h-0.5 bg-accent" style={{ width: `${st.progress * 100}%` }} />}
    </button>
  );
}

function Timeline({ data, openBooking }: WidgetProps) {
  const { t } = useTranslation();
  const staff = useStaffList();
  const list = live(data.todayBookings);
  const ids = Array.from(new Set(list.flatMap(teamOf)));
  const todayKey = ymd(new Date());
  const out = absentOn(useAbsences(todayKey, todayKey).data?.rows, todayKey);
  const lanes = [...ids.map((id) => ({ id, name: staff.data?.find((s) => s.id === id)?.name ?? "?", items: list.filter((b) => teamOf(b).includes(id)) })),
    ...(list.some((b) => !teamOf(b).length) ? [{ id: 0, name: t("cal.unassigned"), items: list.filter((b) => !teamOf(b).length) }] : [])];
  // Hours shown: opening hours, widened to fit every booking of the day.
  const dow = String(((data.today.getDay() + 6) % 7) + 1);
  const open = data.hours?.hours?.[dow];
  const hourOf = (iso: string, end = false) => { const d = new Date(iso); return sameDay(d, data.today) ? d.getHours() + (end && d.getMinutes() ? 1 : 0) : end ? 24 : 0; };
  let lo = open ? Number(open[0].slice(0, 2)) : 8, hi = open ? Math.ceil(Number(open[1].slice(0, 2)) + Number(open[1].slice(3)) / 60) : 19;
  for (const b of list) { lo = Math.min(lo, hourOf(b.start_time!)); hi = Math.max(hi, b.end_time ? hourOf(b.end_time, true) : hourOf(b.start_time!) + 1); }
  lo = Math.max(0, lo); hi = Math.min(24, Math.max(hi, lo + 4));
  const span = (hi - lo) * 60;
  const pos = (iso: string) => { const d = new Date(iso); const m = sameDay(d, data.today) ? (d.getHours() - lo) * 60 + d.getMinutes() : d < data.today ? 0 : span; return Math.max(0, Math.min(1, m / span)); };
  const now = new Date(), nowP = ((now.getHours() - lo) * 60 + now.getMinutes()) / span;
  const step = hi - lo > 10 ? 2 : 1;
  // Bookings that overlap within one person's lane go on separate rows.
  const rowsOf = (items: DashBooking[]) => {
    const rows: DashBooking[][] = [];
    for (const b of [...items].sort((a, c) => a.start_time!.localeCompare(c.start_time!))) {
      const r = rows.find((row) => new Date(row[row.length - 1].end_time ?? row[row.length - 1].start_time!).getTime() <= new Date(b.start_time!).getTime());
      if (r) r.push(b); else rows.push([b]);
    }
    return rows;
  };
  return (
    <div className="flex h-full flex-col">
      <Head icon={CalendarDays} title={t("dash.w.timeline")} to="/calendar" right={t("cal.cars", { count: list.length })} />
      {lanes.length === 0 ? <p className="m-auto text-sm text-muted-foreground">{t("dash.noCarsToday")}</p> : (
        <div className="-mx-1 mt-3 flex min-h-0 flex-1 flex-col overflow-x-auto px-1">
        <div className="flex min-h-0 min-w-[620px] flex-1 flex-col md:min-w-0">
          <div className="relative ml-28 h-4 font-mono text-[10px] text-muted-foreground">
            {Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => {
              const x = (i * step * 60) / span;
              return <span key={i} className="absolute top-0 whitespace-nowrap" style={{ left: `${x * 100}%`, transform: `translateX(${x === 0 ? "0" : x >= 1 ? "-100%" : "-50%"})` }}>{String(lo + i * step).padStart(2, "0")}:00</span>;
            })}
          </div>
          <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
            {nowP > 0 && nowP < 1 && <div className="pointer-events-none absolute bottom-0 top-0 z-10 w-0.5 bg-accent shadow-[0_0_8px_hsl(var(--accent))]" style={{ left: `calc(7rem + (100% - 7rem) * ${nowP})` }} />}
            {lanes.map((l) => {
              const rows = rowsOf(l.items);
              return (
                <div key={l.id} className="flex min-h-[52px] flex-1 items-stretch border-t border-border/60 first:border-t-0" style={{ flexGrow: rows.length }}>
                  <div className="sticky left-0 z-20 flex w-28 shrink-0 items-center gap-2 bg-card pr-2">
                    <Initials name={l.name} />
                    <span className="min-w-0"><span className={cn("block truncate text-xs font-medium", out.has(l.id) && "text-rose-500 line-through")}>{l.name.split(" ")[0]}</span>
                      <span className={cn("block text-[10px]", out.has(l.id) ? "text-rose-500" : "text-muted-foreground")}>{out.has(l.id) ? t(`abs.kind.${out.get(l.id)!.kind}`) : t("cal.cars", { count: l.items.length })}</span></span>
                  </div>
                  <div className="relative flex flex-1 flex-col gap-1 py-1.5">
                    {rows.map((row, ri) => (
                      <div key={ri} className="relative min-h-[36px] flex-1">
                        {row.map((b) => {
                          const sp = pos(b.start_time!), ep = b.end_time ? pos(b.end_time) : sp + 60 / span;
                          const k = bookingState(b).key;
                          const label = b.vehicles ? b.vehicles.model : b.clients?.name ?? "";
                          return (
                            <button key={b.id} type="button" onClick={() => openBooking(b.id)}
                              title={`${hm(new Date(b.start_time!))}–${b.end_time ? hm(new Date(b.end_time)) : ""} · ${b.vehicles ? `${b.vehicles.brand} ${b.vehicles.model}` : ""} · ${b.services?.name ?? b.service_type ?? ""}`}
                              className={cn("absolute inset-y-0 flex min-w-0 flex-col justify-center overflow-hidden rounded-lg border px-2 text-left leading-tight",
                                k === "work" ? "border-accent bg-accent/20" : k === "ready" ? "border-accent bg-accent text-accent-foreground" : k === "done" ? "border-transparent bg-muted text-muted-foreground" : "border-border bg-card")}
                              style={{ left: `${sp * 100}%`, width: `max(${Math.max(0, (ep - sp) * 100)}%, 26px)` }}>
                              <span className="truncate text-[11px] font-semibold">{label}</span>
                              <span className={cn("truncate font-mono text-[10px]", k === "ready" ? "text-accent-foreground/70" : "text-muted-foreground")}>{hm(new Date(b.start_time!))}{b.end_time ? `–${hm(new Date(b.end_time))}` : ""}</span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        </div>
      )}
    </div>
  );
}

function Week({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const days = Array.from({ length: size === "l" ? 7 : 5 }, (_, i) => new Date(data.monday.getTime() + i * 864e5));
  const per = days.map((d) => live(data.weekBookings).filter((b) => sameDay(new Date(b.start_time!), d)));
  const bays = Math.max(1, data.hours?.capacity ?? 2);
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return (
    <div className="flex h-full flex-col">
      <Head icon={CalendarDays} title={t("dash.w.week")} to="/calendar" right={t("cal.cars", { count: sum(per.map((c) => c.length)) })} />
      <div className="mt-3 grid min-h-0 flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d, i) => {
          const isToday = sameDay(d, data.today), past = d < data.today && !isToday;
          const dow = String(((d.getDay() + 6) % 7) + 1);
          const open = data.hours?.hours?.[dow];
          const openH = open ? Number(open[1].slice(0, 2)) + Number(open[1].slice(3)) / 60 - Number(open[0].slice(0, 2)) - Number(open[0].slice(3)) / 60 : 10;
          const hrs = sum(per[i].map((b) => Math.max(0.5, ((b.end_time ? new Date(b.end_time).getTime() : new Date(b.start_time!).getTime() + 36e5) - new Date(b.start_time!).getTime()) / 36e5)));
          const load = Math.min(1, hrs / Math.max(1, openH * bays));
          const money = sum(per[i].map((b) => Number(b.price ?? 0)));
          return (
            <button key={i} type="button" onClick={() => nav(`/calendar?date=${ymd(d)}`)}
              className={cn("flex min-w-0 flex-col rounded-xl border p-2 text-left transition-colors hover:border-foreground/30", isToday && "border-accent bg-accent/10", past && "opacity-55")}>
              <span className="flex items-baseline justify-between gap-1">
                <span className="text-[10px] uppercase text-muted-foreground">{d.toLocaleDateString(currentLocaleTag(), { weekday: "short" })}</span>
                <span className={cn("text-sm font-bold", isToday && "text-accent")}>{d.getDate()}</span>
              </span>
              <span className="mt-1.5 font-mono text-2xl font-semibold leading-none tabular-nums">{per[i].length}</span>
              <span className="text-[10px] text-muted-foreground">{t("dash.carsShort")}</span>
              {size === "l" && (
                <span className="mt-1 space-y-0.5">{per[i].slice(0, 2).map((b) => <span key={b.id} className="block truncate text-[10px]">{b.vehicles?.model ?? b.clients?.name}</span>)}</span>
              )}
              <span className="mt-auto pt-1.5">
                <span className="block truncate font-mono text-[10px] text-muted-foreground">{money ? money0(money) : "—"}</span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted" title={`${Math.round(load * 100)}%`}>
                  <i className={cn("block h-full rounded-full", load > 0.85 ? "bg-amber-400" : "bg-accent")} style={{ width: `${load * 100}%` }} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Revenue30({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const days = Array.from({ length: 30 }, (_, i) => new Date(data.today.getTime() - (29 - i) * 864e5));
  const series = days.map((d) => ({ d: d.toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" }), v: dayRevenue(data, d) }));
  const total = sum(series.map((x) => x.v));
  const prev = sum(Array.from({ length: 30 }, (_, i) => dayRevenue(data, new Date(data.today.getTime() - (59 - i) * 864e5))));
  const diff = prev ? ((total - prev) / prev) * 100 : null;
  return (
    <div className="flex h-full flex-col">
      <Head icon={TrendingUp} title={t("dash.w.revenue30")} to="/finance" />
      <div className="mt-2 flex items-baseline gap-2">
        <Big>{money0(total)}</Big>
        {diff != null && <span className={cn("text-xs", diff >= 0 ? "text-emerald-500" : "text-destructive")}>{diff >= 0 ? "+" : ""}{diff.toFixed(0)}%</span>}
      </div>
      <div className={cn("mt-auto -mx-1", size === "l" ? "h-40" : "h-16")}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={series} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
            <defs><linearGradient id="dashRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity={0.5} /><stop offset="100%" stopColor="hsl(var(--accent))" stopOpacity={0} /></linearGradient></defs>
            <Tooltip formatter={(v: number) => money0(v)} labelFormatter={(_, p) => p?.[0]?.payload?.d ?? ""} contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12 }} />
            <Area type="monotone" dataKey="v" stroke="hsl(var(--accent))" strokeWidth={2} fill="url(#dashRev)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Methods({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const month = data.payments.filter((p) => { const d = new Date(p.payment_date); return d.getMonth() === data.today.getMonth() && d.getFullYear() === data.today.getFullYear(); });
  const by = Object.entries(month.reduce<Record<string, number>>((a, p) => { const k = (p.payment_method ?? "other").toLowerCase(); a[k] = (a[k] ?? 0) + Number(p.amount ?? 0); return a; }, {}))
    .sort((a, b) => b[1] - a[1]);
  const total = sum(by.map((x) => x[1]));
  const shades = [1, 0.62, 0.4, 0.24, 0.14];
  const [shown, setShown] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(id); }, []);
  const [hover, setHover] = useState<number | null>(null);
  const big = size !== "s";
  const R = 15.915, GAP = by.length > 1 ? 1.2 : 0;
  let acc = 0;
  const segs = by.map(([k, v], i) => { const pct = total ? (v / total) * 100 : 0; const s = { k, v, pct, start: acc }; acc += pct; return { ...s, i }; });
  const focus = hover != null ? segs[hover] : segs[0];
  return (
    <div className="flex h-full flex-col">
      <Head icon={PieChart} title={t("dash.w.methods")} to="/payments" right={total ? money0(total) : null} />
      <div className={cn("mt-2 flex min-h-0 flex-1 items-center", big ? "gap-5" : "justify-center")}>
        <div className={cn("relative shrink-0", big ? "h-[124px] w-[124px]" : "h-[96px] w-[96px]")}>
          <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
            <circle cx="21" cy="21" r={R} fill="none" stroke="hsl(var(--muted))" strokeWidth="5.5" />
            {segs.map((sg) => (
              <circle key={sg.k} cx="21" cy="21" r={R} fill="none" pathLength={100}
                stroke={`hsl(var(--accent) / ${shades[Math.min(sg.i, 4)]})`} strokeWidth={hover === sg.i ? 7 : 5.5}
                strokeDasharray={`${shown ? Math.max(0, sg.pct - GAP) : 0} ${100}`} strokeDashoffset={-sg.start}
                onMouseEnter={() => setHover(sg.i)} onMouseLeave={() => setHover(null)}
                style={{ transition: `stroke-dasharray 0.9s cubic-bezier(.2,.8,.2,1) ${sg.i * 0.15}s, stroke-width .2s`, cursor: "pointer" }} />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            {focus ? (
              <div>
                <div className={cn("font-mono font-semibold leading-none tabular-nums", big ? "text-xl" : "text-base")}>{Math.round(focus.pct)}%</div>
                <div className="mt-1 max-w-[70px] truncate text-[10px] text-muted-foreground">{t(`payments.method.${focus.k}`, { defaultValue: focus.k })}</div>
              </div>
            ) : <span className="text-xs text-muted-foreground">—</span>}
          </div>
        </div>
        {big && (
          <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
            {segs.slice(0, 5).map((sg) => (
              <li key={sg.k} onMouseEnter={() => setHover(sg.i)} onMouseLeave={() => setHover(null)}
                className={cn("rounded-lg px-2 py-1 transition-colors", hover === sg.i && "bg-muted/60")}>
                <div className="flex items-center gap-2">
                  <i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: `hsl(var(--accent) / ${shades[Math.min(sg.i, 4)]})` }} />
                  <span className="truncate">{t(`payments.method.${sg.k}`, { defaultValue: sg.k })}</span>
                  <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">{Math.round(sg.pct)}%</span>
                  <span className="w-20 text-right font-mono text-xs tabular-nums">{money0(sg.v)}</span>
                </div>
              </li>
            ))}
            {!segs.length && <li className="text-muted-foreground">{t("dash.noPayments")}</li>}
          </ul>
        )}
      </div>
    </div>
  );
}

function OnShift({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const staff = useStaffList();
  const todayKey = ymd(new Date());
  const abs = useAbsences(todayKey, todayKey);
  const out = absentOn(abs.data?.rows, todayKey);
  // people who reported sick or are off today don't count as on shift, even if their shift is in the schedule
  const people = data.shifts.filter((s) => !out.has(Number(s.staff_id))).map((s) => ({ ...s, name: staff.data?.find((x) => x.id === s.staff_id)?.name ?? "?" }));
  return (
    <div className="flex h-full flex-col">
      <Head icon={Users} title={t("dash.w.onShift")} to="/work-shifts" right={`${people.length}/${staff.data?.length ?? 0}`} />
      {out.size > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {[...out.values()].map((a) => (
            <span key={a.id} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]", KIND_TONE[a.kind])} title={a.reason ?? undefined}>
              <KindIcon kind={a.kind} className="h-3 w-3" />{a.staff?.name} · {t(`abs.kind.${a.kind}`)}
            </span>
          ))}
        </div>
      )}
      {people.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("dash.nobodyOnShift")}</p>
        : size === "s" ? (
          <div className="mt-3 flex -space-x-2">{people.slice(0, 5).map((p) => <span key={p.staff_id} className="ring-2 ring-card rounded-full"><Initials name={p.name} on /></span>)}</div>
        ) : (
          <ul className="-mr-1 mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
            {people.map((p) => (
              <li key={p.staff_id}>
                <Link to={`/staff?open=${p.staff_id}`} className="flex items-center gap-2.5 rounded-lg px-1 py-1 text-sm hover:bg-muted/50">
                  <Initials name={p.name} on /><span className="truncate">{p.name}</span>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">{p.start_time.slice(0, 5)}–{p.end_time.slice(0, 5)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}

function Unpaid({ data }: WidgetProps) {
  const { t } = useTranslation();
  const total = sum(data.unpaid.map((a) => Number(a.price ?? 0)));
  return (
    <div className="flex h-full flex-col">
      <Head icon={AlertCircle} title={t("dash.w.unpaid")} to="/finance" />
      <Big className={cn("mt-3", total > 0 && "text-amber-500")}>{money0(total)}</Big>
      <p className="mt-1 text-xs text-muted-foreground">{data.unpaid.length ? t("dash.unpaidJobs", { count: data.unpaid.length }) : t("dash.allPaid")}</p>
    </div>
  );
}

function LowStock({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col">
      <Head icon={Package} title={t("dash.w.lowStock")} to="/warehouse" right={data.stock.length ? <span className="text-amber-500 font-semibold">{data.stock.length}</span> : null} />
      {data.stock.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("dash.stockOk")}</p> : (
        <ul className="mt-3 space-y-2 overflow-hidden">
          {data.stock.slice(0, size === "s" ? 2 : 4).map((i) => {
            const min = Math.max(i.min_stock_level ?? 0, i.low_stock_at ?? 0) || 1;
            return (
              <li key={i.id} className="text-xs">
                <div className="flex justify-between gap-2"><span className="truncate">{i.name}</span><span className="tabular-nums text-amber-500 whitespace-nowrap">{t("dash.leftOf", { n: i.quantity ?? 0, min, unit: i.unit ?? "" })}</span></div>
                <div className="mt-1 h-1 rounded-full bg-muted overflow-hidden"><div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, ((i.quantity ?? 0) / min) * 100)}%` }} /></div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Birthdays({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [open, setOpen] = useState<number | null>(null);
  const year = data.today.getFullYear();
  // clients (with their loyalty tier and whether they were congratulated this year) and the team
  const q = useQuery({
    queryKey: ["birthdays"],
    staleTime: 60_000,
    queryFn: async () => {
      const [cl, st] = await Promise.all([
        db.from("clients").select("id, name, date_of_birth, custom_fields, client_cards(card_type)").not("date_of_birth", "is", null),
        db.from("staff").select("id, name, date_of_birth").not("date_of_birth", "is", null),
      ]);
      type C = { id: number; name: string; date_of_birth: string; custom_fields: { birthday?: Record<string, unknown> } | null; client_cards: { card_type: string | null } | { card_type: string | null }[] | null };
      return {
        clients: ((cl.data ?? []) as C[]).map((c) => {
          const cc = Array.isArray(c.client_cards) ? c.client_cards[0] : c.client_cards;
          return { key: `c${c.id}`, id: c.id, name: c.name, dob: c.date_of_birth, staff: false, tier: cc?.card_type ?? null, done: !!c.custom_fields?.birthday?.[String(year)] };
        }),
        staff: st.error ? [] : ((st.data ?? []) as { id: number; name: string; date_of_birth: string }[]).map((p) => ({ key: `s${p.id}`, id: p.id, name: p.name, dob: p.date_of_birth, staff: true, tier: null as string | null, done: false })),
      };
    },
  });
  const soon = [...(q.data?.clients ?? data.clients.filter((c) => c.date_of_birth).map((c) => ({ key: `c${c.id}`, id: c.id, name: c.name, dob: c.date_of_birth!, staff: false, tier: null as string | null, done: false }))), ...(q.data?.staff ?? [])]
    .map((c) => {
      const b = new Date(c.dob + "T12:00:00");
      let next = new Date(year, b.getMonth(), b.getDate());
      if (next < data.today) next = new Date(year + 1, b.getMonth(), b.getDate());
      return { ...c, next, days: Math.round((next.getTime() - data.today.getTime()) / 864e5) };
    }).filter((c) => c.days <= 14).sort((a, b) => a.days - b.days || Number(a.staff) - Number(b.staff));
  return (
    <div className="flex h-full flex-col">
      <Head icon={Cake} title={t("dash.w.birthdays")} to="/clients" right={soon.length ? String(soon.length) : undefined} />
      {soon.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("dash.noBirthdays")}</p> : (
        <ul className="-mr-1 mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1">
          {soon.map((c) => (
            <li key={c.key}>
              <button type="button" onClick={() => (c.staff ? nav(`/staff?open=${c.id}`) : setOpen(c.id))}
                className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left text-sm hover:bg-muted/50">
                <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold",
                  c.staff ? "bg-sky-500/15 text-sky-600 dark:text-sky-300" : "bg-accent/15 text-accent")} title={c.staff ? t("bday.staff") : t("bday.client")}>
                  {c.staff ? <UserCog className="h-3.5 w-3.5" /> : <Gift className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0 truncate">{c.name}</span>
                {size !== "s" && (c.staff
                  ? <span className="shrink-0 rounded-full border border-sky-500/40 px-1.5 text-[10px] text-sky-600 dark:text-sky-300">{t("bday.staff")}</span>
                  : c.tier && <span className="shrink-0 rounded-full border border-accent/40 px-1.5 text-[10px] text-accent">{tierName(c.tier)}</span>)}
                {c.done && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
                <span className={cn("ml-auto whitespace-nowrap text-xs", c.days === 0 ? "font-semibold text-accent" : "text-muted-foreground")}>
                  {c.days === 0 ? t("dash.today") : c.next.toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open != null && <BirthdayDialog clientId={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Clients({ data }: WidgetProps) {
  const { t } = useTranslation();
  const fresh = data.clients.filter((c) => c.created_at && new Date(c.created_at) >= new Date(data.today.getFullYear(), data.today.getMonth(), 1)).length;
  return (
    <div className="flex h-full flex-col">
      <Head icon={UserPlus} title={t("dash.w.clients")} to="/clients" />
      <Big className="mt-3">{data.clients.length}</Big>
      <p className="mt-1 text-xs text-muted-foreground">{t("dash.newThisMonth", { count: fresh })} · {t("dash.carsTotal", { count: data.vehicleCount })}</p>
    </div>
  );
}

function Quick({ openBooking }: WidgetProps) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const items = [
    { icon: Plus, label: t("cal.newBooking"), on: () => openBooking(), main: true },
    { icon: QrCode, label: t("nav.myShift"), on: () => nav("/my-shift") },
    { icon: CreditCard, label: t("nav.payments"), on: () => nav("/payments") },
    { icon: MessageCircle, label: t("nav.chats"), on: () => nav("/chats") },
  ];
  return (
    <div className="flex h-full flex-col">
      <Head icon={Zap} title={t("dash.w.quick")} />
      <div className="mt-3 grid flex-1 grid-cols-4 gap-2">
        {items.map((it) => (
          <button key={it.label} type="button" onClick={it.on}
            className={cn("rounded-xl border flex flex-col items-center justify-center gap-1.5 p-2 text-center text-[11px] font-medium leading-tight hover:border-foreground/30", it.main && "bg-accent text-accent-foreground border-accent")}>
            <it.icon className="h-5 w-5" />{it.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function TopServices({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const month = data.payments.filter((p) => { const d = new Date(p.payment_date); return d.getMonth() === data.today.getMonth() && d.getFullYear() === data.today.getFullYear(); });
  const by = Object.entries(month.reduce<Record<string, number>>((a, p) => { const k = p.appointments?.service_type ?? "—"; a[k] = (a[k] ?? 0) + Number(p.amount ?? 0); return a; }, {}))
    .sort((a, b) => b[1] - a[1]).slice(0, size === "l" ? 6 : 3);
  const max = Math.max(1, ...by.map((x) => x[1]));
  return (
    <div className="flex h-full flex-col">
      <Head icon={Trophy} title={t("dash.w.topServices")} to="/finance" />
      <ul className="mt-3 space-y-2.5 overflow-hidden">
        {by.length === 0 && <li className="text-sm text-muted-foreground">{t("dash.noPayments")}</li>}
        {by.map(([k, v]) => (
          <li key={k} className="text-xs">
            <div className="flex justify-between gap-2"><span className="truncate">{k}</span><span className="tabular-nums font-medium">{money0(v)}</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full bg-accent rounded-full" style={{ width: `${(v / max) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NextCar({ data, openBooking }: WidgetProps) {
  const { t } = useTranslation();
  const now = Date.now();
  const next = live(data.weekBookings).filter((b) => new Date(b.start_time!).getTime() > now).sort((a, b) => a.start_time!.localeCompare(b.start_time!))[0];
  return (
    <div className="flex h-full flex-col">
      <Head icon={Warehouse} title={t("dash.w.nextCar")} />
      {!next ? <p className="mt-3 text-sm text-muted-foreground">{t("dash.noneThisWeek")}</p> : (
        <button type="button" onClick={() => openBooking(next.id)} className="mt-3 text-left">
          <div className="text-xs text-muted-foreground">{new Date(next.start_time!).toLocaleDateString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short" })} · {hm(new Date(next.start_time!))}</div>
          <div className="mt-1 font-semibold leading-tight">{next.vehicles ? `${next.vehicles.brand} ${next.vehicles.model}` : next.clients?.name}</div>
          {next.vehicles?.license_plate && <Plate className="mt-1.5">{next.vehicles.license_plate}</Plate>}
          <div className="mt-1.5 text-xs text-muted-foreground truncate">{next.services?.name ?? next.service_type}</div>
        </button>
      )}
    </div>
  );
}

function Jobs({ staffId }: WidgetProps) {
  return staffId ? <div className="h-full overflow-y-auto -m-4"><MyJobs staffId={staffId} /></div> : null;
}

export const WIDGETS: WidgetDef[] = [
  { id: "revenueToday", icon: Wallet, sizes: ["s", "m"], def: "s", roles: ["owner", "manager"], render: (p) => <RevenueToday {...p} /> },
  { id: "dayLoad", icon: Gauge, sizes: ["s", "m"], def: "s", render: (p) => <DayLoad {...p} /> },
  { id: "unpaid", icon: AlertCircle, sizes: ["s"], def: "s", roles: ["owner", "manager"], render: (p) => <Unpaid {...p} /> },
  { id: "nextCar", icon: Warehouse, sizes: ["s"], def: "s", render: (p) => <NextCar {...p} /> },
  { id: "floor", icon: Car, sizes: ["m", "l"], def: "m", tall: true, render: (p) => <Floor {...p} /> },
  { id: "week", icon: CalendarDays, sizes: ["m", "l"], def: "m", render: (p) => <Week {...p} /> },
  { id: "timeline", icon: CalendarDays, sizes: ["l"], def: "l", render: (p) => <Timeline {...p} /> },
  { id: "revenue30", icon: TrendingUp, sizes: ["m", "l"], def: "m", roles: ["owner", "manager"], render: (p) => <Revenue30 {...p} /> },
  { id: "methods", icon: PieChart, sizes: ["s", "m"], def: "m", roles: ["owner", "manager"], render: (p) => <Methods {...p} /> },
  { id: "topServices", icon: Trophy, sizes: ["m", "l"], def: "m", roles: ["owner", "manager"], render: (p) => <TopServices {...p} /> },
  { id: "onShift", icon: Users, sizes: ["s", "m"], def: "m", render: (p) => <OnShift {...p} /> },
  { id: "lowStock", icon: Package, sizes: ["s", "m"], def: "s", render: (p) => <LowStock {...p} /> },
  { id: "birthdays", icon: Cake, sizes: ["s", "m"], def: "s", render: (p) => <Birthdays {...p} /> },
  { id: "clients", icon: UserPlus, sizes: ["s"], def: "s", render: (p) => <Clients {...p} /> },
  { id: "quick", icon: Zap, sizes: ["m"], def: "m", render: (p) => <Quick {...p} /> },
  { id: "myJobs", icon: Car, sizes: ["l"], def: "l", render: (p) => <Jobs {...p} /> },
];

export const DEFAULT_LAYOUT: Record<"owner" | "manager" | "staff", { id: string; size: Size }[]> = {
  owner: [
    { id: "revenueToday", size: "s" }, { id: "dayLoad", size: "s" }, { id: "unpaid", size: "s" }, { id: "nextCar", size: "s" },
    { id: "floor", size: "m" }, { id: "week", size: "m" },
    { id: "timeline", size: "l" },
    { id: "revenue30", size: "m" }, { id: "methods", size: "m" },
    { id: "onShift", size: "m" }, { id: "lowStock", size: "s" }, { id: "birthdays", size: "s" },
  ],
  manager: [
    { id: "dayLoad", size: "s" }, { id: "nextCar", size: "s" }, { id: "unpaid", size: "s" }, { id: "lowStock", size: "s" },
    { id: "floor", size: "m" }, { id: "week", size: "m" }, { id: "timeline", size: "l" }, { id: "onShift", size: "m" }, { id: "quick", size: "m" },
  ],
  staff: [
    { id: "nextCar", size: "s" }, { id: "dayLoad", size: "s" }, { id: "quick", size: "m" },
    { id: "myJobs", size: "l" }, { id: "floor", size: "m" }, { id: "onShift", size: "m" },
  ],
};
