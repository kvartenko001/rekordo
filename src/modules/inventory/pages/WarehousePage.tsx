import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck, Minus, PackagePlus, Plus, Search } from "lucide-react";
import { db } from "@/shared/api/db";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { WarehouseItemPhoto } from "@/modules/inventory/components/WarehouseItemPhoto";
import { ItemDialog } from "@/modules/inventory/components/ItemDialog";
import { CountDialog } from "@/modules/inventory/components/CountDialog";
import { RestockDialog } from "@/modules/inventory/components/RestockDialog";
import { CATS, type Cat } from "@/modules/inventory/lib/catalog";
import { applyChanges, fmtQty, minOf, stateOf, useMoves, useStock, type Item } from "@/modules/inventory/lib/stock";

/** Warehouse in the CRM's style: what is on the shelf by category, what runs low, quick counts and restocks, and what happened. */
export default function WarehousePage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const stock = useStock();
  const items = stock.data?.items ?? [];
  const v2 = stock.data?.v2 ?? false;
  const [tab, setTab] = useState<"stock" | "history">("stock");
  const [cat, setCat] = useState<Cat | "all" | "low">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Item | "new" | null>(null);
  const [count, setCount] = useState(false);
  const [restock, setRestock] = useState<number[] | null>(null);

  const low = items.filter((i) => stateOf(i) !== "ok");
  const value = items.reduce((a, i) => a + Number(i.quantity) * Number(i.cost_per_unit ?? 0), 0);
  const lastCount = items.reduce<string | null>((a, i) => (i.counted_at && (!a || i.counted_at > a) ? i.counted_at : a), null);
  const shown = items.filter((i) => (cat === "all" || (cat === "low" ? stateOf(i) !== "ok" : i.cat === cat))
    && (!q || `${i.name} ${i.brand ?? ""} ${i.supplier ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const groups = CATS.map((c) => ({ c, list: shown.filter((i) => i.cat === c) })).filter((g) => g.list.length);
  const unit = (i: Item) => t(`inv.u.${i.unit ?? "pcs"}`, { defaultValue: i.unit ?? "" });

  const bump = useMutation({
    mutationFn: ({ item, d }: { item: Item; d: number }) => applyChanges([{ item, after: Math.max(0, Math.round((Number(item.quantity) + d) * 100) / 100), reason: d < 0 ? "use" : "restock" }], v2),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["stock-moves"] }); },
  });

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t("pages.inventory.title")}</h1>
          <p className="text-muted-foreground">{t("inv.subtitle")}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button variant="outline" className="gap-2" onClick={() => setCount(true)} disabled={!items.length}><ClipboardCheck className="h-4 w-4" />{t("inv.count")}</Button>
          <Button variant="outline" className="gap-2" onClick={() => setRestock([])} disabled={!items.length}><PackagePlus className="h-4 w-4" />{t("inv.restock")}</Button>
          <Button className="rk-fab gap-2" onClick={() => setOpen("new")}><Plus className="h-4 w-4" />{t("inv.add")}</Button>
        </div>
      </div>

      <div className="rk-kpis grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={t("inv.k.items")} value={String(items.length)} />
        <Kpi label={t("inv.k.low")} value={String(low.length)} tone={low.length ? "text-amber-500" : undefined} onClick={low.length ? () => setCat("low") : undefined} />
        <Kpi label={t("inv.k.value")} value={formatMoney(value, undefined, 0)} />
        <Kpi label={t("inv.k.counted")} value={lastCount ? new Date(lastCount).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" }) : "—"} />
      </div>

      {low.length > 0 && tab === "stock" && cat !== "low" && (
        <Card className="border-amber-500/40">
          <CardContent className="flex flex-wrap items-center gap-2 p-3">
            <span className="mr-1 text-sm font-semibold">{t("inv.lowTitle", { count: low.length })}</span>
            {low.slice(0, 8).map((i) => (
              <button key={i.id} type="button" onClick={() => setOpen(i)}
                className={cn("rounded-full border px-2.5 py-1 text-xs", stateOf(i) === "out" ? "border-rose-500/50 text-rose-600 dark:text-rose-300" : "border-amber-500/50 text-amber-700 dark:text-amber-300")}>
                {i.name} · {fmtQty(i.quantity)}
              </button>
            ))}
            <Button size="sm" className="ml-auto gap-1.5" onClick={() => setRestock(low.map((i) => i.id))}><PackagePlus className="h-4 w-4" />{t("inv.orderLow")}</Button>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border bg-muted/40 p-1" role="tablist">
          {(["stock", "history"] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
              className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", tab === v ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}>{t(`inv.tab.${v}`)}</button>
          ))}
        </div>
        {tab === "stock" && (
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("inv.search")} className="pl-9" />
          </div>
        )}
      </div>

      {tab === "stock" ? (
        <>
          <div className="rk-chips flex flex-wrap gap-1.5">
            {(["all", "low", ...CATS.filter((c) => items.some((i) => i.cat === c))] as (Cat | "all" | "low")[]).map((c) => {
              const n = c === "all" ? items.length : c === "low" ? low.length : items.filter((i) => i.cat === c).length;
              return (
                <button key={c} type="button" onClick={() => setCat(c)}
                  className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", cat === c ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>
                  {c === "all" ? t("inv.all") : c === "low" ? t("inv.lowShort") : t(`inv.cat.${c}`)} <span className="ml-1 font-mono text-xs opacity-70">{n}</span>
                </button>
              );
            })}
          </div>

          {stock.isLoading ? <p className="text-muted-foreground">{t("common.loading")}</p>
            : !items.length ? (
              <Card><CardContent className="space-y-3 py-10 text-center">
                <p className="text-muted-foreground">{t("inv.empty")}</p>
                <Button className="gap-2" onClick={() => setOpen("new")}><Plus className="h-4 w-4" />{t("inv.add")}</Button>
              </CardContent></Card>
            ) : groups.map(({ c, list }) => (
              <section key={c} className="space-y-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold">{t(`inv.cat.${c}`)}</h2>
                  <span className="text-xs text-muted-foreground">{list.length}</span>
                </div>
                <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                  {list.map((i) => {
                    const st = stateOf(i), min = minOf(i), pct = min > 0 ? Math.min(100, (Number(i.quantity) / (min * 2)) * 100) : 100;
                    return (
                      <div key={i.id} className={cn("flex min-w-0 items-center gap-2 rounded-2xl border bg-card p-2.5 pr-2.5 sm:gap-3 sm:pr-3", st === "out" && "border-rose-500/50", st === "low" && "border-amber-500/50")}>
                        <button type="button" onClick={() => setOpen(i)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left sm:gap-3">
                          <WarehouseItemPhoto path={i.photo} className="h-10 w-10 shrink-0 rounded-xl sm:h-12 sm:w-12" alt={i.name} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{i.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">{[i.brand, i.volume, i.supplier].filter(Boolean).join(" · ") || " "}</span>
                            <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted">
                              <span className={cn("block h-full rounded-full", st === "out" ? "bg-rose-500" : st === "low" ? "bg-amber-500" : "bg-accent")} style={{ width: `${Math.max(st === "out" ? 0 : 4, pct)}%` }} />
                            </span>
                          </span>
                        </button>
                        <div className="w-[68px] shrink-0 text-right sm:w-24">
                          <p className={cn("font-mono text-lg font-semibold leading-tight", st === "out" && "text-rose-500", st === "low" && "text-amber-500")}>{fmtQty(i.quantity)}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{unit(i)}{min ? ` · ${t("inv.minShort", { n: fmtQty(min) })}` : ""}</p>
                        </div>
                        <div className="flex shrink-0 flex-col gap-1">
                          <Button size="icon" variant="outline" className="h-7 w-7" title={t("inv.plusOne")} onClick={() => bump.mutate({ item: i, d: 1 })} disabled={bump.isPending}><Plus className="h-3.5 w-3.5" /></Button>
                          <Button size="icon" variant="outline" className="h-7 w-7" title={t("inv.minusOne")} onClick={() => bump.mutate({ item: i, d: -1 })} disabled={bump.isPending || Number(i.quantity) <= 0}><Minus className="h-3.5 w-3.5" /></Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          {items.length > 0 && !groups.length && <p className="py-6 text-center text-sm text-muted-foreground">{t("inv.nothing")}</p>}
        </>
      ) : <History />}

      {open && <ItemDialog item={open === "new" ? null : open} items={items} v2={v2} defaultCat={cat !== "all" && cat !== "low" ? cat : null} onClose={() => setOpen(null)} />}
      {count && <CountDialog items={items} v2={v2} startCat={cat !== "all" && cat !== "low" ? cat : null} onClose={() => setCount(false)} />}
      {restock && <RestockDialog items={items} v2={v2} only={restock.length ? restock : undefined} onClose={() => setRestock(null)} />}
    </div>
  );
}

function Kpi({ label, value, tone, onClick }: { label: string; value: string; tone?: string; onClick?: () => void }) {
  const body = <CardContent className="p-4"><div className="text-xs text-muted-foreground">{label}</div><div className={cn("mt-1 text-2xl font-bold tabular-nums", tone)}>{value}</div></CardContent>;
  return <Card className={cn(onClick && "cursor-pointer transition-colors hover:border-foreground/30")} onClick={onClick}>{body}</Card>;
}

/** Every change on the shelf, and past stocktakings with what differed. */
function History() {
  const { t } = useTranslation();
  const moves = useMoves(undefined, 100);
  const counts = useQuery({
    queryKey: ["stocktakings"],
    queryFn: async () => {
      const { data } = await db.from("stocktakings").select("id, stocktaking_date, total_items_checked, items_needing_restock, notes, snapshot, created_at").order("created_at", { ascending: false }).limit(20);
      return (data ?? []) as { id: string; created_at: string; total_items_checked: number; items_needing_restock: number; notes: string | null; snapshot: { name: string; previous: number; counted: number }[] }[];
    },
  });
  const when = (iso: string) => new Date(iso).toLocaleString(currentLocaleTag(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
      <Card className="overflow-hidden">
        <h3 className="border-b px-4 py-2.5 text-sm font-semibold">{t("inv.moves")}</h3>
        {!(moves.data ?? []).length ? <p className="p-6 text-center text-sm text-muted-foreground">{t("inv.noMoves")}</p> : (
          <ul className="max-h-[60vh] divide-y overflow-y-auto text-sm">
            {(moves.data ?? []).map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2">
                <span className="w-24 shrink-0 text-xs text-muted-foreground">{when(m.created_at)}</span>
                <span className="min-w-0 flex-1"><span className="block truncate">{m.warehouse_items?.name ?? "—"}</span><span className="block truncate text-xs text-muted-foreground">{t(`inv.reason.${m.reason}`)}{m.note ? ` · ${m.note}` : ""}</span></span>
                <span className={cn("font-mono", Number(m.delta) > 0 ? "text-accent" : Number(m.delta) < 0 ? "text-rose-500" : "text-muted-foreground")}>{Number(m.delta) > 0 ? "+" : ""}{fmtQty(m.delta)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="overflow-hidden">
        <h3 className="border-b px-4 py-2.5 text-sm font-semibold">{t("inv.counts")}</h3>
        {!(counts.data ?? []).length ? <p className="p-6 text-center text-sm text-muted-foreground">{t("inv.noCounts")}</p> : (
          <ul className="max-h-[60vh] divide-y overflow-y-auto text-sm">
            {(counts.data ?? []).map((c) => {
              const d = (c.snapshot ?? []).filter((s) => Number(s.counted) !== Number(s.previous));
              return (
                <li key={c.id} className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{when(c.created_at)}</span>
                    <span className="text-xs text-muted-foreground">{t("inv.checkedN", { count: c.total_items_checked })}{c.notes ? ` · ${c.notes}` : ""}</span>
                    <span className={cn("ml-auto text-xs", d.length ? "text-amber-600 dark:text-amber-300" : "text-accent")}>{d.length ? t("inv.countDiffs", { count: d.length }) : t("inv.countAllOk")}</span>
                  </div>
                  {d.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{d.slice(0, 6).map((s) => `${s.name} ${fmtQty(s.previous)}→${fmtQty(s.counted)}`).join(" · ")}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
