import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addDays, addMonths, endOfMonth, endOfWeek, isSameDay, isSameMonth, startOfDay, startOfMonth, startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight, Plus, Globe, Phone, Check, X, Users } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { useMembership } from "@/shared/api/organization";
import { currentLocaleTag } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { readLocal, writeLocal } from "@/shared/api/orgSettings";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { Switch } from "@/shared/ui/switch";
import { useStaffList } from "@/modules/appointments/components/TeamPicker";
import { BookingCard, Plate, bookingState, type CardBooking } from "@/modules/appointments/components/BookingCard";
import { RequestReplyDialog } from "../components/RequestReplyDialog";
import type { RequestRow } from "../lib/requests";
import { BookingSheet, type BookingDefaults } from "@/modules/appointments/components/BookingSheet";
import { toast } from "sonner";
import { absentOn, useAbsences, ymd, type Absence } from "@/modules/payroll/lib/absence";
import { AbsenceStrip, KIND_TONE, KindIcon } from "@/modules/payroll/components/AbsenceBadge";

type View = "day" | "workweek" | "week" | "month";
interface Booking extends CardBooking {
  staff_id: number | null;
  special_instructions: string | null;
  clients: { name: string; phone?: string | null } | null;
  appointment_staff?: { staff_id: number; created_at: string }[];
}

const CLOSED = ["canceled", "cancelled", "no_show"];
/** 24-hour clock in the interface language. */
const hm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "");
const HOUR = 56; // px per hour in the time grids
/** "13:00–16:30", or "13:00 → Wed 13:00" when the job runs into another day. */
const span = (b: { start_time: string | null; end_time: string | null }) => {
  if (!b.start_time) return "";
  const s = new Date(b.start_time), e = b.end_time ? new Date(b.end_time) : null;
  if (!e) return hm(b.start_time);
  return s.toDateString() === e.toDateString() ? `${hm(b.start_time)}–${hm(b.end_time)}`
    : `${hm(b.start_time)} → ${e.toLocaleDateString(currentLocaleTag(), { weekday: "short", day: "numeric" })} ${hm(b.end_time)}`;
};
const VIEW_KEY = "rk.calendarView";

/** Bookings that overlap share the width of the column, side by side. */
function layoutDay(items: Booking[]) {
  const sorted = [...items].sort((a, b) => (a.start_time ?? "").localeCompare(b.start_time ?? ""));
  const out = new Map<number, { col: number; cols: number }>();
  let cluster: Booking[] = [], clusterEnd = 0, colEnds: number[] = [];
  const flush = () => { const n = colEnds.length; cluster.forEach((b) => (out.get(b.id)!.cols = n)); cluster = []; colEnds = []; };
  for (const b of sorted) {
    const s = new Date(b.start_time!).getTime(), e = b.end_time ? new Date(b.end_time).getTime() : s + 3600e3;
    if (cluster.length && s >= clusterEnd) flush();
    let col = colEnds.findIndex((end) => end <= s);
    if (col === -1) { col = colEnds.length; colEnds.push(e); } else colEnds[col] = e;
    out.set(b.id, { col, cols: 1 });
    cluster.push(b); clusterEnd = Math.max(clusterEnd, e);
  }
  flush();
  return out;
}

