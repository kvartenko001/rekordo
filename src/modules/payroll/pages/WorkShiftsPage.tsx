import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, isSameDay, startOfDay, startOfWeek } from "date-fns";
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Clock, MonitorSmartphone, Plus, QrCode, Trash2, UserX } from "lucide-react";
import { db } from "@/shared/api/db";
import { useMembership, isManager } from "@/shared/api/organization";
import { currentLocaleTag } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { useToast } from "@/shared/hooks/use-toast";
import { useStaffList } from "@/modules/appointments/components/TeamPicker";
import { AbsenceDialog } from "@/modules/payroll/components/AbsenceDialog";
import { KIND_TONE, KindIcon, spanText } from "@/modules/payroll/components/AbsenceBadge";
import { absentOn, useAbsences, ymd, type Absence } from "@/modules/payroll/lib/absence";

interface ShiftRow {
  id: number; staff_id: number; shift_date: string; start_time: string; end_time: string;
  check_in_at: string | null; check_out_at: string | null; source: string | null;
}
type Status = "absent" | "working" | "done" | "late" | "planned" | "noMark" | "off";

const hm = (t: string) => t.slice(0, 5);
const clock = (iso: string) => new Date(iso).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" });
const hoursOf = (s: ShiftRow) => {
  if (s.check_in_at && s.check_out_at) return (new Date(s.check_out_at).getTime() - new Date(s.check_in_at).getTime()) / 36e5;
  const [a, b] = [s.start_time, s.end_time].map((x) => { const [h, m] = x.split(":").map(Number); return h + m / 60; });
  return b > a ? b - a : b + 24 - a;
};

/** What a person's day looks like: an absence wins over the schedule; check-ins say whether they came. */
function statusOf(shift: ShiftRow | undefined, absence: Absence | undefined, day: string, now: Date): Status {
  if (absence) return "absent";
  if (!shift) return "off";
  if (shift.check_in_at && !shift.check_out_at) return "working";
  if (shift.check_out_at) return "done";
  const today = ymd(now);
  if (day > today) return "planned";
  if (day < today) return "noMark";
  const start = new Date(`${day}T${hm(shift.start_time)}:00`);
  return now.getTime() > start.getTime() + 15 * 60_000 ? "late" : "planned";
}

const TONE: Record<Exclude<Status, "absent">, string> = {
  working: "bg-accent/15 text-accent border-accent/50",
  done: "bg-muted text-foreground border-border",
  late: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/40",
  planned: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/35",
  noMark: "text-muted-foreground border-dashed",
  off: "text-muted-foreground border-dashed",
};

