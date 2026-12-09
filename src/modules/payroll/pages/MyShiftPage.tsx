import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CalendarOff, CalendarPlus, Clock, QrCode, ScanLine, Siren, Thermometer, UserCheck } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { useMembership, isManager } from "@/shared/api/organization";
import { currentLocaleTag } from "@/shared/lib/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Badge } from "@/shared/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { useToast } from "@/shared/hooks/use-toast";
import { ScanCheckinDialog } from "@/modules/payroll/components/ScanCheckinDialog";
import { MyJobs } from "@/modules/appointments/components/MyJobs";
import { AbsenceDialog } from "@/modules/payroll/components/AbsenceDialog";
import { AbsenceChip } from "@/modules/payroll/components/AbsenceBadge";
import { cancelAbsence, useAbsences, type AbsenceKind } from "@/modules/payroll/lib/absence";

interface ShiftRow {
  id: number;
  shift_date: string;
  start_time: string;
  end_time: string;
  check_in_at: string | null;
  check_out_at: string | null;
  source: string;
}

const hhmm = (t: string) => t.slice(0, 5);

/** Employee's own view: today's status, own schedule, add a shift. */
export default function MyShiftPage() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: me, isLoading } = useMembership();
  const [addOpen, setAddOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [absKind, setAbsKind] = useState<AbsenceKind | null>(null);
  const absFrom = format(new Date(Date.now() - 864e5), "yyyy-MM-dd"), absTo = format(new Date(Date.now() + 120 * 864e5), "yyyy-MM-dd");
  const absences = useAbsences(absFrom, absTo, !!me?.staffId);
  const myAbsences = (absences.data?.rows ?? []).filter((a) => Number(a.staff_id) === Number(me?.staffId));
  const dropAbsence = useMutation({
    mutationFn: cancelAbsence,
    onSuccess: () => { toast({ title: t("abs.canceled") }); qc.invalidateQueries({ queryKey: ["absences"] }); },
  });
  const [form, setForm] = useState({ date: format(new Date(), "yyyy-MM-dd"), start: "09:00", end: "18:00" });

  const shifts = useQuery({
    queryKey: ["my-shifts", me?.staffId],
    enabled: !!me?.staffId,
    queryFn: async () => {
      const from = format(new Date(Date.now() - 14 * 864e5), "yyyy-MM-dd");
      const { data, error } = await supabase
        .from("shifts")
        .select("id, shift_date, start_time, end_time, check_in_at, check_out_at, source")
        .eq("staff_id", me!.staffId!)
        .gte("shift_date", from)
        .order("shift_date", { ascending: true })
        .order("start_time", { ascending: true });
      if (error) throw error;
      return data as unknown as ShiftRow[];
    },
  });

  const addShift = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("shifts").insert({
        staff_id: me!.staffId!,
        shift_date: form.date,
        start_time: form.start,
        end_time: form.end,
        source: "self",
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      setAddOpen(false);
      toast({ title: t("myShift.added") });
      qc.invalidateQueries({ queryKey: ["my-shifts"] });
    },
    onError: (e: Error) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  if (isLoading) return <div className="p-6 text-muted-foreground">{t("common.loading")}</div>;
  if (!me) return null;

  if (!me.staffId) return <LinkStaffCard canLink={isManager(me.role)} />;

  const today = format(new Date(), "yyyy-MM-dd");
  const todays = (shifts.data ?? []).filter((s) => s.shift_date === today);
  const open = todays.find((s) => s.check_in_at && !s.check_out_at);
  const done = todays.find((s) => s.check_out_at);
  const upcoming = (shifts.data ?? []).filter((s) => s.shift_date > today);
  const past = (shifts.data ?? []).filter((s) => s.shift_date < today).reverse();
  const time = (iso: string) => new Date(iso).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" });
  const day = (d: string) => new Date(d + "T12:00:00").toLocaleDateString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short" });

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t("nav.myShift")}</h1>
          <p className="text-muted-foreground">{t("myShift.subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setAddOpen(true)} className="gap-2">
            <CalendarPlus className="h-4 w-4" />
            {t("myShift.add")}
          </Button>
        </div>
      </div>

      <Card style={open ? { boxShadow: "0 0 0 1px hsl(var(--accent) / .6), 0 0 28px -8px hsl(var(--accent))" } : undefined}>
        <CardContent className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-accent/15 text-accent">
            {open ? <UserCheck className="h-7 w-7" /> : <QrCode className="h-7 w-7" />}
          </div>
          <div className="flex-1">
            <div className="text-xl font-semibold">
              {open
                ? t("myShift.onShiftSince", { time: time(open.check_in_at!) })
                : done
                  ? t("myShift.doneToday", { from: time(done.check_in_at!), to: time(done.check_out_at!) })
                  : t("myShift.notCheckedIn")}
            </div>
            <div className="text-sm text-muted-foreground">
              {open ? t("myShift.howToOut") : t("myShift.howToIn")}
            </div>
          </div>
          <Button size="lg" className="gap-2 sm:w-auto w-full" variant={open ? "outline" : "default"} onClick={() => setScanOpen(true)}>
            <ScanLine className="h-5 w-5" />
            {open ? t("scan.endShift") : t("scan.startShift")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1">
              <div className="font-semibold">{t("abs.cantCome")}</div>
              <div className="text-sm text-muted-foreground">{t("abs.cantComeHint")}</div>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:flex">
              <Button variant="outline" className="gap-1.5 border-rose-500/40 text-rose-600 dark:text-rose-300 hover:bg-rose-500/10" onClick={() => setAbsKind("sick")}><Thermometer className="h-4 w-4" />{t("abs.btn.sick")}</Button>
              <Button variant="outline" className="gap-1.5 border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10" onClick={() => setAbsKind("emergency")}><Siren className="h-4 w-4" />{t("abs.btn.emergency")}</Button>
              <Button variant="outline" className="gap-1.5" onClick={() => setAbsKind("day_off")}><CalendarOff className="h-4 w-4" />{t("abs.btn.dayOff")}</Button>
            </div>
          </div>
          {myAbsences.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              {myAbsences.map((a) => (
                <span key={a.id} className="inline-flex items-center gap-1">
                  <AbsenceChip a={a} withName={false} />
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => dropAbsence.mutate(a.id)} disabled={dropAbsence.isPending}>{t("abs.imBack")}</Button>
                </span>
              ))}
            </div>
          )}
          {absences.data && !absences.data.ready && <p className="text-xs text-muted-foreground">{t("abs.notReadyStaff")}</p>}
        </CardContent>
      </Card>

      {me.staffId && <MyJobs staffId={me.staffId} />}

      <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
        <ShiftList title={t("myShift.upcoming")} rows={upcoming} empty={t("myShift.noUpcoming")} day={day} time={time} t={t} />
        <ShiftList title={t("myShift.recent")} rows={past} empty={t("myShift.noRecent")} day={day} time={time} t={t} />
      </div>

      <AbsenceDialog open={!!absKind} onOpenChange={(o) => !o && setAbsKind(null)} kind={absKind ?? "sick"} staffId={me.staffId} />
      <ScanCheckinDialog open={scanOpen} onOpenChange={setScanOpen} mode={open ? "out" : "in"} />

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("myShift.add")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="shift-date">{t("myShift.date")}</Label>
              <Input id="shift-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="shift-start">{t("myShift.start")}</Label>
                <Input id="shift-start" type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="shift-end">{t("myShift.end")}</Label>
                <Input id="shift-end" type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => addShift.mutate()} disabled={addShift.isPending || form.end <= form.start}>
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ShiftList({
  title, rows, empty, day, time, t,
}: {
  title: string;
  rows: ShiftRow[];
  empty: string;
  day: (d: string) => string;
  time: (iso: string) => string;
  t: (k: string, o?: Record<string, unknown>) => string;
}) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {rows.length === 0 && <div className="text-sm text-muted-foreground">{empty}</div>}
        {rows.map((s) => (
          <div key={s.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <div>
              <div className="text-sm font-medium">{day(s.shift_date)}</div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                {hhmm(s.start_time)}–{hhmm(s.end_time)}
              </div>
            </div>
            <div className="text-right text-xs">
              {s.check_in_at ? (
                <Badge variant="secondary" className="gap-1">
                  <QrCode className="h-3 w-3" />
                  {time(s.check_in_at)}{s.check_out_at ? `–${time(s.check_out_at)}` : ""}
                </Badge>
              ) : s.source === "self" ? (
                <Badge variant="outline">{t("myShift.selfAdded")}</Badge>
              ) : null}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** Shown when the login is not linked to a staff card yet. Owners/managers can link themselves. */
function LinkStaffCard({ canLink }: { canLink: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const [staffId, setStaffId] = useState<string>("");
  const staff = useQuery({
    queryKey: ["staff-names"],
    enabled: canLink,
    queryFn: async () => {
      const { data } = await supabase.from("staff").select("id, name, job_position").order("name");
      return data ?? [];
    },
  });
  const link = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("organization_members" as never)
        .update({ staff_id: Number(staffId) } as never)
        .eq("org_id", me!.orgId)
        .eq("user_id", u.user!.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["membership"] }),
  });

  return (
    <div className="p-4 md:p-6">
      <Card className="max-w-lg">
        <CardHeader><CardTitle>{t("myShift.notLinkedTitle")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{canLink ? t("myShift.notLinkedManager") : t("myShift.notLinkedStaff")}</p>
          {canLink && (
            <div className="flex gap-2">
              <Select value={staffId} onValueChange={setStaffId}>
                <SelectTrigger className="flex-1"><SelectValue placeholder={t("myShift.pickCard")} /></SelectTrigger>
                <SelectContent>
                  {(staff.data ?? []).map((s: { id: number; name: string; job_position: string | null }) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.name} · {s.job_position}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button disabled={!staffId || link.isPending} onClick={() => link.mutate()}>{t("myShift.link")}</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
