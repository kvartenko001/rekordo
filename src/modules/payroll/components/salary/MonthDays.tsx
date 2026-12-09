import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FileText, RotateCcw } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { formatMoney, currentLocaleTag } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Checkbox } from "@/shared/ui/checkbox";
import { toast } from "@/shared/ui/use-toast";
import { shiftHours } from "@/modules/payroll/lib/payouts";
import { clearDayPay, saveDayPay, type AbsentDay, type DayPayMode, type MonthPay, type PayStaff } from "@/modules/payroll/lib/pay";
import { noteUrl } from "@/modules/payroll/lib/absence";
import { KIND_TONE, KindIcon, spanText } from "@/modules/payroll/components/AbsenceBadge";

const short = (d: AbsentDay) => {
  const m = d.decision?.mode;
  if (!m) return "?";
  if (m === "full") return "100%";
  if (m === "percent") return `${Number(d.decision!.percent ?? 0)}%`;
  if (m === "amount") return formatMoney(Number(d.decision!.amount ?? 0), undefined, 0);
  return "0";
};

/**
 * The month day by day for one person: worked shifts, days without a shift, and days they were out,
 * coloured by reason. Clicking a day they were out lets the owner decide how it is paid.
 */
export function MonthDays({ staff, p, year, month }: { staff: PayStaff; p: MonthPay; year: number; month: number }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<DayPayMode>("full");
  const [val, setVal] = useState("");
  const [note, setNote] = useState("");
  const [whole, setWhole] = useState(true);

  const daysIn = new Date(year, month, 0).getDate();
  const lead = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const today = new Date().toLocaleDateString("sv-SE");
  const ym = `${year}-${String(month).padStart(2, "0")}`;
  const picked = p.absent.find((d) => d.day === sel) ?? null;
  const sameAbsence = picked ? p.absent.filter((d) => d.absence.id === picked.absence.id) : [];
  const type = staff.payment_type || "hourly";

  useEffect(() => {
    if (!picked) return;
    const d = picked.decision;
    setMode(d?.mode ?? "full");
    setVal(d?.mode === "percent" ? String(d.percent ?? "") : d?.mode === "amount" ? String(d.amount ?? "") : "");
    setNote(d?.note ?? "");
    setWhole(sameAbsence.length > 1 && sameAbsence.every((x) => !x.decision || x.decision.mode === d?.mode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);

  const rows = (whole ? sameAbsence : picked ? [picked] : []).map((d) => ({ absence_id: d.absence.id, staff_id: staff.id, day: d.day }));
  const num = Number(val.replace(",", "."));
  const valid = mode === "full" || mode === "none" || (val !== "" && Number.isFinite(num) && num >= 0 && (mode !== "percent" || num <= 100));
  const done = () => { qc.invalidateQueries({ queryKey: ["payroll"] }); toast({ title: t("pay.abs.saved", { count: rows.length }) }); };
  const save = useMutation({
    mutationFn: () => saveDayPay(rows, mode, mode === "percent" || mode === "amount" ? num : null, note),
    onSuccess: done,
    onError: (e: Error) => toast({ title: t("pay.saveFailed"), description: e.message, variant: "destructive" }),
  });
  const reset = useMutation({
    mutationFn: () => clearDayPay(rows),
    onSuccess: done,
    onError: (e: Error) => toast({ title: t("pay.saveFailed"), description: e.message, variant: "destructive" }),
  });

  // what the chosen decision pays for the selected days
  const preview = picked ? (whole ? sameAbsence : [picked]).reduce((a, d) =>
    a + (mode === "full" ? d.value : mode === "percent" ? (d.value * (valid ? num : 0)) / 100 : mode === "amount" ? (valid ? num : 0) : 0), 0) : 0;

  return (
    <section className="rounded-xl border">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2.5">
        <h3 className="text-sm font-semibold">{t("pay.abs.days")}</h3>
        <div className="ml-auto flex flex-wrap gap-1.5 text-[11px]">
          <Legend className="border-accent/50 bg-accent/15">{t("pay.abs.worked")}</Legend>
          <Legend className={KIND_TONE.sick}>{t("abs.kind.sick")}</Legend>
          <Legend className={KIND_TONE.emergency}>{t("abs.kind.emergency")}</Legend>
          <Legend className={KIND_TONE.day_off}>{t("abs.kind.day_off")} / {t("abs.kind.vacation")}</Legend>
        </div>
      </div>

      {p.undecided > 0 && (
        <p className="flex items-center gap-2 border-b bg-amber-500/10 px-4 py-2 text-sm text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {t(type === "monthly" ? "pay.abs.undecidedMonthly" : "pay.abs.undecided", { count: p.undecided })}
        </p>
      )}

      <div className="p-3">
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] uppercase text-muted-foreground">
          {Array.from({ length: 7 }, (_, i) => <span key={i}>{new Date(2024, 0, 1 + i).toLocaleDateString(currentLocaleTag(), { weekday: "short" })}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
          {Array.from({ length: daysIn }, (_, i) => {
            const day = `${ym}-${String(i + 1).padStart(2, "0")}`;
            const out = p.absent.find((d) => d.day === day);
            const shift = p.shifts.find((s) => s.shift_date === day);
            const cls = out ? KIND_TONE[out.absence.kind]
              : shift ? (day <= today ? "border-accent/50 bg-accent/15" : "border-accent/40 border-dashed")
              : "border-transparent text-muted-foreground/60";
            const body = (
              <>
                <span className="text-xs font-semibold">{i + 1}</span>
                <span className="block truncate text-[10px] leading-tight">
                  {out ? short(out) : shift ? `${Math.round(shiftHours(shift.start_time, shift.end_time) * 10) / 10}${t("pay.h")}` : ""}
                </span>
              </>
            );
            return out ? (
              <button key={day} type="button" onClick={() => setSel(day === sel ? null : day)}
                title={`${t(`abs.kind.${out.absence.kind}`)}${out.absence.reason ? ` · ${out.absence.reason}` : ""}`}
                className={cn("h-12 rounded-lg border px-1 py-1 text-left transition-shadow", cls,
                  !out.decision && "ring-1 ring-amber-500/70", sel === day && "ring-2 ring-foreground")}>
                {body}
              </button>
            ) : (
              <div key={day} className={cn("h-12 rounded-lg border px-1 py-1", cls)}>{body}</div>
            );
          })}
        </div>
      </div>

      {picked && (
        <div className="space-y-3 border-t p-4">
          <div className="flex flex-wrap items-start gap-3">
            <span className={cn("grid h-9 w-9 place-items-center rounded-lg border", KIND_TONE[picked.absence.kind])}><KindIcon kind={picked.absence.kind} className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {t(`abs.kind.${picked.absence.kind}`)} · {new Date(picked.day + "T12:00:00").toLocaleDateString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long" })}
              </p>
              <p className="text-xs text-muted-foreground">
                {spanText(picked.absence)}{picked.absence.reason ? ` · “${picked.absence.reason}”` : ""}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(`pay.abs.value.${type}`, { value: formatMoney(picked.value), hours: picked.shift ? Math.round(shiftHours(picked.shift.start_time, picked.shift.end_time) * 10) / 10 : 8 })}
              </p>
            </div>
            {picked.absence.document_path && (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={async () => {
                const w = window.open("", "_blank");
                try { const u = await noteUrl(picked.absence.document_path!); if (w) w.location.href = u; } catch (e) { w?.close(); toast({ title: t("common.error"), description: (e as Error).message, variant: "destructive" }); }
              }}><FileText className="h-4 w-4" />{t("abs.openNote")}</Button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["full", "percent", "amount", "none"] as DayPayMode[]).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)}
                className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", mode === m ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>
                {t(`pay.abs.mode.${m}`)}
              </button>
            ))}
            {(mode === "percent" || mode === "amount") && (
              <div className="flex items-center gap-1.5">
                <Input autoFocus inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} className="h-9 w-24 font-mono" placeholder={mode === "percent" ? "80" : "100"} />
                <span className="text-sm text-muted-foreground">{mode === "percent" ? "%" : t("pay.abs.perDay")}</span>
              </div>
            )}
          </div>

          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("pay.abs.notePh")} />

          {sameAbsence.length > 1 && (
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={whole} onCheckedChange={(v) => setWhole(!!v)} />
              {t("pay.abs.whole", { count: sameAbsence.length })}
            </label>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm">
              {t(type === "monthly" ? "pay.abs.previewMonthly" : "pay.abs.preview", {
                value: formatMoney(type === "monthly" ? Math.max(0, (whole ? sameAbsence : [picked]).reduce((a, d) => a + d.value, 0) - preview) : preview),
              })}
            </span>
            {(whole ? sameAbsence : [picked]).some((d) => d.decision) && (
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => reset.mutate()} disabled={reset.isPending}><RotateCcw className="h-3.5 w-3.5" />{t("pay.abs.reset")}</Button>
            )}
            <Button size="sm" onClick={() => save.mutate()} disabled={!valid || save.isPending}>{t("common.save")}</Button>
          </div>
        </div>
      )}
    </section>
  );
}

function Legend({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn("rounded-full border px-2 py-0.5", className)}>{children}</span>;
}