/** Team schedule tied to the people: their shifts, QR check-ins and absences, by day or by week. */
export default function WorkShiftsPage() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const mgr = isManager(me?.role);
  const staff = useStaffList();
  const [view, setView] = useState<"day" | "week">("day");
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [add, setAdd] = useState<{ staffId?: number; date: string } | null>(null);
  const [absFor, setAbsFor] = useState<number | null | undefined>(undefined);
  const now = new Date();

  const weekStart = startOfWeek(day, { weekStartsOn: 1 });
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const from = ymd(days[0]), to = ymd(days[6]);

  const shiftsQ = useQuery({
    queryKey: ["work-shifts", from, to],
    queryFn: async () => {
      const { data, error } = await db.from("shifts")
        .select("id, staff_id, shift_date, start_time, end_time, check_in_at, check_out_at, source")
        .gte("shift_date", from).lte("shift_date", to).order("start_time");
      if (error) throw error;
      return (data ?? []) as ShiftRow[];
    },
    refetchInterval: 60_000,
  });
  const absQ = useAbsences(from, to);
  const shifts = shiftsQ.data ?? [];
  const people = staff.data ?? [];
  const shiftOf = (id: number, d: string) => shifts.find((s) => Number(s.staff_id) === id && s.shift_date === d);

  const dayKey = ymd(day);
  const outToday = absentOn(absQ.data?.rows, dayKey);
  const rows = useMemo(() => {
    const order: Status[] = ["working", "late", "planned", "done", "noMark", "absent", "off"];
    return people
      .map((p) => {
        const shift = shiftOf(p.id, dayKey), absence = outToday.get(p.id);
        return { p, shift, absence, status: statusOf(shift, absence, dayKey, now) };
      })
      .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, shifts, absQ.data, dayKey]);

  const count = (s: Status) => rows.filter((r) => r.status === s).length;
  const scheduled = rows.filter((r) => r.shift && r.status !== "absent").length;

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await db.from("shifts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast({ title: t("sh.removed") }); qc.invalidateQueries({ queryKey: ["work-shifts"] }); },
    onError: (e: Error) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  const move = (n: number) => setDay((d) => addDays(d, view === "week" ? 7 * n : n));
  const title = view === "day"
    ? day.toLocaleDateString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long" })
    : `${days[0].toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" })} – ${days[6].toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short", year: "numeric" })}`;
  const isToday = isSameDay(day, now);

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t("pages.shifts.title")}</h1>
          <p className="text-muted-foreground">{t("pages.shifts.subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="gap-2"><Link to="/kiosk"><MonitorSmartphone className="h-4 w-4" />{t("kiosk.open")}</Link></Button>
          {mgr && <Button variant="outline" className="gap-2" onClick={() => setAbsFor(null)}><UserX className="h-4 w-4" />{t("abs.add")}</Button>}
          {mgr && <Button className="rk-fab gap-2" onClick={() => setAdd({ date: dayKey })}><CalendarPlus className="h-4 w-4" />{t("sh.add")}</Button>}
        </div>
      </div>

      {/* numbers for the chosen day, all from real shifts, check-ins and absences */}
      <div className="rk-kpis rk-kpis-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={isToday ? t("sh.k.workingNow") : t("sh.k.worked")} value={isToday ? count("working") : count("done") + count("working")} tone="text-accent" />
        <Kpi label={t("sh.k.scheduled")} value={scheduled} />
        <Kpi label={t("sh.k.out")} value={count("absent")} tone={count("absent") ? "text-rose-500" : undefined} to={count("absent") && mgr ? "/absences" : undefined} />
        <Kpi label={t("sh.k.late")} value={count("late")} tone={count("late") ? "text-amber-500" : undefined} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => move(-1)} aria-label={t("cal.prev")}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" className="h-9" onClick={() => setDay(startOfDay(new Date()))}>{t("cal.today")}</Button>
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => move(1)} aria-label={t("cal.next")}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <h2 className="mr-auto text-base font-semibold first-letter:uppercase sm:text-lg">{title}</h2>
        <div className="inline-flex rounded-xl border bg-muted/40 p-1" role="tablist">
          {(["day", "week"] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className={cn("rounded-lg px-3 py-1.5 text-sm font-medium transition-colors", view === v ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {t(`cal.view.${v}`)}
            </button>
          ))}
        </div>
      </div>

      {view === "day" && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {days.map((d) => {
            const k = ymd(d), n = shifts.filter((s) => s.shift_date === k).length, out = absentOn(absQ.data?.rows, k).size, on = isSameDay(d, day);
            return (
              <button key={k} type="button" onClick={() => setDay(d)}
                className={cn("flex w-16 shrink-0 flex-col items-center rounded-xl border py-2", on ? "border-accent bg-accent text-accent-foreground" : isSameDay(d, now) ? "border-accent/60" : "")}>
                <span className="text-[11px] uppercase opacity-70">{d.toLocaleDateString(currentLocaleTag(), { weekday: "short" })}</span>
                <span className="text-lg font-bold leading-tight">{d.getDate()}</span>
                <span className="text-[10px] opacity-80">{n}{out ? <b className={cn("ml-1", on ? "" : "text-rose-500")}>−{out}</b> : null}</span>
              </button>
            );
          })}
        </div>
      )}

      {shiftsQ.isLoading || staff.isLoading ? <p className="text-muted-foreground">{t("common.loading")}</p>
        : !people.length ? <Card><CardContent className="py-10 text-center text-muted-foreground">{t("staffList.empty")}</CardContent></Card>
        : view === "day" ? (
          <Card className="overflow-hidden">
            {rows.map(({ p, shift, absence, status }) => (
              <div key={p.id} className={cn("grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b px-3.5 py-3 last:border-0 sm:flex sm:flex-wrap sm:gap-3 sm:px-4", status === "working" && "bg-accent/[0.04]")}>
                <span className="relative row-span-2 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">
                  {p.name.split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase()}
                  <i className={cn("absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card",
                    status === "working" ? "bg-accent" : status === "absent" ? "bg-rose-500" : status === "late" ? "bg-amber-500" : "bg-muted-foreground/40")} />
                </span>
                <div className="min-w-0 sm:min-w-[140px] sm:flex-1">
                  <Link to={`/staff?open=${p.id}`} className="block truncate font-medium hover:underline sm:inline">{p.name}</Link>
                  <div className="text-xs text-muted-foreground">{p.position ?? ""}</div>
                </div>
                <div className="col-start-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-2 text-sm sm:block sm:min-w-[110px]">
                  {shift ? (
                    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap font-mono", status === "absent" && "text-muted-foreground line-through")}>
                      <Clock className="h-3.5 w-3.5" />{hm(shift.start_time)}–{hm(shift.end_time)}
                    </span>
                  ) : <span className="text-muted-foreground">{t("sh.noShift")}</span>}
                  {shift?.check_in_at && status !== "absent" && (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <QrCode className="h-3 w-3" />{clock(shift.check_in_at)}{shift.check_out_at ? `–${clock(shift.check_out_at)} · ${t("sh.hours", { h: (Math.round(hoursOf(shift) * 10) / 10).toLocaleString(currentLocaleTag()) })}` : ""}
                    </div>
                  )}
                </div>
                <div className="col-start-3 row-span-2 row-start-1 flex max-w-[136px] flex-wrap items-center justify-end gap-1 sm:max-w-none sm:gap-1.5">
                  {absence ? (
                    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs", KIND_TONE[absence.kind])} title={absence.reason ?? undefined}>
                      <KindIcon kind={absence.kind} className="h-3.5 w-3.5" />{t(`abs.kind.${absence.kind}`)} · {spanText(absence)}
                    </span>
                  ) : (
                    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs", TONE[status as Exclude<Status, "absent">])}>
                      {status === "done" && <Check className="h-3.5 w-3.5" />}
                      {t(`sh.st.${status}`, { time: shift?.check_in_at ? clock(shift.check_in_at) : "" })}
                    </span>
                  )}
                  {mgr && !shift && !absence && (
                    <Button size="sm" variant="ghost" className="h-8 gap-1 text-xs" onClick={() => setAdd({ staffId: p.id, date: dayKey })}><Plus className="h-3.5 w-3.5" />{t("sh.addShort")}</Button>
                  )}
                  {mgr && absence && <Button size="sm" variant="ghost" className="h-8 text-xs" asChild><Link to="/absences">{t("abs.manage")}</Link></Button>}
                  {mgr && !absence && (
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground" title={t("abs.add")} onClick={() => setAbsFor(p.id)}><UserX className="h-4 w-4" /></Button>
                  )}
                  {mgr && shift && !shift.check_in_at && (
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground" title={t("sh.remove")} onClick={() => remove.mutate(shift.id)} disabled={remove.isPending}><Trash2 className="h-4 w-4" /></Button>
                  )}
                </div>
              </div>
            ))}
          </Card>
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b">
                  <th className="w-44 px-3 py-2 text-left font-medium text-muted-foreground">{t("abs.who")}</th>
                  {days.map((d) => (
                    <th key={ymd(d)} className={cn("px-2 py-2 text-left font-medium", isSameDay(d, now) && "text-accent")}>
                      <button type="button" className="hover:underline" onClick={() => { setDay(d); setView("day"); }}>
                        {d.toLocaleDateString(currentLocaleTag(), { weekday: "short", day: "numeric" })}
                      </button>
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right font-medium text-muted-foreground">{t("sh.weekHours")}</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  let total = 0;
                  return (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="px-3 py-2"><Link to={`/staff?open=${p.id}`} className="font-medium hover:underline">{p.name}</Link></td>
                      {days.map((d) => {
                        const k = ymd(d), s = shiftOf(p.id, k), a = absentOn(absQ.data?.rows, k).get(p.id), st = statusOf(s, a, k, now);
                        if (s && !a) total += hoursOf(s);
                        return (
                          <td key={k} className="px-1.5 py-1.5 align-top">
                            {a ? (
                              <span className={cn("flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs", KIND_TONE[a.kind])} title={a.reason ?? undefined}>
                                <KindIcon kind={a.kind} className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{t(`abs.kind.${a.kind}`)}</span>
                              </span>
                            ) : s ? (
                              <span className={cn("flex items-center gap-1 rounded-lg border px-2 py-1.5 font-mono text-xs", TONE[st as Exclude<Status, "absent">])}>
                                {(st === "done" || st === "working") && <QrCode className="h-3 w-3 shrink-0" />}{hm(s.start_time)}–{hm(s.end_time)}
                              </span>
                            ) : mgr ? (
                              <button type="button" onClick={() => setAdd({ staffId: p.id, date: k })}
                                className="flex w-full items-center justify-center rounded-lg border border-dashed py-1.5 text-muted-foreground/60 hover:border-foreground/40 hover:text-foreground" aria-label={t("sh.add")}>
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            ) : <span className="block py-1.5 text-center text-muted-foreground/50">—</span>}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{t("sh.hours", { h: (Math.round(total * 10) / 10).toLocaleString(currentLocaleTag()) })}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}

      {add && <AddShift init={add} people={people} absences={absQ.data?.rows ?? []} onClose={() => setAdd(null)} />}
      <AbsenceDialog open={absFor !== undefined} onOpenChange={(o) => !o && setAbsFor(undefined)} kind="sick" staffId={absFor ?? undefined} />
    </div>
  );
}

function Kpi({ label, value, tone, to }: { label: string; value: number; tone?: string; to?: string }) {
  const body = (
    <CardContent className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn("mt-1 text-2xl font-bold tabular-nums", tone)}>{value}</div>
    </CardContent>
  );
  return <Card className={cn(to && "transition-colors hover:border-foreground/30")}>{to ? <Link to={to}>{body}</Link> : body}</Card>;
}

/** New shift for one or more people; warns when someone is out that day. */
function AddShift({ init, people, absences, onClose }: {
  init: { staffId?: number; date: string }; people: { id: number; name: string }[]; absences: Absence[]; onClose: () => void;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [ids, setIds] = useState<number[]>(init.staffId ? [init.staffId] : []);
  const [date, setDate] = useState(init.date);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("17:00");
  const out = absentOn(absences, date);
  const clash = ids.filter((id) => out.has(id));

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await db.from("shifts").insert(ids.map((staff_id) => ({ staff_id, shift_date: date, start_time: start, end_time: end, source: "manager" })));
      if (error) throw error;
    },
    onSuccess: () => { toast({ title: t("sh.added", { count: ids.length }) }); qc.invalidateQueries({ queryKey: ["work-shifts"] }); onClose(); },
    onError: (e: Error) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{t("sh.add")}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("sh.people")}</Label>
            <div className="flex flex-wrap gap-1.5">
              {people.map((p) => {
                const on = ids.includes(p.id), away = out.get(p.id);
                return (
                  <button key={p.id} type="button" onClick={() => setIds(on ? ids.filter((x) => x !== p.id) : [...ids, p.id])}
                    className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
                      on ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40", away && !on && "opacity-50")}>
                    {on && <Check className="h-3.5 w-3.5" />}{p.name}{away && <KindIcon kind={away.kind} className="h-3.5 w-3.5 text-rose-500" />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-3 space-y-1 sm:col-span-1"><Label htmlFor="sh-date">{t("myShift.date")}</Label><Input id="sh-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="sh-start">{t("myShift.start")}</Label><Input id="sh-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="sh-end">{t("myShift.end")}</Label><Input id="sh-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
          </div>
          {clash.length > 0 && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm">
              {t("sh.clash", { names: clash.map((id) => people.find((p) => p.id === id)?.name).join(", ") })}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button onClick={() => save.mutate()} disabled={!ids.length || !date || end === start || save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
