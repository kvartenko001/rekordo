import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, ExternalLink, Wallet, CheckCircle2, Hourglass, Users } from "lucide-react";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { cn } from "@/shared/lib/utils";
import { formatMoney } from "@/shared/lib/money";
import { orderStaff } from "@/core/staff/lib/order";
import { SalaryDetailDialog } from "@/modules/payroll/components/salary/SalaryDetailDialog";
import { monthName, payTermsLabel, usePayroll, type MonthPay, type PayStaff } from "@/modules/payroll/lib/pay";

/** Payroll: the year at a glance, then one row per person with twelve months. Click a month for the detail. */
export default function SalaryCalculationPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const from = useMemo(() => new Date(year, 0, 1), [year]);
  const to = useMemo(() => new Date(year + 1, 0, 1), [year]);
  const payroll = usePayroll(from, to);
  const staff = useMemo(() => orderStaff(payroll.data?.staff ?? []), [payroll.data]);
  const [open, setOpen] = useState<{ staff: PayStaff; month: number } | null>(null);

  // Links from a staff card: ?staff=<id>[&month=YYYY-MM] highlights that person and opens the month.
  const [params, setParams] = useSearchParams();
  const [focus, setFocus] = useState<number | null>(null);
  const rows = useRef<Record<number, HTMLDivElement | null>>({});
  useEffect(() => {
    const id = Number(params.get("staff"));
    if (!id || !staff.length) return;
    const person = staff.find((s) => s.id === id);
    const ym = params.get("month");
    if (ym) {
      const [y, m] = ym.split("-").map(Number);
      if (y !== year) { setYear(y); return; }
      if (person) setOpen({ staff: person, month: m });
    }
    setFocus(id);
    setTimeout(() => rows.current[id]?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, staff, year]);

  const grid: Record<number, MonthPay[]> = useMemo(() => {
    const out: Record<number, MonthPay[]> = {};
    for (const s of staff) out[s.id] = Array.from({ length: 12 }, (_, i) => payroll.pay(s, year, i + 1));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, payroll.data, payroll.terms, payroll.payouts, year]);

  const all = Object.values(grid).flat();
  const total = all.reduce((a, m) => a + m.total, 0);
  const paid = all.filter((m) => m.status === "paid_out").reduce((a, m) => a + m.total, 0);
  const isCurrentYear = year === now.getFullYear();
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const byMonth = months.map((m) => all.filter((x) => x.month === m));
  const maxMonth = Math.max(1, ...byMonth.map((l) => l.reduce((a, x) => a + x.total, 0)));

  return (
    <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">{t("pages.salary.title")}</h1>
          <p className="text-sm sm:text-base text-muted-foreground">{t("pay.subtitle")}</p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => setYear(year - 1)} aria-label="−1"><ChevronLeft className="h-4 w-4" /></Button>
          <span className="w-16 text-center font-mono text-lg font-semibold">{year}</span>
          <Button variant="outline" size="icon" onClick={() => setYear(year + 1)} aria-label="+1"><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>

      <div className="rk-kpis grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Wallet} label={t("pay.fund")} value={formatMoney(total, undefined, 0)} />
        <Stat icon={CheckCircle2} label={t("pay.paidOut")} value={formatMoney(paid, undefined, 0)} accent />
        <Stat icon={Hourglass} label={t("pay.toPayTotal")} value={formatMoney(total - paid, undefined, 0)} />
        <Stat icon={Users} label={t("pay.people")} value={String(staff.length)} />
      </div>

      <Card className="p-4">
        <div className="flex h-36 items-end gap-1 sm:gap-1.5">
          {byMonth.map((list, i) => {
            const sum = list.reduce((a, x) => a + x.total, 0);
            const pd = list.filter((x) => x.status === "paid_out").reduce((a, x) => a + x.total, 0);
            const h = Math.round((sum / maxMonth) * 112);
            const cur = isCurrentYear && i === now.getMonth();
            return (
              <div key={i} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${monthName(year, i + 1)}: ${formatMoney(sum, undefined, 0)}`}>
                <span className="font-mono text-[8px] text-muted-foreground tabular-nums sm:text-[10px]">{sum ? Math.round(sum / 1000) + "k" : ""}</span>
                <div className="relative w-full overflow-hidden rounded-t-md bg-muted" style={{ height: Math.max(h, 3) }}>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-accent/40 to-accent" style={{ height: sum ? `${(pd / sum) * 100}%` : 0 }} />
                </div>
                <span className={cn("max-w-full overflow-hidden text-[9px] uppercase text-muted-foreground sm:text-[10px]", cur && "font-semibold text-accent")}><span className="sm:hidden">{monthName(year, i + 1, "short").replace(".", "").slice(0, 3)}</span><span className="hidden sm:inline">{monthName(year, i + 1, "short").replace(".", "")}</span></span>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-accent" />{t("pay.paidOut")}</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-muted" />{t("pay.toPayTotal")}</span>
        </div>
      </Card>

      {payroll.isLoading ? (
        <p className="py-10 text-center text-muted-foreground">{t("common.loading")}</p>
      ) : (
        <div className="space-y-3">
          {staff.map((s) => {
            const list = grid[s.id] ?? [];
            const yearSum = list.reduce((a, m) => a + m.total, 0);
            const initials = s.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
            return (
              <Card key={s.id} ref={(el) => { rows.current[s.id] = el; }}
                className={cn("p-4 transition-shadow", focus === s.id && "border-accent shadow-[0_0_0_1px_hsl(var(--accent)/.6),0_0_28px_-10px_hsl(var(--accent))]")}>
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={s.profile_photo || undefined} className="object-cover" />
                    <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-tight">{s.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{s.job_position || s.position} · {payTermsLabel(s, payroll.terms, t)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t("pay.year", { year })}</p>
                    <p className="font-mono font-semibold tabular-nums">{formatMoney(yearSum, undefined, 0)}</p>
                  </div>
                  <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => navigate(`/staff?open=${s.id}`)}>
                    <ExternalLink className="h-3.5 w-3.5" /><span className="hidden sm:inline">{t("pay.staffCard")}</span>
                  </Button>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
                  {list.map((m) => {
                    const future = isCurrentYear ? m.month > now.getMonth() + 1 : year > now.getFullYear();
                    const empty = m.total === 0 && m.shifts.length === 0;
                    return (
                      <button key={m.month} type="button" onClick={() => setOpen({ staff: s, month: m.month })}
                        className={cn("rounded-lg border px-2 py-1.5 text-left transition-colors hover:border-foreground/40",
                          m.status === "paid_out" && "border-accent/40 bg-accent/5",
                          (future || empty) && "opacity-45")}>
                        <span className="flex items-center justify-between text-[10px] uppercase text-muted-foreground">
                          {monthName(year, m.month, "short").replace(".", "")}
                          {m.total > 0 && <i className={cn("h-1.5 w-1.5 rounded-full", m.status === "paid_out" ? "bg-accent" : "bg-amber-400")} />}
                        </span>
                        <span className="mt-0.5 block font-mono text-xs font-semibold tabular-nums">{m.total ? formatMoney(m.total, undefined, 0) : "—"}</span>
                        {m.absent.length > 0 && (
                          <span className={cn("mt-0.5 block truncate text-[9px]", m.undecided ? "text-amber-600 dark:text-amber-300" : "text-rose-500")}
                            title={m.undecided ? t("pay.abs.open", { count: m.undecided }) : undefined}>
                            {t("pay.abs.chip", { count: m.absent.length })}{m.undecided ? " · ?" : ""}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <SalaryDetailDialog staff={open?.staff ?? null} month={open?.month ?? 1} year={year} isOpen={!!open} onClose={() => setOpen(null)} />
    </div>
  );
}

function Stat({ icon: Icon, label, value, accent }: { icon: React.ElementType; label: string; value: string; accent?: boolean }) {
  return (
    <Card className="p-4">
      <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground"><Icon className="h-3.5 w-3.5" />{label}</p>
      <p className={cn("mt-2 font-mono text-2xl font-semibold tabular-nums", accent && "text-accent")}>{value}</p>
    </Card>
  );
}
