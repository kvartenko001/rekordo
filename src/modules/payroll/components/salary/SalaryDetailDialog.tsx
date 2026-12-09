import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { CalendarDays, Check, Clock, ExternalLink, Percent, Wallet } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { toast } from "@/shared/ui/use-toast";
import { formatMoney, currentLocaleTag } from "@/shared/lib/money";
import { useSaveOrgSection } from "@/shared/api/orgSettings";
import { payoutKey } from "@/modules/payroll/lib/payouts";
import { monthName, payTermsLabel, usePayroll, type PayStaff } from "@/modules/payroll/lib/pay";
import { Plate } from "@/modules/appointments/components/BookingCard";
import { MonthDays } from "@/modules/payroll/components/salary/MonthDays";

interface SalaryDetailDialogProps {
  staff: PayStaff | null;
  month: number;
  year: number;
  isOpen: boolean;
  onClose: () => void;
  onStatusUpdate?: () => void;
}

/** One person, one month: shifts, jobs with their percent, the total, and paid / to pay. */
export function SalaryDetailDialog({ staff, month, year, isOpen, onClose, onStatusUpdate }: SalaryDetailDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const from = useMemo(() => new Date(year, month - 1, 1), [year, month]);
  const to = useMemo(() => new Date(year, month, 1), [year, month]);
  const payroll = usePayroll(from, to, isOpen && !!staff);
  const save = useSaveOrgSection();
  if (!staff) return null;
  const p = payroll.pay(staff, year, month);
  const type = staff.payment_type || "hourly";
  const initials = staff.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();

  const setStatus = (status: "pending" | "paid_out") =>
    save.mutate({ key: "payouts", value: { [payoutKey(staff.id, year, month)]: status } }, {
      onSuccess: () => { toast({ title: status === "paid_out" ? t("pay.markedPaid") : t("pay.markedPending") }); onStatusUpdate?.(); },
      onError: (e) => toast({ title: t("pay.saveFailed"), description: (e as Error).message, variant: "destructive" }),
    });

  const perShift = (s: { start_time: string; end_time: string }, hours: number) =>
    type === "hourly" ? (staff.hourly_rate ?? 0) * hours : type === "daily" ? staff.daily_rate ?? 0 : 0;

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle asChild>
            <div className="flex flex-wrap items-center gap-3 pr-6">
              <Avatar className="h-12 w-12">
                <AvatarImage src={staff.profile_photo || undefined} className="object-cover" />
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{monthName(year, month)} {year}</p>
                <h2 className="text-xl font-bold leading-tight">{staff.name}</h2>
                <p className="text-sm text-muted-foreground">{payTermsLabel(staff, payroll.terms, t)}</p>
              </div>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => { onClose(); navigate(`/staff?open=${staff.id}`); }}>
                <ExternalLink className="h-3.5 w-3.5" />{t("pay.staffCard")}
              </Button>
            </div>
          </DialogTitle>
          <DialogDescription className="sr-only">{staff.name}</DialogDescription>
        </DialogHeader>

        {payroll.isLoading ? (
          <p className="py-10 text-center text-muted-foreground">{t("common.loading")}</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Kpi icon={CalendarDays} label={t("pay.shifts")} value={String(p.shifts.length)} />
              <Kpi icon={Clock} label={t("pay.hours")} value={`${p.hours} ${t("pay.h")}`} />
              <Kpi icon={Wallet} label={t("pay.base")} value={formatMoney(p.base, undefined, 0)} />
              <Kpi icon={Percent} label={p.percent ? t("pay.percentShort", { pct: p.percent }) : t("pay.percentNone")} value={formatMoney(p.commission, undefined, 0)} />
            </div>

            <div className={cn("flex flex-wrap items-center gap-3 rounded-xl border p-4",
              p.status === "paid_out" ? "border-accent/50 bg-accent/5" : "")}>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">{t("pay.total")}</p>
                <p className="font-mono text-3xl font-semibold tabular-nums">{formatMoney(p.total)}</p>
                {p.absent.length > 0 && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t("pay.abs.line", { count: p.absent.length, sum: `${p.absencePay >= 0 ? "+" : "−"}${formatMoney(Math.abs(p.absencePay), undefined, 0)}` })}
                    {p.undecided > 0 && <span className="ml-1 text-amber-600 dark:text-amber-300">· {t("pay.abs.open", { count: p.undecided })}</span>}
                  </p>
                )}
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant={p.status === "paid_out" ? "outline" : "default"} disabled={save.isPending}
                  onClick={() => setStatus("pending")} className={cn(p.status !== "paid_out" && "pointer-events-none")}>
                  {t("pay.toPay")}
                </Button>
                <Button size="sm" variant={p.status === "paid_out" ? "default" : "outline"} disabled={save.isPending}
                  onClick={() => setStatus("paid_out")} className={cn("gap-1", p.status === "paid_out" && "pointer-events-none")}>
                  <Check className="h-3.5 w-3.5" />{t("pay.paid")}
                </Button>
              </div>
            </div>

            <MonthDays staff={staff} p={p} year={year} month={month} />

            <div className="grid-cols-1 grid gap-4 md:grid-cols-2">
              <section className="rounded-xl border">
                <h3 className="border-b px-4 py-2.5 text-sm font-semibold">{t("pay.shifts")} · {p.shifts.length}</h3>
                {p.shifts.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-muted-foreground">{t("pay.noShifts")}</p>
                ) : (
                  <ul className="max-h-72 divide-y overflow-y-auto">
                    {p.shifts.map((s) => {
                      const [sh, sm] = s.start_time.split(":").map(Number), [eh, em] = s.end_time.split(":").map(Number);
                      const hrs = Math.round(((eh * 60 + em - sh * 60 - sm + 1440) % 1440) / 6) / 10;
                      return (
                        <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                          <div>
                            <p className="font-medium">{new Date(s.shift_date).toLocaleDateString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short" })}</p>
                            <p className="font-mono text-xs text-muted-foreground">{s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)} · {hrs} {t("pay.h")}</p>
                          </div>
                          {type !== "monthly" && <span className="font-mono tabular-nums">{formatMoney(perShift(s, hrs), undefined, 0)}</span>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="rounded-xl border">
                <h3 className="border-b px-4 py-2.5 text-sm font-semibold">{t("pay.jobs")} · {p.jobs.length}</h3>
                {p.jobs.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-muted-foreground">{t("pay.noJobs")}</p>
                ) : (
                  <ul className="max-h-72 divide-y overflow-y-auto">
                    {p.jobs.map(({ job, value, team, share }) => (
                      <li key={job.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-medium">
                            <span className="truncate">{job.vehicles ? `${job.vehicles.brand} ${job.vehicles.model}` : job.service_type}</span>
                            {job.vehicles?.license_plate && <Plate>{job.vehicles.license_plate}</Plate>}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {new Date(job.start_time).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" })} · {formatMoney(value, undefined, 0)}{team > 1 ? ` · ${t("pay.splitBy", { n: team })}` : ""}
                          </p>
                        </div>
                        {p.percent > 0 && <span className="font-mono tabular-nums text-accent">+{formatMoney(share, undefined, 0)}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Kpi({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground"><Icon className="h-3.5 w-3.5" />{label}</p>
      <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}