export default function CalendarPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const staffList = useStaffList();
  const staffName = (id: number) => staffList.data?.find((s) => s.id === Number(id))?.name ?? "?";

  const [view, setViewState] = useState<View>(() => readLocal<{ v: View }>(VIEW_KEY, { v: "workweek" }).v);
  const setView = (v: View) => { setViewState(v); writeLocal(VIEW_KEY, { v }); };
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [selected, setSelected] = useState(() => startOfDay(new Date()));
  const [onlyMine, setOnlyMine] = useState(false);
  // Links from other screens: ?date=YYYY-MM-DD opens that day.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const d = params.get("date");
    if (!d) return;
    const day = startOfDay(new Date(`${d}T12:00:00`));
    if (!isNaN(day.getTime())) { setCursor(day); setSelected(day); setViewState("day"); }
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const [sheet, setSheet] = useState<{ id?: number | null; defaults?: BookingDefaults } | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(i); }, []);

  // visible range for the current view
  const range = useMemo(() => {
    if (view === "day") return { from: cursor, to: addDays(cursor, 1) };
    if (view === "month") return { from: startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 }), to: addDays(endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 }), 1) };
    const ws = startOfWeek(cursor, { weekStartsOn: 1 });
    return { from: ws, to: addDays(ws, view === "workweek" ? 5 : 7) };
  }, [view, cursor]);

  const absQ = useAbsences(ymd(range.from), ymd(addDays(range.to, -1)));
  const outOn = (d: Date) => [...absentOn(absQ.data?.rows, ymd(d)).values()];
  const q = useQuery({
    queryKey: ["calendar", range.from.toISOString(), range.to.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select("id, start_time, end_time, status, readiness_status, service_type, price, staff_id, special_instructions, clients(name, phone), vehicles(brand, model, license_plate), services(name, duration_minutes), appointment_staff(staff_id, created_at)")
        .gte("start_time", range.from.toISOString())
        .lt("start_time", range.to.toISOString())
        .order("start_time");
      if (error) throw error;
      return (data ?? []) as unknown as Booking[];
    },
  });
  const reqQ = useQuery({
    queryKey: ["calendar-requests"],
    queryFn: async () => {
      const { data } = await supabase.from("appointments")
        .select("id, start_time, end_time, status, source, booking_ref, service_type, service_id, price, special_instructions, created_at, custom_fields, client_id, vehicle_id, clients(id, name, phone, email, messenger_app, messenger_username, communication_language), vehicles(brand, model, license_plate), services(name, duration_minutes)")
        .eq("status", "requested").order("start_time");
      return (data ?? []) as unknown as Booking[];
    },
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["calendar"] }); qc.invalidateQueries({ queryKey: ["calendar-requests"] }); };

  const teamOf = (a: Booking) => {
    const ids = [...(a.appointment_staff ?? [])].sort((x, y) => x.created_at.localeCompare(y.created_at)).map((r) => Number(r.staff_id));
    return ids.length ? ids : a.staff_id ? [a.staff_id] : [];
  };
  const all = (q.data ?? []).filter((a) => !onlyMine || (me?.staffId != null && teamOf(a).includes(Number(me.staffId))));
  const onDay = (d: Date) => all.filter((a) => a.start_time && isSameDay(new Date(a.start_time), d));
  const active = (list: Booking[]) => list.filter((a) => !CLOSED.includes(a.status ?? ""));

  const [reply, setReply] = useState<{ r: RequestRow; mode: "accept" | "decline" } | null>(null);
  const decide = (a: Booking, accept: boolean) => setReply({ r: a as unknown as RequestRow, mode: accept ? "accept" : "decline" });

  // working hours shown in the grids: 07–20, stretched to fit early or late jobs
  const hours = useMemo(() => {
    let lo = 7, hi = 20;
    for (const a of all) {
      if (!a.start_time) continue;
      const s = new Date(a.start_time), e = a.end_time ? new Date(a.end_time) : s;
      lo = Math.min(lo, s.getHours());
      if (isSameDay(s, e)) hi = Math.max(hi, e.getHours() + (e.getMinutes() ? 1 : 0));
    }
    return { lo, hi };
  }, [all]);

  const move = (dir: number) => {
    const next = view === "day" ? addDays(cursor, dir) : view === "month" ? addMonths(cursor, dir) : addDays(cursor, 7 * dir);
    setCursor(next);
    if (view === "day" || view === "month") setSelected(view === "day" ? next : startOfMonth(next));
  };
  const today = () => { const d = startOfDay(new Date()); setCursor(d); setSelected(d); };
  const open = (id: number) => setSheet({ id });
  const create = (defaults?: BookingDefaults) => setSheet({ defaults });

  const title = view === "day"
    ? cursor.toLocaleDateString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long" })
    : view === "month"
      ? cursor.toLocaleDateString(currentLocaleTag(), { month: "long", year: "numeric" })
      : `${range.from.toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" })} – ${addDays(range.to, -1).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short", year: "numeric" })}`;

  const requests = reqQ.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-3xl font-bold text-foreground">{t("pages.calendar.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("pages.calendar.subtitle")}</p>
        </div>
        <Button onClick={() => create({ date: selected })} className="rk-fab gap-2 w-full sm:w-auto"><Plus className="h-4 w-4" />{t("cal.newBooking")}</Button>
      </div>

      {requests.length > 0 && (
        <Card className="border-violet-400/60">
          <CardContent className="p-3 md:p-4 space-y-3">
            <div className="flex items-center gap-2 font-semibold"><Globe className="h-4 w-4 text-violet-500" />{t("requests.title", { count: requests.length })}
              <Button size="sm" variant="ghost" className="ml-auto h-7 text-xs" asChild><Link to="/requests">{t("req.all")}</Link></Button></div>
            <div className="rk-swipe rk-swipe-wide grid grid-cols-1 gap-2 lg:grid-cols-2">
              {requests.map((r) => (
                <div key={r.id} className="min-w-0 rounded-xl border p-3 space-y-2">
                  <BookingCard b={r} onClick={() => open(r.id)} className="border-0 p-0 hover:border-0" />
                  {r.special_instructions && <p className="text-sm text-muted-foreground italic">“{r.special_instructions}”</p>}
                  <div className="flex flex-wrap gap-2">
                    {r.clients?.phone && <Button size="sm" variant="ghost" className="gap-1.5" asChild><a href={`tel:${r.clients.phone.replace(/\s/g, "")}`}><Phone className="h-4 w-4" />{r.clients.phone}</a></Button>}
                    <Button size="sm" variant="outline" className="gap-1.5 ml-auto" onClick={() => decide(r, false)}><X className="h-4 w-4" />{t("requests.decline")}</Button>
                    <Button size="sm" className="gap-1.5" onClick={() => decide(r, true)}><Check className="h-4 w-4" />{t("requests.accept")}</Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <AbsenceStrip from={range.from} to={addDays(range.to, -1)} />

      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => move(-1)} aria-label={t("cal.prev")}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" className="h-9" onClick={today}>{t("cal.today")}</Button>
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => move(1)} aria-label={t("cal.next")}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <h2 className="text-base sm:text-lg font-semibold first-letter:uppercase mr-auto">{title}</h2>
        {me?.staffId != null && (
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Switch checked={onlyMine} onCheckedChange={setOnlyMine} /><Users className="h-4 w-4 text-muted-foreground" />{t("team.onlyMine")}
          </label>
        )}
        <div className="inline-flex rounded-xl border p-1 bg-muted/40" role="tablist">
          {(["day", "workweek", "week", "month"] as View[]).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className={cn("px-3 py-1.5 rounded-lg text-sm font-medium transition-colors", view === v ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {t(`cal.view.${v}`)}
            </button>
          ))}
        </div>
      </div>

      {view === "month" ? (
        <MonthView cursor={cursor} selected={selected} setSelected={setSelected} onDay={onDay} active={active}
          open={open} create={create} teamNames={(a) => teamOf(a).map(staffName)} loading={q.isLoading} />
      ) : view === "day" ? (
        <DayView day={cursor} items={onDay(cursor)} hours={hours} now={now} open={open} create={create}
          lanes={staffList.data ?? []} teamOf={teamOf} staffName={staffName} out={outOn(cursor)} />
      ) : (
        <WeekView days={Array.from({ length: view === "workweek" ? 5 : 7 }, (_, i) => addDays(range.from, i))}
          onDay={onDay} active={active} hours={hours} now={now} open={open} create={create}
          selected={selected} setSelected={setSelected} teamNames={(a) => teamOf(a).map(staffName)} outOn={outOn} />
      )}

      <RequestReplyDialog request={reply?.r ?? null} mode={reply?.mode ?? "accept"} onOpenChange={(o) => !o && setReply(null)} onDone={refresh} />
      <BookingSheet open={!!sheet} onOpenChange={(o) => !o && setSheet(null)} appointmentId={sheet?.id} defaults={sheet?.defaults} onSaved={refresh} />
    </div>
  );
}

/* ---------- shared time grid pieces ---------- */
function HourRail({ hours }: { hours: { lo: number; hi: number } }) {
  return (
    <div className="relative w-12 shrink-0" style={{ height: (hours.hi - hours.lo) * HOUR }}>
      {Array.from({ length: hours.hi - hours.lo }, (_, i) => (
        <div key={i} className="absolute right-2 font-mono text-[11px] text-muted-foreground" style={{ top: i * HOUR + 3 }}>
          {String(hours.lo + i).padStart(2, "0")}:00
        </div>
      ))}
    </div>
  );
}

function Block({ b, top, height, left, width, onClick, team, wide }: { b: Booking; top: number; height: number; left: string; width: string; onClick: () => void; team?: string[]; wide?: boolean }) {
  const { t } = useTranslation();
  const st = bookingState(b);
  const tone = st.key === "work" ? "border-l-accent bg-accent/10" : st.key === "ready" ? "border-l-accent bg-accent/25"
    : st.key === "done" ? "border-l-muted-foreground/40 bg-muted/60 opacity-70" : st.key === "requested" ? "border-l-violet-400 bg-violet-500/10 border-dashed"
    : CLOSED.includes(b.status ?? "") ? "border-l-destructive bg-destructive/5 opacity-50" : "border-l-foreground/30 bg-card";
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={cn("absolute flex flex-col items-stretch justify-start rounded-lg border border-l-[3px] px-2 py-1 text-left overflow-hidden shadow-sm hover:shadow-md hover:z-10 transition-shadow", tone)}
      style={{ top, height: Math.max(height, 26), left, width, zIndex: wide ? 5 : undefined }}>
      <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground"><span className="truncate">{span(b)}</span>
        {team && team.length > 1 && (
          <span className="ml-auto flex shrink-0 -space-x-1.5">
            {team.map((n) => <span key={n} title={n} className="grid h-5 w-5 place-items-center rounded-full border border-background bg-muted font-sans text-[9px] font-semibold text-foreground">{n.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()}</span>)}
          </span>
        )}
        {st.key === "work" && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full bg-accent animate-pulse", !(team && team.length > 1) && "ml-auto")} />}
      </div>
      <div className="text-[13px] font-semibold leading-tight truncate">{b.vehicles ? `${b.vehicles.brand} ${b.vehicles.model}` : b.clients?.name}</div>
      {height > 52 && <div className="text-[11px] text-muted-foreground truncate">{b.services?.name ?? b.service_type}</div>}
      {height > 76 && b.vehicles?.license_plate && <Plate className="mt-1">{b.vehicles.license_plate}</Plate>}
      <span className="sr-only">{t(`cal.state.${st.key}`)}</span>
    </button>
  );
}

const minutesFrom = (iso: string, lo: number) => { const d = new Date(iso); return (d.getHours() - lo) * 60 + d.getMinutes(); };
function blockGeom(b: Booking, day: Date, lo: number, hi: number) {
  const s = new Date(b.start_time!), e = b.end_time ? new Date(b.end_time) : new Date(s.getTime() + 3600e3);
  const startMin = isSameDay(s, day) ? minutesFrom(b.start_time!, lo) : 0;
  const endMin = isSameDay(e, day) ? minutesFrom(e.toISOString(), lo) : (hi - lo) * 60;
  return { top: (Math.max(0, startMin) / 60) * HOUR, height: ((Math.min((hi - lo) * 60, endMin) - Math.max(0, startMin)) / 60) * HOUR };
}

function NowLine({ day, hours, now }: { day: Date; hours: { lo: number; hi: number }; now: number }) {
  const n = new Date(now);
  if (!isSameDay(n, day) || n.getHours() < hours.lo || n.getHours() >= hours.hi) return null;
  return (
    <div className="absolute left-0 right-0 z-20 pointer-events-none" style={{ top: (((n.getHours() - hours.lo) * 60 + n.getMinutes()) / 60) * HOUR }}>
      <div className="h-0.5 bg-accent shadow-[0_0_8px_hsl(var(--accent))]" /><div className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-accent" />
    </div>
  );
}

function slotTime(e: React.MouseEvent<HTMLDivElement>, lo: number) {
  const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
  const mins = Math.max(0, Math.floor(((y / HOUR) * 60) / 30) * 30);
  return `${String(lo + Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

/* ---------- week / work week ---------- */
function WeekView({ days, onDay, active, hours, now, open, create, selected, setSelected, teamNames, outOn }: {
  days: Date[]; onDay: (d: Date) => Booking[]; active: (l: Booking[]) => Booking[]; hours: { lo: number; hi: number }; now: number;
  open: (id: number) => void; create: (d?: BookingDefaults) => void; selected: Date; setSelected: (d: Date) => void; teamNames: (a: Booking) => string[];
  outOn: (d: Date) => Absence[];
}) {
  const { t } = useTranslation();
  const capacityHrs = (hours.hi - hours.lo) * 2; // two bays as a rough day's capacity for the load bar
  const load = (list: Booking[]) => active(list).reduce((h, a) => h + ((a.end_time ? new Date(a.end_time).getTime() : new Date(a.start_time!).getTime() + 3600e3) - new Date(a.start_time!).getTime()) / 36e5, 0);
  const sel = days.find((d) => isSameDay(d, selected)) ?? days[0];
  return (
    <>
      {/* phones: day strip + cards */}
      <div className="md:hidden space-y-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-4 px-4">
          {days.map((d) => {
            const n = active(onDay(d)).length, on = isSameDay(d, sel), isToday = isSameDay(d, new Date());
            return (
              <button key={d.toISOString()} type="button" onClick={() => setSelected(d)}
                className={cn("shrink-0 w-14 rounded-xl border py-2 flex flex-col items-center", on ? "bg-accent text-accent-foreground border-accent" : isToday ? "border-accent/60" : "")}>
                <span className="text-[11px] uppercase opacity-70">{d.toLocaleDateString(currentLocaleTag(), { weekday: "short" })}</span>
                <span className="text-lg font-bold leading-tight">{d.getDate()}</span>
                {outOn(d).length > 0 && <i className="h-1 w-6 rounded-full bg-rose-500/70 mt-0.5" />}
                <span className="flex gap-0.5 h-1.5 mt-0.5">{Array.from({ length: Math.min(n, 4) }, (_, i) => <i key={i} className={cn("h-1.5 w-1.5 rounded-full", on ? "bg-accent-foreground" : "bg-accent")} />)}</span>
              </button>
            );
          })}
        </div>
        <DayList day={sel} items={onDay(sel)} open={open} create={create} teamNames={teamNames} out={outOn(sel)} />
      </div>

      {/* desktop: columns on a time grid */}
      <Card className="hidden md:block overflow-hidden">
        <div className="flex border-b">
          <div className="w-12 shrink-0" />
          {days.map((d) => {
            const list = onDay(d), h = load(list), isToday = isSameDay(d, new Date());
            return (
              <div key={d.toISOString()} className={cn("flex-1 min-w-0 px-2 py-2 border-l", isToday && "bg-accent/5")}>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs uppercase text-muted-foreground">{d.toLocaleDateString(currentLocaleTag(), { weekday: "short" })}</span>
                  <span className={cn("text-lg font-bold", isToday && "text-accent")}>{d.getDate()}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">{t("cal.cars", { count: active(list).length })}</span>
                </div>
                <div className="mt-1.5 h-1 rounded-full bg-muted overflow-hidden" title={t("cal.loadHint", { hours: Math.round(h * 10) / 10 })}>
                  <div className="h-full bg-accent rounded-full" style={{ width: `${Math.min(100, (h / capacityHrs) * 100)}%` }} />
                </div>
                <OutLine list={outOn(d)} />
              </div>
            );
          })}
        </div>
        <div className="flex max-h-[70vh] overflow-y-auto">
          <HourRail hours={hours} />
          {days.map((d) => {
            const list = onDay(d), geo = layoutDay(list.filter((a) => a.start_time));
            return (
              <div key={d.toISOString()} className={cn("relative flex-1 min-w-0 border-l cursor-copy", isSameDay(d, new Date()) && "bg-accent/[0.03]")}
                style={{ height: (hours.hi - hours.lo) * HOUR, backgroundImage: `repeating-linear-gradient(to bottom, hsl(var(--border)) 0 1px, transparent 1px ${HOUR}px)` }}
                onClick={(e) => create({ date: d, time: slotTime(e, hours.lo) })}>
                {list.map((b) => {
                  const g = blockGeom(b, d, hours.lo, hours.hi), l = geo.get(b.id) ?? { col: 0, cols: 1 };
                  return <Block key={b.id} b={b} top={g.top} height={g.height} onClick={() => open(b.id)}
                    left={`calc(${(l.col / l.cols) * 100}% + 3px)`} width={`calc(${100 / l.cols}% - 6px)`} />;
                })}
                <NowLine day={d} hours={hours} now={now} />
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}

/* ---------- day: one lane per person ---------- */
function DayView({ day, items, hours, now, open, create, lanes, teamOf, staffName, out }: {
  day: Date; items: Booking[]; hours: { lo: number; hi: number }; now: number; open: (id: number) => void; create: (d?: BookingDefaults) => void;
  lanes: { id: number; name: string }[]; teamOf: (a: Booking) => number[]; staffName: (id: number) => string; out: Absence[];
}) {
  const outOf = (id: number | null) => out.find((a) => Number(a.staff_id) === id);
  const { t } = useTranslation();
  const busy = new Set(items.flatMap(teamOf));
  // People who share a car sit next to each other, so the job can be drawn once across their columns.
  const people: { id: number; name: string }[] = [];
  for (const p of lanes.filter((x) => busy.has(x.id))) {
    if (!people.some((x) => x.id === p.id)) people.push(p);
    for (const b of items) {
      const tm = teamOf(b);
      if (tm.length > 1 && tm.includes(p.id)) for (const q of lanes) if (tm.includes(q.id) && !people.some((x) => x.id === q.id)) people.push(q);
    }
  }
  const cols: { id: number | null; name: string; list: Booking[] }[] = [
    ...people.map((p) => ({ id: p.id, name: p.name, list: items.filter((a) => teamOf(a).includes(p.id)) })),
    ...(items.some((a) => !teamOf(a).length) || !people.length ? [{ id: null, name: t("cal.unassigned"), list: items.filter((a) => !teamOf(a).length) }] : []),
  ];
  return (
    <>
      <div className="md:hidden"><DayList day={day} items={items} open={open} create={create} teamNames={(a) => teamOf(a).map(staffName)} out={out} /></div>
      <Card className="hidden md:block overflow-hidden">
        <div className="flex border-b">
          <div className="w-12 shrink-0" />
          {cols.map((c) => (
            <div key={c.id ?? "none"} className="flex-1 min-w-[150px] px-3 py-2 border-l flex items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-muted text-[11px] font-semibold grid place-items-center">{c.name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()}</span>
              <span className={cn("text-sm font-medium truncate", outOf(c.id) && "line-through text-rose-500")}>{c.name}</span>
              {outOf(c.id) && <span className={cn("inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px]", KIND_TONE[outOf(c.id)!.kind])} title={outOf(c.id)!.reason ?? undefined}><KindIcon kind={outOf(c.id)!.kind} className="h-3 w-3" />{t(`abs.kind.${outOf(c.id)!.kind}`)}</span>}
              <span className="ml-auto text-[11px] text-muted-foreground">{t("cal.cars", { count: c.list.length })}</span>
            </div>
          ))}
        </div>
        <div className="flex max-h-[72vh] overflow-auto">
          <HourRail hours={hours} />
          {(() => {
            const geos = cols.map((c) => layoutDay(c.list.filter((a) => a.start_time)));
            // For a shared job: the columns it covers, if they are side by side and it has them to itself.
            const merged = new Map<number, { first: number; n: number }>();
            for (const b of items) {
              const idx = cols.map((c, i) => (c.id != null && teamOf(b).includes(c.id) ? i : -1)).filter((i) => i >= 0);
              if (idx.length < 2 || idx[idx.length - 1] - idx[0] !== idx.length - 1) continue;
              if (idx.every((i) => (geos[i].get(b.id)?.cols ?? 1) === 1)) merged.set(b.id, { first: idx[0], n: idx.length });
            }
            return cols.map((c, ci) => {
            const geo = geos[ci];
            return (
              <div key={c.id ?? "none"} className="relative flex-1 min-w-[150px] border-l cursor-copy"
                style={{ height: (hours.hi - hours.lo) * HOUR, backgroundImage: `${outOf(c.id) ? "repeating-linear-gradient(135deg, rgb(244 63 94 / .07) 0 8px, transparent 8px 16px), " : ""}repeating-linear-gradient(to bottom, hsl(var(--border)) 0 1px, transparent 1px ${HOUR}px)` }}
                onClick={(e) => create({ date: day, time: slotTime(e, hours.lo), staffId: c.id })}>
                {c.list.map((b) => {
                  const m = merged.get(b.id);
                  if (m && m.first !== ci) return null;
                  const g = blockGeom(b, day, hours.lo, hours.hi), l = geo.get(b.id) ?? { col: 0, cols: 1 };
                  const names = teamOf(b).map(staffName);
                  return m
                    ? <Block key={b.id} b={b} top={g.top} height={g.height} onClick={() => open(b.id)} team={names} wide
                        left="4px" width={`calc(${m.n * 100}% + ${m.n - 1}px - 8px)`} />
                    : <Block key={b.id} b={b} top={g.top} height={g.height} onClick={() => open(b.id)} team={names}
                        left={`calc(${(l.col / l.cols) * 100}% + 4px)`} width={`calc(${100 / l.cols}% - 8px)`} />;
                })}
                <NowLine day={day} hours={hours} now={now} />
              </div>
            );
          });
          })()}
        </div>
      </Card>
    </>
  );
}

/* ---------- a day's bookings as cards ---------- */
function DayList({ day, items, open, create, teamNames, out = [] }: { day: Date; items: Booking[]; open: (id: number) => void; create: (d?: BookingDefaults) => void; teamNames: (a: Booking) => string[]; out?: Absence[] }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold first-letter:uppercase">{day.toLocaleDateString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long" })}</h3>
        <Button size="sm" variant="ghost" className="gap-1" onClick={() => create({ date: day })}><Plus className="h-4 w-4" />{t("cal.add")}</Button>
      </div>
      <OutLine list={out} />
      {items.length === 0
        ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("cal.empty")}</p>
        : items.map((b) => <BookingCard key={b.id} b={b} team={teamNames(b)} onClick={() => open(b.id)} />)}
    </div>
  );
}

/* ---------- month ---------- */
function MonthView({ cursor, selected, setSelected, onDay, active, open, create, teamNames, loading }: {
  cursor: Date; selected: Date; setSelected: (d: Date) => void; onDay: (d: Date) => Booking[]; active: (l: Booking[]) => Booking[];
  open: (id: number) => void; create: (d?: BookingDefaults) => void; teamNames: (a: Booking) => string[]; loading: boolean;
}) {
  const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
  const weeks = Math.ceil((endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 }).getTime() - start.getTime()) / (7 * 864e5));
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  const max = Math.max(1, ...days.map((d) => active(onDay(d)).length));
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="overflow-hidden">
        <div className="grid grid-cols-7 border-b bg-muted/30">
          {days.slice(0, 7).map((d) => (
            <div key={d.toISOString()} className="px-2 py-2 text-[11px] uppercase text-muted-foreground text-center">{d.toLocaleDateString(currentLocaleTag(), { weekday: "short" })}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const list = onDay(d), n = active(list).length, on = isSameDay(d, selected), isToday = isSameDay(d, new Date());
            return (
              <button key={d.toISOString()} type="button" onClick={() => setSelected(d)}
                className={cn("relative flex flex-col items-stretch justify-start min-h-[64px] md:min-h-[104px] border-b border-r p-1.5 text-left transition-colors hover:bg-muted/40",
                  !isSameMonth(d, cursor) && "opacity-40", on && "ring-2 ring-inset ring-accent")}>
                <span className="absolute inset-0 bg-accent pointer-events-none" style={{ opacity: n ? 0.04 + (n / max) * 0.12 : 0 }} />
                <span className={cn("relative self-start grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-semibold leading-none", isToday && "bg-accent text-accent-foreground")}>{d.getDate()}</span>
                <div className="relative mt-1 space-y-0.5 hidden md:block">
                  {list.slice(0, 3).map((b) => (
                    <div key={b.id} className={cn("truncate rounded px-1 py-0.5 text-[11px]", CLOSED.includes(b.status ?? "") ? "line-through opacity-60" : "bg-background/70")}>
                      <span className="font-mono text-muted-foreground">{hm(b.start_time)}</span>{" "}
                      {b.vehicles ? b.vehicles.model : b.clients?.name}
                    </div>
                  ))}
                  {list.length > 3 && <div className="text-[11px] text-muted-foreground px-1">+{list.length - 3}</div>}
                </div>
                {n > 0 && <span className="relative md:hidden mt-1 flex gap-0.5">{Array.from({ length: Math.min(n, 3) }, (_, i) => <i key={i} className="h-1.5 w-1.5 rounded-full bg-accent" />)}</span>}
              </button>
            );
          })}
        </div>
      </Card>
      <div className="lg:sticky lg:top-4 self-start">
        {loading ? <p className="text-sm text-muted-foreground">…</p> : <DayList day={selected} items={onDay(selected)} open={open} create={create} teamNames={teamNames} />}
      </div>
    </div>
  );
}

/* ---------- who is out that day ---------- */
function OutLine({ list }: { list: Absence[] }) {
  const { t } = useTranslation();
  if (!list.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {list.map((a) => (
        <span key={a.id} className={cn("inline-flex max-w-full items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px]", KIND_TONE[a.kind])}
          title={`${a.staff?.name ?? ""} · ${t(`abs.kind.${a.kind}`)}${a.reason ? ` · ${a.reason}` : ""}`}>
          <KindIcon kind={a.kind} className="h-3 w-3 shrink-0" /><span className="truncate">{a.staff?.name}</span>
        </span>
      ))}
    </div>
  );
}
