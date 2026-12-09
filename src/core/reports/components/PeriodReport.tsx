import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import i18n from "i18next";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { ChevronLeft, ChevronRight, Phone, MessageCircle, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { CountUp, useAppeared } from "@/shared/ui/count-up";
import { useOrgSection } from "@/shared/api/orgSettings";
import { Plate } from "@/modules/appointments/components/BookingCard";
import { BookingSheet } from "@/modules/appointments/components/BookingSheet";
import { usePayroll } from "@/modules/payroll/lib/pay";
import { shiftHours } from "@/modules/payroll/lib/payouts";
import { ExportButtons } from "@/core/reports/components/ExportButtons";
import { exportToCSV, exportToPDF } from "@/core/reports/lib/reportExport";
import { jobTeam, jobValue, normMethod, shiftPeriod, useReport, type Mode, type RJob } from "@/core/reports/lib/useReport";

const money0 = (v: number) => formatMoney(v, undefined, 0);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const SHADES = [1, 0.62, 0.4, 0.24, 0.14];
const CLOSED = ["canceled", "cancelled", "no_show"];

/** One report for a day, a month or a year: money, cars, how people pay, services, team, clients — compared with the period before. */
export function PeriodReport({ mode }: { mode: Mode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [at, setAt] = useState(() => new Date());
  const r = useReport(mode, at);
  const d = r.data;
  const payroll = usePayroll(d?.from ?? new Date(), d?.to ?? new Date(), !!d); // also gives names for people with jobs but no shift
  const { data: exp } = useOrgSection<{ items: { date: string; amount: number; category: string }[] }>("expenses", { items: [] });
  const shown = useAppeared(`${mode}-${d?.from.toISOString()}`);
  const [visit, setVisit] = useState<number | null>(null);

  const s = useMemo(() => {
    if (!d) return null;
    const done = d.jobs.filter((j) => j.status === "completed");
    const prevDone = d.prevJobs.filter((j) => j.status === "completed");
    const revenue = sum(d.pays.map((p) => Number(p.amount ?? 0)));
    const prevRevenue = sum(d.prevPays.map((p) => Number(p.amount ?? 0)));
    const avg = done.length ? sum(done.map(jobValue)) / done.length : 0;
    const prevAvg = prevDone.length ? sum(prevDone.map(jobValue)) / prevDone.length : 0;

    // revenue over time: hours of the day, days of the month, months of the year
    const n = mode === "day" ? 24 : mode === "month" ? new Date(d.from.getFullYear(), d.from.getMonth() + 1, 0).getDate() : 12;
    const slot = (iso: string) => { const x = new Date(iso); return mode === "day" ? x.getHours() : mode === "month" ? x.getDate() - 1 : x.getMonth(); };
    const series = Array.from({ length: n }, (_, i) => ({ i, label: mode === "day" ? `${String(i).padStart(2, "0")}` : mode === "month" ? String(i + 1) : new Date(2026, i, 1).toLocaleDateString(currentLocaleTag(), { month: "short" }).replace(".", ""), v: 0, cars: 0 }));
    for (const p of d.pays) series[slot(p.payment_date)].v += Number(p.amount ?? 0);
    for (const j of done) series[slot(j.start_time)].cars += 1;
    const trimmed = mode === "day" ? series.filter((x) => x.i >= 7 && x.i <= 20) : series;

    const methods = Object.entries(d.pays.reduce<Record<string, number>>((a, p) => { const k = normMethod(p.payment_method); a[k] = (a[k] ?? 0) + Number(p.amount ?? 0); return a; }, {}))
      .sort((a, b) => b[1] - a[1]);

    const services = Object.entries(done.reduce<Record<string, { n: number; v: number }>>((a, j) => {
      const k = j.services?.name ?? j.service_type ?? "—"; a[k] = a[k] ?? { n: 0, v: 0 }; a[k].n++; a[k].v += jobValue(j); return a;
    }, {})).sort((a, b) => b[1].v - a[1].v);

    const clients = Object.values(done.reduce<Record<number, { id: number; name: string; n: number; v: number }>>((a, j) => {
      if (!j.client_id) return a;
      a[j.client_id] = a[j.client_id] ?? { id: j.client_id, name: j.clients?.name ?? "—", n: 0, v: 0 };
      a[j.client_id].n++; a[j.client_id].v += jobValue(j); return a;
    }, {})).sort((a, b) => b.v - a.v);

    // team: cars, value of their share of the jobs, hours from shifts
    const team = new Map<number, { id: number; name: string; phone: string | null; position: string | null; cars: number; value: number; hours: number; shift?: string }>();
    const person = (id: number) => {
      if (!team.has(id)) {
        const sh = d.shifts.find((x) => x.staff_id === id)?.staff;
        team.set(id, { id, name: sh?.name ?? "", phone: sh?.phone ?? null, position: sh?.job_position ?? null, cars: 0, value: 0, hours: 0 });
      }
      return team.get(id)!;
    };
    for (const x of d.shifts) if (x.staff_id) { const p = person(x.staff_id); p.hours += shiftHours(x.start_time, x.end_time); if (mode === "day") p.shift = `${x.start_time.slice(0, 5)}–${x.end_time.slice(0, 5)}`; }
    for (const j of done) { const tm = jobTeam(j); for (const id of tm) { const p = person(id); p.cars++; p.value += jobValue(j) / tm.length; } }

    const expenses = sum(exp.items.filter((e) => e.date >= d.from.toISOString().slice(0, 10) && e.date < d.to.toISOString().slice(0, 10)).map((e) => Number(e.amount)));
    return { done, prevDone, revenue, prevRevenue, avg, prevAvg, series: trimmed, methods, services, clients, team: [...team.values()], expenses };
  }, [d, mode, exp.items]);

  // names for people who had jobs but no shift
  const staffNames = new Map((payroll.data?.staff ?? []).map((p) => [p.id, p]));
  const payTotal = mode === "day" || !payroll.data ? null : sum((payroll.data.staff ?? []).flatMap((p) => {
    const months = mode === "month" ? [d!.from.getMonth() + 1] : Array.from({ length: 12 }, (_, i) => i + 1);
    return months.map((m) => payroll.pay(p, d!.from.getFullYear(), m).total);
  }));

  const title = !d ? "" : mode === "day"
    ? d.from.toLocaleDateString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : mode === "month" ? d.from.toLocaleDateString(currentLocaleTag(), { month: "long", year: "numeric" }) : String(d.from.getFullYear());

  const doExport = (kind: "csv" | "pdf") => {
    if (!d || !s) return;
    const tt = kind === "pdf" ? i18n.getFixedT("en") : t; // PDF fonts have no Cyrillic: the PDF goes out in English
    const data = {
      title: `Rekordo · ${tt(`rep.${mode}`)}`,
      subtitle: kind === "pdf" ? d.from.toLocaleDateString("en-GB", mode === "day" ? { day: "numeric", month: "long", year: "numeric" } : mode === "month" ? { month: "long", year: "numeric" } : { year: "numeric" }) : title,
      metrics: [
        { label: tt("rep.revenue"), value: money0(s.revenue) },
        { label: tt("rep.carsDone"), value: String(s.done.length) },
        { label: tt("rep.avgCheck"), value: money0(s.avg) },
        { label: tt("rep.newClients"), value: String(d.newClients) },
        ...(payTotal != null ? [{ label: tt("rep.payroll"), value: money0(payTotal) }, { label: tt("rep.expenses"), value: money0(s.expenses) }, { label: tt("rep.profit"), value: money0(s.revenue - payTotal - s.expenses) }] : []),
      ],
      paymentBreakdown: s.methods.map(([k, v]) => ({ method: tt(`payments.method.${k}`, { defaultValue: k }), amount: v, count: d.pays.filter((p) => normMethod(p.payment_method) === k).length })),
      additionalData: [
        { headers: [tt("rep.service"), tt("rep.count"), tt("rep.revenue")], rows: s.services.map(([k, x]) => [k, String(x.n), money0(x.v)]) },
        { headers: [tt("rep.person"), tt("rep.cars"), tt("rep.hours"), tt("rep.jobValue")], rows: s.team.map((p) => [p.name || staffNames.get(p.id)?.name || String(p.id), String(p.cars), String(Math.round(p.hours)), money0(p.value)]) },
      ],
    };
    const name = `rekordo-${mode}-${d.from.toISOString().slice(0, mode === "day" ? 10 : mode === "month" ? 7 : 4)}`;
    if (kind === "csv") exportToCSV(data, name); else exportToPDF(data, name);
    toast.success(t("rep.exported"));
  };

  return (
    <div className="space-y-4">
      {/* period */}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => setAt(shiftPeriod(mode, at, -1))} aria-label="←"><ChevronLeft className="h-4 w-4" /></Button>
        <Button variant="outline" onClick={() => setAt(new Date())}>{mode === "day" ? t("rep.today") : mode === "month" ? t("rep.thisMonth") : t("rep.thisYear")}</Button>
        <Button variant="outline" size="icon" onClick={() => setAt(shiftPeriod(mode, at, 1))} aria-label="→"><ChevronRight className="h-4 w-4" /></Button>
        <h2 className="ml-1 text-lg font-semibold first-letter:uppercase">{title}</h2>
        {mode === "day" && <Input type="date" className="ml-auto h-9 w-40" value={at.toISOString().slice(0, 10)} onChange={(e) => e.target.value && setAt(new Date(`${e.target.value}T12:00:00`))} />}
        <div className={cn(mode !== "day" && "ml-auto")}><ExportButtons onExportCSV={() => doExport("csv")} onExportPDF={() => doExport("pdf")} disabled={!s} /></div>
      </div>

      {!d || !s ? <p className="py-16 text-center text-muted-foreground">{t("common.loading")}</p> : (
        <>
          {/* numbers */}
          <div className="rk-kpis grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={t("rep.revenue")} value={s.revenue} money now={s.revenue} prev={s.prevRevenue} vs={t(`rep.vs.${mode}`)} accent />
            <Kpi label={t("rep.carsDone")} value={s.done.length} now={s.done.length} prev={s.prevDone.length} vs={t(`rep.vs.${mode}`)} />
            <Kpi label={t("rep.avgCheck")} value={s.avg} money now={s.avg} prev={s.prevAvg} vs={t(`rep.vs.${mode}`)} />
            <Kpi label={t("rep.newClients")} value={d.newClients} now={d.newClients} prev={d.prevNewClients} vs={t(`rep.vs.${mode}`)} />
          </div>

          {/* profit for months and years */}
          {payTotal != null && (
            <div className="grid-cols-1 grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-4">
              <Mini label={t("rep.revenue")} v={s.revenue} />
              <Mini label={t("rep.payroll")} v={-payTotal} onClick={() => navigate("/salary-calculation")} />
              <Mini label={t("rep.expenses")} v={-s.expenses} onClick={() => navigate("/finance")} />
              <Mini label={t("rep.profit")} v={s.revenue - payTotal - s.expenses} strong />
            </div>
          )}

          {/* over time */}
          <section className="rounded-2xl border bg-card p-4">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-semibold">{t(`rep.trend.${mode}`)}</h3>
              <span className="text-xs text-muted-foreground">{t("cal.cars", { count: s.done.length })}</span>
            </div>
            <div className="mt-3 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.series} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} interval={mode === "month" ? 2 : 0} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .4)" }}
                    contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12 }}
                    formatter={(v: number, k) => (k === "v" ? [money0(v), t("rep.revenue")] : [v, t("rep.cars")])} labelFormatter={(l) => String(l)} />
                  <Bar dataKey="v" radius={[5, 5, 2, 2]} isAnimationActive animationDuration={900}>
                    {s.series.map((x, i) => <Cell key={i} fill={x.v ? "hsl(var(--accent))" : "hsl(var(--muted))"} fillOpacity={x.v ? 0.9 : 0.5} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
            {/* how they pay */}
            <section className="rounded-2xl border bg-card p-4">
              <h3 className="text-sm font-semibold">{t("dash.w.methods")}</h3>
              <MethodDonut entries={s.methods} shown={shown} />
            </section>

            {/* services */}
            <section className="rounded-2xl border bg-card p-4">
              <h3 className="text-sm font-semibold">{t("rep.services")}</h3>
              {s.services.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t("rep.noJobs")}</p> : (
                <ul className="mt-3 space-y-2.5">
                  {s.services.slice(0, 7).map(([k, x], i) => (
                    <li key={k}>
                      <div className="flex items-baseline justify-between gap-2 text-sm"><span className="truncate">{k} <span className="text-xs text-muted-foreground">× {x.n}</span></span><b className="font-mono text-xs">{money0(x.v)}</b></div>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted"><i className="block h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: shown ? `${(x.v / s.services[0][1].v) * 100}%` : 0, transitionDelay: `${i * 60}ms` }} /></span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
            {/* team */}
            <section className="rounded-2xl border bg-card p-4">
              <h3 className="text-sm font-semibold">{mode === "day" ? t("rep.teamToday") : t("rep.team")}</h3>
              {s.team.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t("rep.noTeam")}</p> : (
                <div className="mt-3 grid gap-1.5">
                  {s.team.sort((a, b) => b.value - a.value).map((p) => {
                    const st = staffNames.get(p.id);
                    const name = p.name || st?.name || "—";
                    const pay = mode !== "day" && st ? (mode === "month" ? payroll.pay(st, d.from.getFullYear(), d.from.getMonth() + 1).total : sum(Array.from({ length: 12 }, (_, i) => payroll.pay(st, d.from.getFullYear(), i + 1).total))) : null;
                    const digits = (p.phone ?? st?.phone ?? "").replace(/[^\d]/g, "");
                    return (
                      <div key={p.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[12px] border px-3 py-2.5">
                        <button type="button" onClick={() => navigate(`/staff?open=${p.id}`)} className="grid h-9 w-9 place-items-center rounded-full bg-muted text-xs font-semibold">{name.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase()}</button>
                        <button type="button" onClick={() => navigate(`/staff?open=${p.id}`)} className="min-w-0 text-left">
                          <b className="block truncate text-sm">{name}</b>
                          <small className="block truncate text-xs text-muted-foreground">
                            {[p.shift, t("cal.cars", { count: p.cars }), p.hours ? `${Math.round(p.hours)} ${t("pay.h")}` : null].filter(Boolean).join(" · ")}
                          </small>
                        </button>
                        <span className="flex items-center gap-1.5">
                          {mode === "day" && digits ? (
                            <>
                              <a href={`tel:+${digits}`} className="grid h-8 w-8 place-items-center rounded-full border hover:border-foreground/40"><Phone className="h-3.5 w-3.5" /></a>
                              <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" className="grid h-8 w-8 place-items-center rounded-full border hover:border-foreground/40"><MessageCircle className="h-3.5 w-3.5" /></a>
                            </>
                          ) : (
                            <span className="text-right">
                              <b className="block font-mono text-sm">{money0(p.value)}</b>
                              {pay != null && <small className="block font-mono text-[11px] text-muted-foreground">{t("rep.paid", { v: money0(pay) })}</small>}
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* cars of the day, or the best clients of the period */}
            {mode === "day" ? (
              <section className="rounded-2xl border bg-card p-4">
                <h3 className="text-sm font-semibold">{t("rep.carsOfDay")} · {d.jobs.length}</h3>
                {d.jobs.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t("cal.empty")}</p> : (
                  <div className="mt-3 grid gap-1.5">
                    {d.jobs.map((j) => <JobRow key={j.id} j={j} onClick={() => setVisit(j.id)} />)}
                  </div>
                )}
              </section>
            ) : (
              <section className="rounded-2xl border bg-card p-4">
                <h3 className="text-sm font-semibold">{t("rep.topClients")}</h3>
                {s.clients.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t("rep.noJobs")}</p> : (
                  <div className="mt-3 grid gap-1.5">
                    {s.clients.slice(0, 8).map((c, i) => (
                      <button key={c.id} type="button" onClick={() => navigate(`/clients?open=${c.id}`)}
                        className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-3 rounded-[12px] border px-3 py-2.5 text-left hover:border-foreground/35">
                        <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
                        <span className="min-w-0"><b className="block truncate text-sm">{c.name}</b><small className="text-xs text-muted-foreground">{t("rep.visitsWord", { count: c.n })}</small></span>
                        <b className="font-mono text-sm">{money0(c.v)}</b>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </>
      )}
      <BookingSheet open={visit != null} appointmentId={visit} onOpenChange={(o) => !o && setVisit(null)} onSaved={() => r.refetch()} />
    </div>
  );
}

function Kpi({ label, value, money, now, prev, vs, accent }: { label: string; value: number; money?: boolean; now: number; prev: number; vs: string; accent?: boolean }) {
  const diff = prev ? ((now - prev) / prev) * 100 : null;
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-2 font-mono text-2xl font-semibold tabular-nums", accent && "text-accent")}>
        <CountUp value={value} format={(n) => (money ? money0(n) : String(Math.round(n)))} />
      </p>
      <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
        {diff == null ? "—" : (
          <>
            {diff >= 0 ? <TrendingUp className="h-3 w-3 text-accent" /> : <TrendingDown className="h-3 w-3 text-destructive" />}
            <span className={diff >= 0 ? "text-accent" : "text-destructive"}>{diff >= 0 ? "+" : ""}{diff.toFixed(0)}%</span> {vs}
          </>
        )}
      </p>
    </div>
  );
}

function Mini({ label, v, strong, onClick }: { label: string; v: number; strong?: boolean; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} className={cn("rounded-[12px] px-3 py-2 text-left", onClick && "hover:bg-muted/50", strong && (v >= 0 ? "bg-accent/10" : "bg-destructive/10"))}>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-1 font-mono text-lg font-semibold", strong && (v >= 0 ? "text-accent" : "text-destructive"))}><CountUp value={v} format={(n) => money0(n)} /></p>
    </Tag>
  );
}

/** Payment methods as an animated donut with a legend; hover a part to see its share. */
export function MethodDonut({ entries, shown }: { entries: [string, number][]; shown: boolean }) {
  const { t } = useTranslation();
  const [hover, setHover] = useState<number | null>(null);
  const total = sum(entries.map((x) => x[1]));
  let acc = 0;
  const segs = entries.map(([k, v], i) => { const pct = total ? (v / total) * 100 : 0; const sg = { k, v, pct, start: acc, i }; acc += pct; return sg; });
  const focus = hover != null ? segs[hover] : segs[0];
  if (!segs.length) return <p className="mt-4 text-sm text-muted-foreground">{t("dash.noPayments")}</p>;
  return (
    <div className="mt-3 flex items-center gap-3 sm:gap-5">
      <div className="relative h-[132px] w-[132px] shrink-0">
        <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="hsl(var(--muted))" strokeWidth="5.5" />
          {segs.map((sg) => (
            <circle key={sg.k} cx="21" cy="21" r="15.915" fill="none" pathLength={100} stroke={`hsl(var(--accent) / ${SHADES[Math.min(sg.i, 4)]})`}
              strokeWidth={hover === sg.i ? 7 : 5.5} strokeDasharray={`${shown ? Math.max(0, sg.pct - (segs.length > 1 ? 1.2 : 0)) : 0} 100`} strokeDashoffset={-sg.start}
              onMouseEnter={() => setHover(sg.i)} onMouseLeave={() => setHover(null)}
              style={{ transition: `stroke-dasharray .9s cubic-bezier(.2,.8,.2,1) ${sg.i * 0.15}s, stroke-width .2s`, cursor: "pointer" }} />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          {focus && <div><div className="font-mono text-xl font-semibold leading-none">{Math.round(focus.pct)}%</div><div className="mt-1 max-w-[76px] truncate text-[10px] text-muted-foreground">{t(`payments.method.${focus.k}`, { defaultValue: focus.k })}</div></div>}
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1 text-sm">
        {segs.map((sg) => (
          <li key={sg.k} onMouseEnter={() => setHover(sg.i)} onMouseLeave={() => setHover(null)} className={cn("flex items-center gap-2 rounded-lg px-2 py-1", hover === sg.i && "bg-muted/60")}>
            <i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: `hsl(var(--accent) / ${SHADES[Math.min(sg.i, 4)]})` }} />
            <span className="truncate">{t(`payments.method.${sg.k}`, { defaultValue: sg.k })}</span>
            <span className="ml-auto font-mono text-xs text-muted-foreground">{Math.round(sg.pct)}%</span>
            <span className="w-16 shrink-0 text-right font-mono text-xs sm:w-20">{money0(sg.v)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function JobRow({ j, onClick }: { j: RJob; onClick: () => void }) {
  const { t } = useTranslation();
  const closed = CLOSED.includes(j.status ?? "");
  const paid = sum((j.payments ?? []).map((p) => Number(p.amount ?? 0)));
  const m = j.payments?.[0]?.payment_method;
  return (
    <button type="button" onClick={onClick} className={cn("grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 rounded-[12px] border px-3 py-2.5 text-left hover:border-foreground/35", closed && "opacity-55")}>
      <span className="font-mono text-xs text-muted-foreground">{new Date(j.start_time).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</span>
      <span className="min-w-0">
        <b className={cn("flex items-center gap-1.5 truncate text-sm", closed && "line-through")}><span className="truncate">{j.vehicles ? `${j.vehicles.brand} ${j.vehicles.model}` : j.clients?.name}</span>{j.vehicles?.license_plate && <Plate className="text-[9.5px]">{j.vehicles.license_plate}</Plate>}</b>
        <small className="block truncate text-xs text-muted-foreground">{j.services?.name ?? j.service_type} · {j.clients?.name} · {t(`status.appointment.${j.status ?? "scheduled"}`, { defaultValue: j.status ?? "" })}</small>
      </span>
      <span className="text-right">
        <b className="block font-mono text-sm">{money0(jobValue(j))}</b>
        {paid > 0 ? <small className="text-[11px] text-accent">{t("cars.paid")}{m ? ` · ${t(`payments.method.${normMethod(m)}`, { defaultValue: m })}` : ""}</small>
          : j.status === "completed" ? <small className="text-[11px] text-amber-300">{t("cars.unpaid")}</small> : null}
      </span>
    </button>
  );
}
