import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  Wallet, Gauge, Car, CalendarDays, TrendingUp, PieChart, Users, AlertCircle, Package, Cake, UserPlus, Zap, Trophy, Warehouse, Plus, QrCode, CreditCard, MessageCircle,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { BookingCard, Plate, STATE_PILL, bookingState } from "@/modules/appointments/components/BookingCard";
import { MyJobs } from "@/modules/appointments/components/MyJobs";
import { useStaffList } from "@/modules/appointments/components/TeamPicker";
import type { DashBooking, DashData } from "@/core/dashboard/useDashboardData";

export type Size = "s" | "m" | "l";
export interface WidgetProps { data: DashData; size: Size; openBooking: (id?: number) => void; staffId: number | null }
export interface WidgetDef { id: string; icon: React.ElementType; sizes: Size[]; def: Size; roles?: ("owner" | "manager" | "staff")[]; render: (p: WidgetProps) => React.ReactNode }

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
  const dow = String(((data.today.getDay() + 6) % 7) + 1);
  const open = data.hours?.hours?.[dow];
  const openH = open ? (Number(open[1].slice(0, 2)) + Number(open[1].slice(3)) / 60) - (Number(open[0].slice(0, 2)) + Number(open[0].slice(3)) / 60) : 10;
  const cap = Math.max(1, openH * (data.hours?.capacity ?? 2));
  const tomorrow = data.today.getTime() + 864e5;
  const booked = sum(list.map((b) => {
    const s = Math.max(new Date(b.start_time!).getTime(), data.today.getTime());
    const e = Math.min(b.end_time ? new Date(b.end_time).getTime() : s + 3600e3, tomorrow);
    return Math.max(0, e - s) / 36e5;
  }));
  const done = list.filter((b) => ["done", "ready"].includes(bookingState(b).key)).length;
  const working = list.filter((b) => bookingState(b).key === "work").length;
  return (
    <div className="flex h-full flex-col">
      <Head icon={Gauge} title={t("dash.w.dayLoad")} to="/calendar" />
      <div className={cn("mt-2 flex items-center gap-4", size === "s" && "justify-center")}>
        <Ring value={booked / cap} label={`${Math.round((booked / cap) * 100)}%`} sub={t("dash.booked")} />
        {size !== "s" && (
          <div className="space-y-1.5 text-sm">
            <p><b className="tabular-nums">{list.length}</b> <span className="text-muted-foreground">{t("dash.carsToday")}</span></p>
            <p><b className="tabular-nums text-accent">{working}</b> <span className="text-muted-foreground">{t("cal.state.work").toLowerCase()}</span></p>
            <p><b className="tabular-nums">{done}</b> <span className="text-muted-foreground">{t("dash.doneReady")}</span></p>
            <p className="text-xs text-muted-foreground">{Math.round(booked * 10) / 10} / {Math.round(cap)} {t("dash.hours")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Floor({ data, size, openBooking }: WidgetProps) {
  const { t } = useTranslation();
  const staff = useStaffList();
  const name = (id: number) => staff.data?.find((s) => s.id === id)?.name ?? "?";
  const order = { work: 0, ready: 1, planned: 2, requested: 3, done: 4 } as Record<string, number>;
  const list = live(data.todayBookings).sort((a, b) => (order[bookingState(a).key] ?? 9) - (order[bookingState(b).key] ?? 9) || (a.start_time ?? "").localeCompare(b.start_time ?? ""));
  const shown = list.slice(0, size === "l" ? 6 : 3);
  return (
    <div className="flex h-full flex-col">
      <Head icon={Car} title={t("dash.w.floor")} to="/calendar" right={<span className="inline-flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />{hm(new Date())}</span>} />
      <div className={cn("mt-3 grid gap-2 overflow-hidden", size === "l" && "lg:grid-cols-2")}>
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
    <button type="button" onClick={onClick} className="relative w-full flex items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left hover:border-foreground/30 overflow-hidden">
      <span className="font-mono text-xs text-muted-foreground">{b.start_time ? hm(new Date(b.start_time)) : ""}</span>
      <span className="text-sm font-medium truncate">{b.vehicles ? `${b.vehicles.brand} ${b.vehicles.model}` : b.clients?.name}</span>
      {b.vehicles?.license_plate && <Plate className="hidden sm:inline-block">{b.vehicles.license_plate}</Plate>}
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
  const lanes = [...ids.map((id) => ({ id, name: staff.data?.find((s) => s.id === id)?.name ?? "?", items: list.filter((b) => teamOf(b).includes(id)) })),
    ...(list.some((b) => !teamOf(b).length) ? [{ id: 0, name: t("cal.unassigned"), items: list.filter((b) => !teamOf(b).length) }] : [])];
  const lo = 7, hi = 20, span = (hi - lo) * 60;
  const pos = (iso: string) => { const d = new Date(iso); return Math.max(0, Math.min(1, ((d.getHours() - lo) * 60 + d.getMinutes()) / span)); };
  const now = new Date(), nowP = ((now.getHours() - lo) * 60 + now.getMinutes()) / span;
  return (
    <div className="flex h-full flex-col">
      <Head icon={CalendarDays} title={t("dash.w.timeline")} to="/calendar" />
      <div className="mt-3 flex-1 overflow-y-auto">
        <div className="relative pl-24">
          <div className="flex justify-between text-[10px] font-mono text-muted-foreground mb-1">
            {Array.from({ length: (hi - lo) / 2 + 1 }, (_, i) => <span key={i}>{String(lo + i * 2).padStart(2, "0")}</span>)}
          </div>
          {nowP > 0 && nowP < 1 && <div className="absolute top-5 bottom-0 w-0.5 bg-accent z-10 shadow-[0_0_8px_hsl(var(--accent))]" style={{ left: `calc(6rem + (100% - 6rem) * ${nowP})` }} />}
          {lanes.length === 0 && <p className="text-sm text-muted-foreground py-6 text-center -ml-24">{t("dash.noCarsToday")}</p>}
          {lanes.map((l) => (
            <div key={l.id} className="relative h-10 border-t border-border/60">
              <span className="absolute -left-24 top-1/2 -translate-y-1/2 w-[5.5rem] truncate text-xs">{l.name}</span>
              {l.items.map((b) => {
                const s = pos(b.start_time!), e = b.end_time ? pos(b.end_time) : s + 60 / span;
                const k = bookingState(b).key;
                return (
                  <button key={b.id} type="button" onClick={() => openBooking(b.id)}
                    className={cn("absolute top-1 bottom-1 rounded-md px-2 text-left text-[11px] font-medium truncate border",
                      k === "work" ? "bg-accent/25 border-accent" : k === "ready" ? "bg-accent text-accent-foreground border-accent" : k === "done" ? "bg-muted text-muted-foreground border-transparent" : "bg-card border-border")}
                    style={{ left: `${s * 100}%`, width: `${Math.max(3, (e - s) * 100)}%` }}>
                    {b.vehicles ? `${b.vehicles.brand} ${b.vehicles.model}` : b.clients?.name}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Week({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const days = Array.from({ length: size === "l" ? 7 : 5 }, (_, i) => new Date(data.monday.getTime() + i * 864e5));
  const counts = days.map((d) => live(data.weekBookings).filter((b) => sameDay(new Date(b.start_time!), d)));
  const max = Math.max(1, ...counts.map((c) => c.length));
  return (
    <div className="flex h-full flex-col">
      <Head icon={CalendarDays} title={t("dash.w.week")} to="/calendar" right={t("cal.cars", { count: sum(counts.map((c) => c.length)) })} />
      <div className="mt-3 grid flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d, i) => {
          const isToday = sameDay(d, data.today);
          return (
            <button key={i} type="button" onClick={() => nav("/calendar")}
              className={cn("rounded-xl border p-1.5 flex flex-col items-center text-center hover:border-foreground/30", isToday && "border-accent bg-accent/10")}>
              <span className="text-[10px] uppercase text-muted-foreground">{d.toLocaleDateString(currentLocaleTag(), { weekday: "short" })}</span>
              <span className={cn("text-lg font-bold leading-tight", isToday && "text-accent")}>{d.getDate()}</span>
              <div className="mt-auto w-full h-8 flex items-end"><div className="w-full rounded-sm bg-accent/70" style={{ height: `${(counts[i].length / max) * 100}%`, minHeight: counts[i].length ? 4 : 0 }} /></div>
              <span className="text-[11px] tabular-nums mt-1">{counts[i].length}</span>
              {size === "l" && counts[i][0]?.vehicles && <span className="text-[10px] text-muted-foreground truncate w-full">{counts[i][0].vehicles!.model}</span>}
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
  const total = Math.max(1, sum(by.map((x) => x[1])));
  const shades = [1, 0.65, 0.42, 0.26, 0.16];
  let acc = 0;
  const stops = by.map(([, v], i) => { const s = acc; acc += v / total; return `hsl(var(--accent) / ${shades[Math.min(i, 4)]}) ${s * 360}deg ${acc * 360}deg`; }).join(", ");
  return (
    <div className="flex h-full flex-col">
      <Head icon={PieChart} title={t("dash.w.methods")} to="/payments" />
      <div className="mt-3 flex items-center gap-4">
        <div className="relative h-[84px] w-[84px] shrink-0 rounded-full" style={{ background: by.length ? `conic-gradient(${stops})` : "hsl(var(--muted))" }}>
          <div className="absolute inset-[14px] rounded-full bg-card grid place-items-center text-[11px] font-semibold">{by[0] ? `${Math.round((by[0][1] / total) * 100)}%` : "—"}</div>
        </div>
        {size !== "s" ? (
          <ul className="space-y-1 text-xs min-w-0 flex-1">
            {by.slice(0, 4).map(([k, v], i) => (
              <li key={k} className="flex items-center gap-2"><i className="h-2 w-2 rounded-sm" style={{ background: `hsl(var(--accent) / ${shades[Math.min(i, 4)]})` }} />
                <span className="truncate">{t(`payments.method.${k}`, { defaultValue: k })}</span><span className="ml-auto tabular-nums text-muted-foreground">{money0(v)}</span></li>
            ))}
            {!by.length && <li className="text-muted-foreground">{t("dash.noPayments")}</li>}
          </ul>
        ) : <p className="text-xs text-muted-foreground">{by[0] ? t(`payments.method.${by[0][0]}`, { defaultValue: by[0][0] }) : t("dash.noPayments")}</p>}
      </div>
    </div>
  );
}

function OnShift({ data, size }: WidgetProps) {
  const { t } = useTranslation();
  const staff = useStaffList();
  const people = data.shifts.map((s) => ({ ...s, name: staff.data?.find((x) => x.id === s.staff_id)?.name ?? "?" }));
  return (
    <div className="flex h-full flex-col">
      <Head icon={Users} title={t("dash.w.onShift")} to="/work-shifts" right={`${people.length}/${staff.data?.length ?? 0}`} />
      {people.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("dash.nobodyOnShift")}</p>
        : size === "s" ? (
          <div className="mt-3 flex -space-x-2">{people.slice(0, 5).map((p) => <span key={p.staff_id} className="ring-2 ring-card rounded-full"><Initials name={p.name} on /></span>)}</div>
        ) : (
          <ul className="mt-3 space-y-2 overflow-hidden">
            {people.slice(0, 5).map((p) => (
              <li key={p.staff_id} className="flex items-center gap-2.5 text-sm"><Initials name={p.name} on /><span className="truncate">{p.name}</span>
                <span className="ml-auto font-mono text-xs text-muted-foreground">{p.start_time.slice(0, 5)}–{p.end_time.slice(0, 5)}</span></li>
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
                <div className="flex justify-between gap-2"><span className="truncate">{i.name}</span><span className="tabular-nums text-amber-500 whitespace-nowrap">{i.quantity ?? 0} {i.unit ?? ""}</span></div>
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
  const soon = data.clients.filter((c) => c.date_of_birth).map((c) => {
    const b = new Date(c.date_of_birth!);
    let next = new Date(data.today.getFullYear(), b.getMonth(), b.getDate());
    if (next < data.today) next = new Date(data.today.getFullYear() + 1, b.getMonth(), b.getDate());
    return { ...c, next, days: Math.round((next.getTime() - data.today.getTime()) / 864e5) };
  }).filter((c) => c.days <= 14).sort((a, b) => a.days - b.days);
  return (
    <div className="flex h-full flex-col">
      <Head icon={Cake} title={t("dash.w.birthdays")} to="/clients" />
      {soon.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("dash.noBirthdays")}</p> : (
        <ul className="mt-3 space-y-2 overflow-hidden">
          {soon.slice(0, size === "s" ? 2 : 4).map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => nav(`/chats`)} className="w-full flex items-center gap-2 text-sm text-left hover:text-accent">
                <span className="truncate">{c.name}</span>
                <span className={cn("ml-auto text-xs whitespace-nowrap", c.days === 0 ? "text-accent font-semibold" : "text-muted-foreground")}>
                  {c.days === 0 ? t("dash.today") : c.next.toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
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
  { id: "floor", icon: Car, sizes: ["m", "l"], def: "m", render: (p) => <Floor {...p} /> },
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
