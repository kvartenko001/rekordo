import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TrendingUp, TrendingDown, Wallet, Receipt, PiggyBank, Plus, Trash2, AlertCircle } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { useMembership } from "@/shared/api/organization";
import { useOrgSection, useSaveOrgSection } from "@/shared/api/orgSettings";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { DonutChart } from "@/shared/ui/charts/DonutChart";
import { useToast } from "@/shared/hooks/use-toast";
import { cn } from "@/shared/lib/utils";

type Period = "month" | "last" | "year";
const METHODS = ["cash", "card", "crypto", "online", "gift", "other"];
const methodKey = (m: string | null) => (m && METHODS.includes(m.toLowerCase()) ? m.toLowerCase() : "other");
const EXPENSE_CATS = ["Materials", "Rent", "Salaries", "Equipment", "Marketing", "Utilities", "Other"];

interface Expense { id: string; date: string; category: string; amount: number; note: string }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function range(p: Period, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth();
  if (p === "year") return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1), prevFrom: new Date(y - 1, 0, 1), prevTo: new Date(y, 0, 1) };
  if (p === "last") return { from: new Date(y, m - 1, 1), to: new Date(y, m, 1), prevFrom: new Date(y, m - 2, 1), prevTo: new Date(y, m - 1, 1) };
  return { from: new Date(y, m, 1), to: new Date(y, m + 1, 1), prevFrom: new Date(y, m - 1, 1), prevTo: new Date(y, m, 1) };
}

