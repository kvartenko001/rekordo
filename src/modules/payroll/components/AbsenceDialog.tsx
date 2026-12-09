import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, format } from "date-fns";
import { FileText, Paperclip, X } from "lucide-react";
import { db } from "@/shared/api/db";
import { useMembership } from "@/shared/api/organization";
import { useStaffList } from "@/modules/appointments/components/TeamPicker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { useToast } from "@/shared/hooks/use-toast";
import { cn } from "@/shared/lib/utils";
import { ABSENCE_KINDS, NEEDS_REASON, addAbsence, notReady, type AbsenceKind } from "@/modules/payroll/lib/absence";
import { KindIcon, KIND_TONE } from "@/modules/payroll/components/AbsenceBadge";

const today = () => format(new Date(), "yyyy-MM-dd");

/** "I'm sick" / emergency / day off. A person reports their own; owners and managers can report for anyone. */
export function AbsenceDialog({ open, onOpenChange, kind: initial = "sick", staffId: fixed }: {
  open: boolean; onOpenChange: (o: boolean) => void; kind?: AbsenceKind; staffId?: number | null;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const staff = useStaffList();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<AbsenceKind>(initial);
  const [who, setWho] = useState<string>("");
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [toTouched, setToTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setKind(initial); setFrom(today()); setTo(today()); setReason(""); setFile(null); setToTouched(false);
    setWho(fixed ? String(fixed) : "");
  }, [open, initial, fixed]);

  const staffId = fixed ?? (who ? Number(who) : null);
  const needReason = NEEDS_REASON.includes(kind);
  const datesOk = !!from && !!to && to >= from;
  const ok = !!staffId && datesOk && (!needReason || reason.trim().length >= 4);

  // the person's bookings in that period, so they know the owner will sort them out
  const jobs = useQuery({
    queryKey: ["abs-jobs", staffId, from, to],
    enabled: open && !!staffId && datesOk,
    queryFn: async () => {
      const s = new Date(from + "T00:00:00"), e = new Date(to + "T00:00:00"); e.setDate(e.getDate() + 1);
      const [a, b] = await Promise.all([
        db.from("appointment_staff").select("appointment_id, appointments!inner(start_time, status)").eq("staff_id", staffId)
          .gte("appointments.start_time", s.toISOString()).lt("appointments.start_time", e.toISOString()),
        db.from("appointments").select("id, start_time, status").eq("staff_id", staffId).gte("start_time", s.toISOString()).lt("start_time", e.toISOString()),
      ]);
      const ids = new Set<number>();
      for (const r of (a.data ?? []) as unknown as { appointment_id: number; appointments: { status: string | null } }[]) if (!["canceled", "no_show", "completed"].includes(r.appointments?.status ?? "")) ids.add(r.appointment_id);
      for (const r of (b.data ?? []) as { id: number; status: string | null }[]) if (!["canceled", "no_show", "completed"].includes(r.status ?? "")) ids.add(r.id);
      return ids.size;
    },
  });

  const save = useMutation({
    mutationFn: () => addAbsence({ orgId: me!.orgId, staffId: staffId!, kind, from, to, reason, file: kind === "sick" ? file : null }),
    onSuccess: () => {
      toast({ title: t("abs.saved"), description: kind === "sick" ? t("abs.savedHintSick") : t("abs.savedHint") });
      qc.invalidateQueries({ queryKey: ["absences"] });
      onOpenChange(false);
    },
    onError: (e: { code?: string; message?: string }) => toast({
      title: notReady(e) ? t("abs.notReadyTitle") : t("common.error"),
      description: notReady(e) ? t("abs.notReadyStaff") : e.message, variant: "destructive",
    }),
  });

  const pickFile = (f: File | null) => {
    setFile(f);
    // a note covers a period: ask for its last day instead of assuming "today only"
    if (f && !toTouched) setTo("");
  };
  const quick = (n: number) => { setTo(format(addDays(new Date(from + "T12:00:00"), n - 1), "yyyy-MM-dd")); setToTouched(true); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t(`abs.title.${kind}`)}</DialogTitle>
          <DialogDescription>{t("abs.dialogHint")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!fixed && (
            <div className="space-y-1.5">
              <Label>{t("abs.who")}</Label>
              <Select value={who} onValueChange={setWho}>
                <SelectTrigger><SelectValue placeholder={t("abs.pickPerson")} /></SelectTrigger>
                <SelectContent>{(staff.data ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {ABSENCE_KINDS.map((k) => (
              <button key={k} type="button" onClick={() => { setKind(k); if (k !== "sick" && file) { setFile(null); if (!toTouched) setTo(from); } }}
                className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
                  kind === k ? KIND_TONE[k] + " font-medium" : "text-muted-foreground hover:text-foreground")}>
                <KindIcon kind={k} className="h-3.5 w-3.5" />{t(`abs.kind.${k}`)}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="abs-from">{t("abs.from")}</Label>
                <Input id="abs-from" type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (to && to < e.target.value) setTo(e.target.value); }} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="abs-to">{t("abs.to")}</Label>
                <Input id="abs-to" type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); setToTouched(true); }}
                  className={cn(!to && "border-destructive")} />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 5].map((n) => (
                <Button key={n} type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => quick(n)}>{t("abs.days", { count: n })}</Button>
              ))}
            </div>
            {file && !to && <p className="text-xs text-destructive">{t("abs.noteNeedsDates")}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="abs-reason">{needReason ? t("abs.reason") : t("abs.reasonOptional")}</Label>
            <Textarea id="abs-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder={t(`abs.reasonPh.${kind}`)} />
            {needReason && <p className="text-xs text-muted-foreground">{t("abs.reasonHint")}</p>}
          </div>

          {kind === "sick" && <div className="space-y-1.5">
            <Label>{t("abs.note")}</Label>
            <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />
            {file ? (
              <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                <FileText className="h-4 w-4 text-muted-foreground" /><span className="truncate flex-1">{file.name}</span>
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }} aria-label={t("common.delete")}><X className="h-4 w-4" /></Button>
              </div>
            ) : (
              <Button type="button" variant="outline" className="w-full gap-2" onClick={() => fileRef.current?.click()}>
                <Paperclip className="h-4 w-4" />{t("abs.attach")}
              </Button>
            )}
            <p className="text-xs text-muted-foreground">{t("abs.noteHint")}</p>
          </div>}

          {(jobs.data ?? 0) > 0 && (
            <p className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-sm">{t("abs.hasJobs", { count: jobs.data ?? 0 })}</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={() => save.mutate()} disabled={!ok || save.isPending}>{t("abs.send")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
