import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ChevronRight, ExternalLink, Percent } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/lib/utils";
import { toast } from "@/shared/ui/use-toast";
import { formatMoney } from "@/shared/lib/money";
import { useSaveOrgSection } from "@/shared/api/orgSettings";
import { monthName, payTypeLabel, usePayroll, type PayStaff } from "@/modules/payroll/lib/pay";

/** Salary inside the staff card: pay terms, this month so far, the last six months with paid / to pay, links into Payroll. */
export function StaffPayTab({ staff, onNavigate }: { staff: PayStaff; onNavigate: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const now = new Date();
  const from = useMemo(() => new Date(now.getFullYear(), now.getMonth() - 5, 1), []); // eslint-disable-line react-hooks/exhaustive-deps
  const to = useMemo(() => new Date(now.getFullYear(), now.getMonth() + 1, 1), []); // eslint-disable-line react-hooks/exhaustive-deps
  const payroll = usePayroll(from, to);
  const save = useSaveOrgSection();
  const pct = Number(payroll.terms[String(staff.id)]?.percent ?? 0);
  const [pctDraft, setPctDraft] = useState<string | null>(null);

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return payroll.pay(staff, d.getFullYear(), d.getMonth() + 1);
  });
  const cur = months[0];
  const type = staff.payment_type || "hourly";
  const rate = type === "monthly" ? staff.monthly_salary : type === "daily" ? staff.daily_rate : staff.hourly_rate;
  const unit = type === "monthly" ? t("staffCard.month") : type === "daily" ? t("staffCard.shift") : t("staffCard.hour");
  const paidTotal = months.filter((m) => m.status === "paid_out").reduce((a, m) => a + m.total, 0);

  const go = (q: string) => { onNavigate(); navigate(`/salary-calculation?${q}`); };
  const savePct = () => {
    const v = Math.max(0, Math.min(100, Number((pctDraft ?? "").replace(",", ".")) || 0));
    save.mutate({ key: "pay_terms", value: { [String(staff.id)]: { percent: v } } }, {
      onSuccess: () => { setPctDraft(null); toast({ title: t("pay.termsSaved") }); },
      onError: (e) => toast({ title: t("pay.saveFailed"), description: (e as Error).message, variant: "destructive" }),
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border p-4">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{payTypeLabel(type, t)}</p>
          <p className="mt-1.5 font-mono text-xl font-semibold">{rate ? `${formatMoney(rate, undefined, type === "hourly" ? 2 : 0)}` : "—"}<span className="ml-1 text-xs text-muted-foreground">/ {unit}</span></p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-muted-foreground"><Percent className="h-3 w-3" />{t("pay.percentTitle")}</p>
          {pctDraft === null ? (
            <button type="button" onClick={() => setPctDraft(String(pct || ""))} className="mt-1.5 font-mono text-xl font-semibold hover:text-accent" title={t("common.edit")}>
              {pct ? `${pct}%` : "—"}<span className="ml-1.5 text-xs font-normal text-muted-foreground">{t("pay.ofJobs")}</span>
            </button>
          ) : (
            <div className="mt-1.5 flex gap-1.5">
              <Input autoFocus inputMode="decimal" value={pctDraft} onChange={(e) => setPctDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && savePct()} className="h-8 w-20 font-mono" placeholder="10" />
              <Button size="sm" className="h-8" onClick={savePct} disabled={save.isPending}>{t("common.save", { defaultValue: "OK" })}</Button>
            </div>
          )}
        </div>
        <div className="rounded-xl border border-accent/45 bg-gradient-to-r from-[#17200b] to-transparent p-4">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t("pay.thisMonth", { month: monthName(cur.year, cur.month) })}</p>
          <p className="mt-1.5 font-mono text-xl font-semibold">{formatMoney(cur.total, undefined, 0)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t("pay.monthLine", { shifts: cur.shifts.length, hours: Math.round(cur.hours) })}{cur.commission ? ` · +${formatMoney(cur.commission, undefined, 0)} %` : ""}
          </p>
        </div>
      </div>

      <section className="rounded-xl border">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-2.5">
          <h3 className="text-sm font-semibold">{t("pay.history")}</h3>
          <span className="text-xs text-muted-foreground">{t("pay.paidOut")}: <b className="font-mono text-foreground">{formatMoney(paidTotal, undefined, 0)}</b></span>
        </div>
        {payroll.isLoading ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : (
          <ul className="divide-y">
            {months.map((m) => (
              <li key={`${m.year}-${m.month}`}>
                <button type="button" onClick={() => go(`staff=${staff.id}&month=${m.year}-${String(m.month).padStart(2, "0")}`)}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-muted/50">
                  <span className="font-medium">{monthName(m.year, m.month)} {m.year}</span>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {t("pay.monthLine", { shifts: m.shifts.length, hours: Math.round(m.hours) })}
                    {m.absent.length > 0 && (
                      <span className={cn("rounded-full border px-1.5 py-0.5 text-[10px]", m.undecided ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300")}
                        title={m.undecided ? t("pay.abs.open", { count: m.undecided }) : undefined}>
                        {t("pay.abs.chip", { count: m.absent.length })}{m.undecided ? " · ?" : ""}
                      </span>
                    )}
                  </span>
                  <span className="w-24 text-right font-mono tabular-nums">{m.total ? formatMoney(m.total, undefined, 0) : "—"}</span>
                  <span className="flex items-center gap-1.5">
                    <StatusPill status={m.total ? m.status ?? "pending" : null} />
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Button variant="outline" className="w-full gap-2" onClick={() => go(`staff=${staff.id}`)}>
        <ExternalLink className="h-4 w-4" />{t("pay.openPayroll")}
      </Button>
    </div>
  );
}

function StatusPill({ status }: { status: "pending" | "paid_out" | null }) {
  const { t } = useTranslation();
  if (!status) return <span className="w-[92px] text-center text-xs text-muted-foreground">—</span>;
  return (
    <span className={cn("w-[92px] rounded-full border px-2 py-0.5 text-center text-[11px] font-semibold",
      status === "paid_out" ? "border-accent/50 bg-accent/10 text-accent" : "border-amber-400/50 bg-amber-400/10 text-amber-300")}>
      {status === "paid_out" ? t("pay.paid") : t("pay.toPay")}
    </span>
  );
}