/** Money in and out for the studio: revenue from payments, expenses you add, and what's left. */
export default function FinancePage() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { data: me } = useMembership();
  const isOwner = me?.role === "owner";
  const [period, setPeriod] = useState<Period>("month");
  const r = range(period);

  const q = useQuery({
    queryKey: ["finance", period],
    queryFn: async () => {
      const [pay, prev, open] = await Promise.all([
        supabase.from("payments").select("amount, payment_method, payment_date, appointments(service_type)")
          .gte("payment_date", r.from.toISOString()).lt("payment_date", r.to.toISOString()),
        supabase.from("payments").select("amount").gte("payment_date", r.prevFrom.toISOString()).lt("payment_date", r.prevTo.toISOString()),
        supabase.from("appointments").select("id, price, payments(id)").eq("status", "completed")
          .gte("start_time", r.from.toISOString()).lt("start_time", r.to.toISOString()),
      ]);
      if (pay.error) throw pay.error;
      return {
        payments: (pay.data ?? []) as unknown as { amount: number | null; payment_method: string | null; payment_date: string; appointments: { service_type: string | null } | null }[],
        prevTotal: ((prev.data ?? []) as { amount: number | null }[]).reduce((a, x) => a + Number(x.amount ?? 0), 0),
        unpaid: ((open.data ?? []) as unknown as { price: number | null; payments: { id: number }[] }[]).filter((a) => !a.payments?.length),
      };
    },
  });

  const { data: exp } = useOrgSection<{ items: Expense[] }>("expenses", { items: [] });
  const save = useSaveOrgSection();
  const expenses = exp.items.filter((e) => e.date >= ymd(r.from) && e.date < ymd(r.to)).sort((a, b) => b.date.localeCompare(a.date));

  const pays = q.data?.payments ?? [];
  const revenue = pays.reduce((a, p) => a + Number(p.amount ?? 0), 0);
  const spent = expenses.reduce((a, e) => a + e.amount, 0);
  const profit = revenue - spent;
  const avg = pays.length ? revenue / pays.length : 0;
  const change = q.data?.prevTotal ? ((revenue - q.data.prevTotal) / q.data.prevTotal) * 100 : null;
  const unpaidSum = (q.data?.unpaid ?? []).reduce((a, x) => a + Number(x.price ?? 0), 0);

  const trend = useMemo(() => {
    if (period === "year") {
      return Array.from({ length: 12 }, (_, i) => ({
        label: new Date(r.from.getFullYear(), i, 1).toLocaleDateString(currentLocaleTag(), { month: "short" }).replace(".", ""),
        value: pays.filter((p) => new Date(p.payment_date).getMonth() === i).reduce((a, p) => a + Number(p.amount ?? 0), 0),
      }));
    }
    const days = Math.round((r.to.getTime() - r.from.getTime()) / 864e5);
    return Array.from({ length: days }, (_, i) => ({
      label: String(i + 1),
      value: pays.filter((p) => new Date(p.payment_date).getDate() === i + 1).reduce((a, p) => a + Number(p.amount ?? 0), 0),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data, period]);

  const byMethod = METHODS.map((k) => ({ key: k, label: t(`payments.method.${k}`), value: pays.filter((p) => methodKey(p.payment_method) === k).reduce((a, p) => a + Number(p.amount ?? 0), 0) }))
    .filter((x) => x.value > 0).sort((a, b) => b.value - a.value);

  const byService = Object.entries(pays.reduce<Record<string, number>>((acc, p) => {
    const k = p.appointments?.service_type || t("payments.method.other");
    acc[k] = (acc[k] ?? 0) + Number(p.amount ?? 0);
    return acc;
  }, {})).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topService = byService[0]?.[1] ?? 1;

  // add expense
  const [form, setForm] = useState({ date: ymd(new Date()), category: "Materials", amount: "", note: "" });
  const addExpense = () => {
    const amount = parseFloat(form.amount.replace(",", "."));
    if (!(amount > 0)) return;
    const item: Expense = { id: crypto.randomUUID(), date: form.date, category: form.category, amount, note: form.note.trim() };
    save.mutate({ key: "expenses", value: { items: [item, ...exp.items] } }, {
      onSuccess: () => { toast({ title: t("fin.added"), description: `${t(`fin.cat.${item.category}`, { defaultValue: item.category })} · ${formatMoney(amount)}` }); setForm({ ...form, amount: "", note: "" }); },
      onError: (e) => toast({ title: t("acc.saveFailed"), description: (e as Error).message, variant: "destructive" }),
    });
  };
  const removeExpense = (id: string) =>
    save.mutate({ key: "expenses", value: { items: exp.items.filter((e) => e.id !== id) } }, { onSuccess: () => toast({ title: t("fin.removed") }) });

  const periodLabel = period === "year" ? String(r.from.getFullYear()) : r.from.toLocaleDateString(currentLocaleTag(), { month: "long", year: "numeric" });

  return (
    <div className="container mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t("nav.finance")}</h1>
          <p className="text-muted-foreground">{periodLabel}</p>
        </div>
        <div className="inline-flex rounded-xl border p-1 bg-muted/40">
          {([["month", t("fin.thisMonth")], ["last", t("fin.lastMonth")], ["year", t("fin.thisYear")]] as [Period, string][]).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setPeriod(k)}
              className={cn("px-3 py-1.5 rounded-lg text-sm font-medium transition-colors", period === k ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground")}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="rk-kpis grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Kpi icon={Wallet} label={t("fin.revenue")} value={formatMoney(revenue, undefined, 0)}
          note={change == null ? t("fin.noPrev") : t("fin.vsPrev", { pct: `${change >= 0 ? "+" : ""}${change.toFixed(0)}` })} up={change == null ? undefined : change >= 0} />
        <Kpi icon={Receipt} label={t("fin.expenses")} value={formatMoney(spent, undefined, 0)} note={t("fin.entries", { count: expenses.length })} />
        <Kpi icon={PiggyBank} label={t("fin.profit")} value={formatMoney(profit, undefined, 0)} note={revenue ? t("fin.margin", { pct: ((profit / revenue) * 100).toFixed(0) }) : "—"} up={profit >= 0} strong />
        <Kpi icon={TrendingUp} label={t("fin.avg")} value={formatMoney(avg, undefined, 0)} note={t("payments.count", { count: pays.length })} />
      </div>

      {unpaidSum > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <AlertCircle className="h-5 w-5 text-amber-500 shrink-0" />
          <span><b>{formatMoney(unpaidSum, undefined, 0)}</b> — {t("fin.unpaid", { count: q.data!.unpaid.length })}</span>
        </div>
      )}

      <div className="grid-cols-1 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{period === "year" ? t("fin.byMonth") : t("fin.byDay")}</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px] pl-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="finFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="hsl(var(--accent))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" stroke="hsl(var(--muted-foreground))" />
                <YAxis tickLine={false} axisLine={false} fontSize={11} width={56} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => formatMoney(v, undefined, 0)} />
                <Tooltip formatter={(v: number) => formatMoney(v)} contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 10 }} />
                <Area type="monotone" dataKey="value" name={t("fin.revenue")} stroke="hsl(var(--accent))" strokeWidth={2.5} fill="url(#finFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">{t("fin.howPaid")}</CardTitle></CardHeader>
          <CardContent>
            {byMethod.length
              ? <DonutChart data={byMethod} format={(v) => formatMoney(v, undefined, 0)} totalLabel={t("payments.total")} />
              : <p className="text-sm text-muted-foreground py-10 text-center">{t("fin.noPays")}</p>}
          </CardContent>
        </Card>
      </div>

      <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">{t("fin.topEarn")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {byService.length === 0 && <p className="text-sm text-muted-foreground">{t("fin.noPays")}</p>}
            {byService.map(([name, v]) => (
              <div key={name} className="space-y-1">
                <div className="flex justify-between gap-3 text-sm"><span className="truncate">{name}</span><span className="font-medium whitespace-nowrap">{formatMoney(v, undefined, 0)}</span></div>
                <div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-accent" style={{ width: `${(v / topService) * 100}%` }} /></div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("fin.expenses")}</CardTitle>
            <CardDescription>{t("fin.expHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isOwner && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                <div className="space-y-1"><Label className="text-xs">{t("fin.date")}</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
                <div className="space-y-1">
                  <Label className="text-xs">{t("fin.category")}</Label>
                  <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{EXPENSE_CATS.map((c) => <SelectItem key={c} value={c}>{t(`fin.cat.${c}`)}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1"><Label className="text-xs">{t("fin.amount")}</Label><Input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" /></div>
                <Button onClick={addExpense} disabled={!(parseFloat(form.amount.replace(",", ".")) > 0) || save.isPending} className="gap-1"><Plus className="h-4 w-4" />{t("fin.add")}</Button>
                <Input className="col-span-2 sm:col-span-4" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder={t("fin.notePh")} />
              </div>
            )}
            <div className="divide-y">
              {expenses.length === 0 && <p className="text-sm text-muted-foreground py-2">{t("fin.noExp")}</p>}
              {expenses.map((e) => (
                <div key={e.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-20 text-muted-foreground">{new Date(e.date).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" })}</span>
                  <span className="flex-1 min-w-0 truncate"><b className="font-medium">{t(`fin.cat.${e.category}`, { defaultValue: e.category })}</b>{e.note ? ` · ${e.note}` : ""}</span>
                  <span className="font-medium whitespace-nowrap">{formatMoney(e.amount)}</span>
                  {isOwner && <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={t("fin.remove")} onClick={() => removeExpense(e.id)}><Trash2 className="h-4 w-4" /></Button>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, note, up, strong }: { icon: React.ElementType; label: string; value: string; note: string; up?: boolean; strong?: boolean }) {
  return (
    <Card className={cn(strong && "border-accent/50 bg-accent/5")}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between text-muted-foreground text-xs"><span>{label}</span><Icon className="h-4 w-4" /></div>
        <p className="mt-2 text-2xl font-bold tracking-tight whitespace-nowrap">{value}</p>
        <p className={cn("mt-1 text-xs flex items-center gap-1", up === true ? "text-emerald-500" : up === false ? "text-destructive" : "text-muted-foreground")}>
          {up === true && <TrendingUp className="h-3 w-3" />}{up === false && <TrendingDown className="h-3 w-3" />}{note}
        </p>
      </CardContent>
    </Card>
  );
}
