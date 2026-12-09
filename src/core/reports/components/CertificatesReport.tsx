import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import i18n from "i18next";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { CountUp, useAppeared } from "@/shared/ui/count-up";
import { CERT_PILL, certState, certUses, isStudioGift, useCertExtras, useCertificates } from "@/modules/loyalty/lib/loyalty";
import { ExportButtons } from "@/core/reports/components/ExportButtons";
import { exportToCSV, exportToPDF } from "@/core/reports/lib/reportExport";

const money0 = (v: number) => formatMoney(v, undefined, 0);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Gift certificates for a year: sold, spent, still owed to clients, how much of the sold money is used, what they paid for. */
export function CertificatesReport() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [year, setYear] = useState(new Date().getFullYear());
  const certs = useCertificates();
  const extras = useCertExtras();
  const shown = useAppeared(year);

  const s = useMemo(() => {
    const all = (certs.data ?? []).map((c) => {
      const x = extras[String(c.id)];
      return { c, st: certState(c, x), uses: certUses(c, x), gift: isStudioGift(x) };
    });
    const inYear = (iso: string) => new Date(iso).getFullYear() === year;
    const issued = all.filter((r) => inYear(r.c.created_at));
    const sold = issued.filter((r) => !r.gift);
    const gifts = issued.filter((r) => r.gift);
    const uses = all.flatMap((r) => r.uses.filter((u) => inYear(u.at)).map((u) => ({ ...u, cert: r.c })));
    const months = Array.from({ length: 12 }, (_, i) => ({
      label: new Date(year, i, 1).toLocaleDateString(currentLocaleTag(), { month: "short" }).replace(".", ""),
      sold: sum(sold.filter((r) => new Date(r.c.created_at).getMonth() === i).map((r) => r.st.amount)),
      spent: sum(uses.filter((u) => new Date(u.at).getMonth() === i).map((u) => u.amount)),
    }));
    const byService = Object.entries(uses.reduce<Record<string, number>>((a, u) => { const k = u.note || t("cert.byHand"); a[k] = (a[k] ?? 0) + u.amount; return a; }, {})).sort((a, b) => b[1] - a[1]);
    const owed = sum(all.filter((r) => r.st.status === "active" || r.st.status === "partly").map((r) => r.st.balance));
    const allSold = sum(all.map((r) => r.st.amount));
    const allSpent = sum(all.map((r) => r.st.amount - r.st.balance));
    const status = (["active", "partly", "redeemed", "expired"] as const).map((k) => [k, all.filter((r) => r.st.status === k).length] as const);
    const soon = all.filter((r) => (r.st.status === "active" || r.st.status === "partly") && new Date(r.st.expires).getTime() - Date.now() < 60 * 864e5)
      .sort((a, b) => a.st.expires.localeCompare(b.st.expires));
    return { all, sold, gifts, uses, months, byService, owed, allSold, allSpent, status, soon };
  }, [certs.data, extras, year, t]);

  const doExport = (kind: "csv" | "pdf") => {
    const tt = kind === "pdf" ? i18n.getFixedT("en") : t;
    const data = {
      title: `Rekordo · ${tt("nav.certificates")}`, subtitle: String(year),
      metrics: [
        { label: tt("rep.certSold", { year }), value: money0(sum(s.sold.map((r) => r.st.amount))) },
        { label: tt("rep.certGifted", { year }), value: money0(sum(s.gifts.map((r) => r.st.amount))) },
        { label: tt("rep.certSpent", { year }), value: money0(sum(s.uses.map((u) => u.amount))) },
        { label: tt("rep.certOwed"), value: money0(s.owed) },
        { label: tt("rep.certUsage"), value: `${s.allSold ? Math.round((s.allSpent / s.allSold) * 100) : 0}%` },
      ],
      additionalData: [{ headers: ["№", tt("cert.forWhom"), tt("cert.amount"), tt("cert.balance"), tt("cert.validTo")], rows: s.all.map((r) => [r.c.certificate_number ?? String(r.c.id), r.c.clients?.name ?? "", money0(r.st.amount), money0(r.st.balance), r.st.expires]) }],
    };
    if (kind === "csv") exportToCSV(data, `rekordo-certificates-${year}`); else exportToPDF(data, `rekordo-certificates-${year}`);
    toast.success(t("rep.exported"));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => setYear(year - 1)} aria-label="←"><ChevronLeft className="h-4 w-4" /></Button>
        <Button variant="outline" onClick={() => setYear(new Date().getFullYear())}>{t("rep.thisYear")}</Button>
        <Button variant="outline" size="icon" onClick={() => setYear(year + 1)} aria-label="→"><ChevronRight className="h-4 w-4" /></Button>
        <h2 className="ml-1 text-lg font-semibold">{year}</h2>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => navigate("/certificates")}>{t("rep.allCerts")}</Button>
          <ExportButtons onExportCSV={() => doExport("csv")} onExportPDF={() => doExport("pdf")} disabled={!certs.data} />
        </div>
      </div>

      {certs.isLoading ? <p className="py-16 text-center text-muted-foreground">{t("common.loading")}</p> : (
        <>
          <div className="rk-kpis grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t("rep.certSold", { year })} value={sum(s.sold.map((r) => r.st.amount))} sub={`${t("rep.certCount", { count: s.sold.length })}${s.gifts.length ? ` · ${t("rep.certGiftedSub", { amount: money0(sum(s.gifts.map((r) => r.st.amount))), count: s.gifts.length })}` : ""}`} />
            <Stat label={t("rep.certSpent", { year })} value={sum(s.uses.map((u) => u.amount))} sub={t("rep.visitsWord", { count: s.uses.length })} />
            <Stat label={t("rep.certOwed")} value={s.owed} sub={t("rep.certOwedHint")} accent />
            <div className="rounded-2xl border bg-card p-4">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t("rep.certUsage")}</p>
              <p className="mt-2 font-mono text-2xl font-semibold"><CountUp value={s.allSold ? (s.allSpent / s.allSold) * 100 : 0} format={(n) => `${Math.round(n)}%`} /></p>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"><i className="block h-full rounded-full bg-accent transition-[width] duration-1000" style={{ width: shown && s.allSold ? `${(s.allSpent / s.allSold) * 100}%` : 0 }} /></span>
            </div>
          </div>

          <section className="rounded-2xl border bg-card p-4">
            <h3 className="text-sm font-semibold">{t("rep.certTrend")}</h3>
            <div className="mt-3 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.months} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted) / .4)" }} contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12 }}
                    formatter={(v: number, k) => [money0(v), k === "sold" ? t("rep.sold") : t("rep.spentShort")]} />
                  <Legend formatter={(k) => (k === "sold" ? t("rep.sold") : t("rep.spentShort"))} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="sold" fill="hsl(var(--accent))" radius={[5, 5, 2, 2]} animationDuration={900} />
                  <Bar dataKey="spent" fill="hsl(var(--accent) / .35)" radius={[5, 5, 2, 2]} animationDuration={900} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border bg-card p-4">
              <h3 className="text-sm font-semibold">{t("rep.certPaidFor")}</h3>
              {s.byService.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t("cert.notUsed")}</p> : (
                <ul className="mt-3 space-y-2.5">
                  {s.byService.slice(0, 7).map(([k, v], i) => (
                    <li key={k}>
                      <div className="flex justify-between gap-2 text-sm"><span className="truncate">{k}</span><b className="font-mono text-xs">{money0(v)}</b></div>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted"><i className="block h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: shown ? `${(v / s.byService[0][1]) * 100}%` : 0, transitionDelay: `${i * 60}ms` }} /></span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border bg-card p-4">
              <div className="flex flex-wrap gap-1.5">
                {s.status.map(([k, n]) => <span key={k} className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold", CERT_PILL[k])}>{t(`cert.st.${k}`)} · {n}</span>)}
              </div>
              <h3 className="mt-4 text-sm font-semibold">{t("rep.certSoon")}</h3>
              {s.soon.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("rep.certSoonNone")}</p> : (
                <div className="mt-2 grid gap-1.5">
                  {s.soon.slice(0, 6).map((r) => (
                    <button key={r.c.id} type="button" onClick={() => navigate(`/certificates?open=${r.c.id}`)}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[12px] border px-3 py-2.5 text-left hover:border-foreground/35">
                      <span className="min-w-0"><b className="block truncate text-sm">№ {r.c.certificate_number ?? r.c.id} · {r.c.clients?.name}</b>
                        <small className="text-xs text-amber-300">{t("cert.validUntil", { date: new Date(`${r.st.expires}T12:00:00`).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short", year: "numeric" }) })}</small></span>
                      <b className="font-mono text-sm text-accent">{money0(r.st.balance)}</b>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: number; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-2 font-mono text-2xl font-semibold tabular-nums", accent && "text-accent")}><CountUp value={value} format={(n) => money0(n)} /></p>
      {sub && <p className="mt-1 text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}
