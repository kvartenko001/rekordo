import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/shared/api/supabase/client";
import {
  format, parseISO, startOfDay, endOfDay, startOfWeek, endOfWeek,
  startOfMonth, endOfMonth, startOfYear, endOfYear, subMonths, eachDayOfInterval,
  eachMonthOfInterval, differenceInDays, isWithinInterval,
} from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Calendar } from "@/shared/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Calendar as CalendarIcon, DollarSign, Receipt, TrendingUp } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import type { DateRange } from "react-day-picker";

type PresetKey = "today" | "week" | "month" | "3m" | "year" | "custom";

const METHOD_COLORS: Record<string, string> = {
  cash: "hsl(152 70% 50%)",
  card: "hsl(217 90% 60%)",
  crypto: "hsl(38 95% 55%)",
  online: "hsl(265 80% 65%)",
  gift: "hsl(330 80% 60%)",
  other: "hsl(var(--muted-foreground))",
};
const METHOD_LABEL: Record<string, string> = {
  cash: "Cash", card: "Card", crypto: "Crypto", online: "Online", gift: "Gift Certificate", other: "Other",
};
function methodKey(m: string | null) {
  if (!m) return "other";
  const k = m.toLowerCase();
  return METHOD_LABEL[k] ? k : "other";
}

function getPresetRange(p: PresetKey): DateRange {
  const now = new Date();
  switch (p) {
    case "today": return { from: startOfDay(now), to: endOfDay(now) };
    case "week": return { from: startOfWeek(now), to: endOfWeek(now) };
    case "month": return { from: startOfMonth(now), to: endOfMonth(now) };
    case "3m": return { from: startOfMonth(subMonths(now, 2)), to: endOfMonth(now) };
    case "year": return { from: startOfYear(now), to: endOfYear(now) };
    default: return { from: startOfMonth(now), to: endOfMonth(now) };
  }
}

export function PaymentsAnalytics() {
  const [preset, setPreset] = useState<PresetKey>("month");
  const [range, setRange] = useState<DateRange>(getPresetRange("month"));
  const [payments, setPayments] = useState<{ amount: number; payment_method: string | null; payment_date: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("payments")
        .select("amount, payment_method, payment_date")
        .order("payment_date", { ascending: true });
      if (error) console.error(error);
      setPayments((data as any) || []);
      setLoading(false);
    })();
  }, []);

  const inRange = useMemo(() => {
    if (!range.from || !range.to) return [];
    const from = startOfDay(range.from);
    const to = endOfDay(range.to);
    return payments.filter((p) => isWithinInterval(parseISO(p.payment_date), { start: from, end: to }));
  }, [payments, range]);

  const total = inRange.reduce((s, p) => s + Number(p.amount || 0), 0);
  const count = inRange.length;
  const avg = count ? total / count : 0;

  const byMethod = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of inRange) {
      const k = methodKey(p.payment_method);
      m.set(k, (m.get(k) || 0) + Number(p.amount || 0));
    }
    return Array.from(m.entries()).map(([k, v]) => ({
      key: k, name: METHOD_LABEL[k], value: v, pct: total ? (v / total) * 100 : 0,
    })).sort((a, b) => b.value - a.value);
  }, [inRange, total]);

  const trend = useMemo(() => {
    if (!range.from || !range.to) return [];
    const days = differenceInDays(range.to, range.from);
    if (days <= 92) {
      const buckets = eachDayOfInterval({ start: range.from, end: range.to });
      return buckets.map((d) => {
        const key = format(d, "yyyy-MM-dd");
        const amount = inRange
          .filter((p) => format(parseISO(p.payment_date), "yyyy-MM-dd") === key)
          .reduce((s, p) => s + Number(p.amount || 0), 0);
        return { label: format(d, "MMM d"), amount };
      });
    }
    const buckets = eachMonthOfInterval({ start: range.from, end: range.to });
    return buckets.map((d) => {
      const key = format(d, "yyyy-MM");
      const amount = inRange
        .filter((p) => format(parseISO(p.payment_date), "yyyy-MM") === key)
        .reduce((s, p) => s + Number(p.amount || 0), 0);
      return { label: format(d, "MMM yy"), amount };
    });
  }, [inRange, range]);

  const setPresetAndRange = (p: PresetKey) => {
    setPreset(p);
    if (p !== "custom") setRange(getPresetRange(p));
  };

  return (
    <div className="space-y-6">
      {/* Range controls */}
      <Card>
        <CardContent className="py-4 flex flex-wrap items-center gap-2">
          {([
            ["today", "Today"], ["week", "This Week"], ["month", "This Month"],
            ["3m", "Last 3 Months"], ["year", "This Year"],
          ] as [PresetKey, string][]).map(([k, label]) => (
            <Button
              key={k}
              variant={preset === k ? "default" : "outline"}
              size="sm"
              onClick={() => setPresetAndRange(k)}
            >
              {label}
            </Button>
          ))}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant={preset === "custom" ? "default" : "outline"}
                size="sm"
                className="gap-2"
              >
                <CalendarIcon className="h-4 w-4" />
                {preset === "custom" && range.from && range.to
                  ? `${format(range.from, "MMM d")} – ${format(range.to, "MMM d, yyyy")}`
                  : "Custom range"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="range"
                selected={range}
                onSelect={(r) => {
                  if (r?.from && r?.to) {
                    setPreset("custom");
                    setRange(r);
                  } else if (r) {
                    setRange(r);
                  }
                }}
                numberOfMonths={2}
                className={cn("p-3 pointer-events-auto")}
              />
            </PopoverContent>
          </Popover>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard icon={DollarSign} label="Total revenue" value={`$${total.toFixed(2)}`} />
        <KpiCard icon={Receipt} label="Payments" value={count.toString()} />
        <KpiCard icon={TrendingUp} label="Average ticket" value={`$${avg.toFixed(2)}`} />
      </div>

      {/* Method breakdown cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {byMethod.length === 0 ? (
          <Card className="col-span-full"><CardContent className="py-6 text-center text-muted-foreground">No payments in this range.</CardContent></Card>
        ) : byMethod.map((m) => (
          <Card key={m.key}>
            <CardContent className="py-4">
              <div className="text-xs text-muted-foreground">{m.name}</div>
              <div className="text-lg font-semibold text-foreground">${m.value.toFixed(2)}</div>
              <div className="text-xs" style={{ color: METHOD_COLORS[m.key] }}>{m.pct.toFixed(1)}%</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Revenue trend</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--background))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                  formatter={(v: any) => [`$${Number(v).toFixed(2)}`, "Revenue"]}
                />
                <Line type="monotone" dataKey="amount" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ r: 3, fill: "hsl(var(--accent))" }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Payment method distribution</CardTitle></CardHeader>
          <CardContent className="h-72">
            {byMethod.length === 0 ? (
              <div className="h-full flex items-center justify-center text-muted-foreground">No data</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byMethod} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                    {byMethod.map((m) => <Cell key={m.key} fill={METHOD_COLORS[m.key]} />)}
                  </Pie>
                  <Tooltip formatter={(v: any) => `$${Number(v).toFixed(2)}`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <Card>
      <CardContent className="py-5 flex items-center gap-4">
        <div className="h-12 w-12 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className="text-2xl font-bold text-foreground">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}
