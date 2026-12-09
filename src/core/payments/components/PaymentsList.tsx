import { useEffect, useMemo, useState } from "react";
import { formatMoney } from "@/shared/lib/money";
import { supabase } from "@/shared/api/supabase/client";
import { format, parseISO } from "date-fns";
import { useTranslation } from "react-i18next";
import { currentLocaleTag } from "@/shared/lib/money";
import { BookingSheet } from "@/modules/appointments/components/BookingSheet";
import { Card, CardContent } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Search, Wallet, CreditCard, Bitcoin, Gift, CircleDollarSign } from "lucide-react";

export interface PaymentRow {
  id: number;
  amount: number;
  payment_method: string | null;
  payment_date: string;
  appointment_id: number | null;
  appointments?: {
    id: number;
    service_type: string | null;
    clients?: { name: string } | null;
    vehicles?: { brand: string; model: string; license_plate: string } | null;
    services?: { name: string } | null;
  } | null;
}

const methodMeta: Record<string, { label: string; icon: any; cls: string }> = {
  cash: { label: "payments.method.cash", icon: Wallet, cls: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30" },
  card: { label: "payments.method.card", icon: CreditCard, cls: "bg-blue-500/15 text-blue-500 border-blue-500/30" },
  crypto: { label: "payments.method.crypto", icon: Bitcoin, cls: "bg-amber-500/15 text-amber-500 border-amber-500/30" },
  online: { label: "payments.method.online", icon: CircleDollarSign, cls: "bg-violet-500/15 text-violet-500 border-violet-500/30" },
  gift: { label: "payments.method.gift", icon: Gift, cls: "bg-pink-500/15 text-pink-500 border-pink-500/30" },
  other: { label: "payments.method.other", icon: CircleDollarSign, cls: "bg-muted text-muted-foreground border-border" },
};

function methodKey(m: string | null) {
  if (!m) return "other";
  const k = m.toLowerCase();
  return methodMeta[k] ? k : "other";
}

export function PaymentsList() {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [openId, setOpenId] = useState<number | null>(null);
  const { t } = useTranslation();
  const loc = currentLocaleTag();

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("payments")
        .select(`
          id, amount, payment_method, payment_date, appointment_id,
          appointments:appointment_id (
            id, service_type,
            clients:client_id ( name ),
            vehicles:vehicle_id ( brand, model, license_plate ),
            services:service_id ( name )
          )
        `)
        .order("payment_date", { ascending: false });
      if (error) console.error(error);
      setPayments((data as any) || []);
      setLoading(false);
    })();
  }, []);

  const filtered = useMemo(() => {
    return payments.filter((p) => {
      if (methodFilter !== "all" && methodKey(p.payment_method) !== methodFilter) return false;
      if (!search) return true;
      const q = search.toLowerCase();
      const a = p.appointments;
      return (
        a?.clients?.name?.toLowerCase().includes(q) ||
        a?.services?.name?.toLowerCase().includes(q) ||
        a?.vehicles?.license_plate?.toLowerCase().includes(q) ||
        `${a?.vehicles?.brand} ${a?.vehicles?.model}`.toLowerCase().includes(q)
      );
    });
  }, [payments, search, methodFilter]);

  const grouped = useMemo(() => {
    const groups = new Map<string, { label: string; total: number; items: PaymentRow[] }>();
    for (const p of filtered) {
      const d = parseISO(p.payment_date);
      const key = format(d, "yyyy-MM");
      const label = d.toLocaleDateString(loc, { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());
      if (!groups.has(key)) groups.set(key, { label, total: 0, items: [] });
      const g = groups.get(key)!;
      g.items.push(p);
      g.total += Number(p.amount || 0);
    }
    return Array.from(groups.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [filtered, loc]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t("payments.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={methodFilter} onValueChange={setMethodFilter}>
          <SelectTrigger className="w-full sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("payments.allMethods")}</SelectItem>
            {Object.keys(methodMeta).map((k) => <SelectItem key={k} value={k}>{t(`payments.method.${k}`)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <p className="text-muted-foreground">{t("common.loading")}</p>
      ) : grouped.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">{t("payments.empty")}</CardContent></Card>
      ) : (
        <div className="space-y-8">
          {grouped.map(([key, group]) => (
            <section key={key}>
              <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm py-2 mb-3 flex items-baseline justify-between border-b border-border">
                <h2 className="text-lg font-semibold text-foreground">{group.label}</h2>
                <div className="text-sm text-muted-foreground">
                  {t("payments.count", { count: group.items.length })} ·{" "}
                  <span className="font-semibold text-foreground">{formatMoney(Number(group.total) || 0)}</span>
                </div>
              </div>
              <div className="space-y-2">
                {group.items.map((p) => {
                  const mk = methodKey(p.payment_method);
                  const M = methodMeta[mk];
                  const Icon = M.icon;
                  const a = p.appointments;
                  return (
                    <Card key={p.id} role={a?.id ? "button" : undefined} onClick={() => a?.id && setOpenId(a.id)}
                      className={a?.id ? "cursor-pointer transition-colors hover:bg-muted/40 active:bg-muted/60" : ""}>
                      <CardContent className="flex items-center gap-3 px-3 py-3 sm:px-4">
                        <div className={`h-10 w-10 shrink-0 rounded-lg flex items-center justify-center border ${M.cls}`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-foreground truncate">
                              {a?.clients?.name || t("payments.noClient")}
                            </span>
                            <Badge variant="outline" className={M.cls}>{t(M.label)}</Badge>
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {a?.services?.name || a?.service_type || t("payments.service")}
                            {a?.vehicles && ` · ${a.vehicles.brand} ${a.vehicles.model} (${a.vehicles.license_plate})`}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-semibold text-foreground">{formatMoney(Number(Number(p.amount)) || 0)}</div>
                          <div className="text-xs text-muted-foreground">
                            {parseISO(p.payment_date).toLocaleString(loc, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
      <BookingSheet open={openId != null} onOpenChange={(o) => !o && setOpenId(null)} appointmentId={openId ?? undefined} onSaved={() => setOpenId(null)} />
    </div>
  );
}
