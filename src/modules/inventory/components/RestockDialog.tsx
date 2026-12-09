import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, PackagePlus, Search, X } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { formatMoney } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { toast } from "@/shared/ui/use-toast";
import { applyChanges, fmtQty, stateOf, toOrder, type Item } from "@/modules/inventory/lib/stock";

const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : 0; };

/**
 * Restock in one go: what is running low is already on the list with a suggested amount.
 * Copy it as an order for the supplier, then, when the delivery arrives, put it on the shelf with one button.
 */
export function RestockDialog({ items, v2, onClose, only }: { items: Item[]; v2: boolean; onClose: () => void; only?: number[] }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const start = only?.length ? items.filter((i) => only.includes(i.id)) : items.filter((i) => stateOf(i) !== "ok");
  const [rows, setRows] = useState<Record<number, { qty: string; cost: string }>>(() =>
    Object.fromEntries(start.map((i) => [i.id, { qty: String(toOrder(i)), cost: i.cost_per_unit ? String(i.cost_per_unit) : "" }])));
  const [q, setQ] = useState("");
  const [note, setNote] = useState("");
  const list = items.filter((i) => rows[i.id]);
  const found = useMemo(() => (q.trim().length < 2 ? [] : items.filter((i) => !rows[i.id] && `${i.name} ${i.brand ?? ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 6)), [q, items, rows]);
  const total = list.reduce((a, i) => a + num(rows[i.id].qty) * num(rows[i.id].cost), 0);
  const unit = (i: Item) => t(`inv.u.${i.unit ?? "pcs"}`, { defaultValue: i.unit ?? "" });

  const order = () => {
    const text = [t("inv.orderHead"), ...list.filter((i) => num(rows[i.id].qty) > 0).map((i) =>
      `• ${[i.brand, i.name, i.volume].filter(Boolean).join(" ")} — ${fmtQty(num(rows[i.id].qty))} ${unit(i)}`)].join("\n");
    navigator.clipboard.writeText(text).then(() => toast({ title: t("inv.orderCopied") }));
  };

  const save = useMutation({
    mutationFn: () => applyChanges(list.filter((i) => num(rows[i.id].qty) > 0).map((i) => ({
      item: i, after: Math.round((Number(i.quantity) + num(rows[i.id].qty)) * 100) / 100, reason: "restock" as const, note, cost: num(rows[i.id].cost) || null,
    })), v2),
    onSuccess: () => {
      toast({ title: t("inv.restocked", { count: list.filter((i) => num(rows[i.id].qty) > 0).length }) });
      qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["stock-moves"] });
      onClose();
    },
    onError: (e: Error) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rk-full flex max-h-[92vh] max-w-2xl flex-col gap-3 overflow-hidden">
        <DialogHeader>
          <DialogTitle>{t("inv.restockTitle")}</DialogTitle>
          <DialogDescription className="hidden sm:block">{t("inv.restockHint")}</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("inv.restockAdd")} className="pl-9" />
          {found.length > 0 && (
            <div className="absolute inset-x-0 top-11 z-10 rounded-xl border bg-popover p-1 shadow-lg">
              {found.map((i) => (
                <button key={i.id} type="button" onClick={() => { setRows({ ...rows, [i.id]: { qty: String(toOrder(i)), cost: i.cost_per_unit ? String(i.cost_per_unit) : "" } }); setQ(""); }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted">
                  <span className="flex-1 truncate">{i.name}</span><span className="font-mono text-xs text-muted-foreground">{fmtQty(i.quantity)} {unit(i)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="-mx-1 min-h-0 flex-1 space-y-1.5 overflow-y-auto px-1">
          {!list.length && <p className="py-8 text-center text-sm text-muted-foreground">{t("inv.restockEmpty")}</p>}
          {list.map((i) => (
            <div key={i.id} className="flex items-center gap-2 rounded-xl border px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{i.name}</p>
                <p className={cn("text-xs", stateOf(i) === "out" ? "text-rose-500" : stateOf(i) === "low" ? "text-amber-600 dark:text-amber-300" : "text-muted-foreground")}>
                  {t("inv.nowHave", { qty: fmtQty(i.quantity), unit: unit(i) })}{i.supplier ? ` · ${i.supplier}` : ""}
                </p>
              </div>
              <span className="text-sm text-muted-foreground">+</span>
              <Input inputMode="decimal" value={rows[i.id].qty} onChange={(e) => setRows({ ...rows, [i.id]: { ...rows[i.id], qty: e.target.value } })} className="h-9 w-16 text-center font-mono" />
              <Input inputMode="decimal" value={rows[i.id].cost} onChange={(e) => setRows({ ...rows, [i.id]: { ...rows[i.id], cost: e.target.value } })} placeholder="€" title={t("inv.cost")} className="h-9 w-20 text-center font-mono" />
              <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground" onClick={() => { const n = { ...rows }; delete n[i.id]; setRows(n); }} aria-label={t("common.delete")}><X className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>

        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("inv.restockNotePh")} />
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <span className="mr-auto text-sm text-muted-foreground">{total ? t("inv.value", { value: formatMoney(total) }) : ""}</span>
          <Button variant="outline" className="gap-1.5" onClick={order} disabled={!list.length}><Copy className="h-4 w-4" />{t("inv.copyOrder")}</Button>
          <Button className="gap-1.5" onClick={() => save.mutate()} disabled={!list.some((i) => num(rows[i.id].qty) > 0) || save.isPending}><PackagePlus className="h-4 w-4" />{t("inv.receive")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
