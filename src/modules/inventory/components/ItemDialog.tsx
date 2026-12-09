import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Minus, Plus, Sparkles, Trash2 } from "lucide-react";
import { db } from "@/shared/api/db";
import { supabase } from "@/shared/api/supabase/client";
import { useMembership, isManager } from "@/shared/api/organization";
import { cn } from "@/shared/lib/utils";
import { formatMoney, currentLocaleTag } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { toast } from "@/shared/ui/use-toast";
import { WarehousePhotoUpload } from "@/modules/inventory/components/WarehousePhotoUpload";
import { CATS, brandsFor, productsFor, type Cat, type Product } from "@/modules/inventory/lib/catalog";
import { applyChanges, fmtQty, minOf, useMoves, type Item } from "@/modules/inventory/lib/stock";

export const UNITS = ["pcs", "bottle", "canister", "roll", "l", "ml", "kg", "m", "pack"];

interface Draft { key: string; name: string; brand: string; volume: string; unit: string; qty: string; min: string; cost: string }
const blank = (cat: Cat): Draft => ({ key: "free", name: "", brand: "", volume: "", unit: cat === "pads" || cat === "towels" || cat === "tools" ? "pcs" : cat === "film" ? "roll" : "bottle", qty: "", min: "", cost: "" });
const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : 0; };

/**
 * Add stock with the assistant (pick a category, type a brand, tap the products it offers — one or many at once),
 * or open an item: edit it, take some out or put some in, see what happened to it.
 */
export function ItemDialog({ item, items, v2, defaultCat, onClose }: {
  item: Item | null; items: Item[]; v2: boolean; defaultCat: Cat | null; onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const editing = !!item;
  const [cat, setCat] = useState<Cat>(item?.cat ?? defaultCat ?? "wash");
  const [brand, setBrand] = useState(item?.brand ?? "");
  const [picked, setPicked] = useState<Draft[]>([]);
  const [one, setOne] = useState<Draft>(() => item ? {
    key: "edit", name: item.name, brand: item.brand ?? "", volume: item.volume ?? "", unit: item.unit ?? "pcs",
    qty: fmtQty(item.quantity), min: minOf(item) ? fmtQty(minOf(item)) : "", cost: item.cost_per_unit ? String(item.cost_per_unit) : "",
  } : blank(cat));
  const [supplier, setSupplier] = useState(item?.supplier ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [photo, setPhoto] = useState<string | null>(item?.photo ?? null);
  const [aiMore, setAiMore] = useState<Product[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const moves = useMoves(item?.id, 30);

  const have = useMemo(() => new Set(items.map((i) => i.name.toLowerCase())), [items]);
  const offers = useMemo(() => {
    const list = productsFor(brand, cat).map((x) => ({ ...x.product, brand: x.brand }));
    for (const a of aiMore) if (!list.some((x) => x.name === a.name)) list.push({ ...a, brand: brand.trim() });
    return list;
  }, [brand, cat, aiMore]);
  const brandChips = brandsFor(cat).slice(0, 12);

  useEffect(() => { if (!editing) { setPicked([]); setAiMore([]); } }, [cat, editing]);

  const toggle = (pr: Product & { brand: string }) => {
    const key = `${pr.brand}|${pr.name}`;
    if (picked.some((d) => d.key === key)) setPicked(picked.filter((d) => d.key !== key));
    else setPicked([...picked, { key, name: pr.name, brand: pr.brand, volume: pr.volume ?? "", unit: pr.unit, qty: "", min: "", cost: "" }]);
  };

  const askAi = async () => {
    setAiBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("ai-agent", { body: { task: "warehouse_suggest", brand, category: cat, lang: currentLocaleTag() } });
      if (error || !Array.isArray(data?.products)) throw new Error(t("inv.aiOff"));
      setAiMore((data.products as { name: string; unit?: string; volume?: string }[]).slice(0, 20).map((x) => ({ name: x.name, cat, unit: x.unit || "bottle", volume: x.volume })));
    } catch (e) {
      toast({ title: t("inv.aiOff"), description: (e as Error).message === t("inv.aiOff") ? t("inv.aiOffHint") : (e as Error).message });
    } finally { setAiBusy(false); }
  };

  const save = useMutation({
    mutationFn: async () => {
      const extra = (d: Draft) => (v2 ? { brand: d.brand.trim() || null, volume: d.volume.trim() || null, notes: notes.trim() || null } : {});
      const row = (d: Draft) => ({
        name: d.name.trim(), category: cat, unit: d.unit, quantity: num(d.qty), min_stock_level: num(d.min), low_stock_at: num(d.min),
        cost_per_unit: num(d.cost), supplier: supplier.trim() || null, ...extra(d),
      });
      if (editing) {
        const { quantity, ...rest } = row(one);
        const { error } = await db.from("warehouse_items").update({ ...rest, photo }).eq("id", item!.id);
        if (error) throw error;
        if (quantity !== Number(item!.quantity)) await applyChanges([{ item: item!, after: quantity, reason: "adjust", note: t("inv.editedNote") }], v2);
        return 1;
      }
      const list = picked.length ? picked : [one];
      const rows = list.filter((d) => d.name.trim()).map((d, i) => ({ ...row(d), photo: list.length === 1 && i === 0 ? photo : null }));
      if (!rows.length) throw new Error(t("inv.needName"));
      const { data, error } = await db.from("warehouse_items").insert(rows).select("id, quantity");
      if (error) throw error;
      if (v2) {
        const moves = ((data ?? []) as { id: number; quantity: number }[]).filter((r) => Number(r.quantity) > 0)
          .map((r) => ({ item_id: r.id, delta: Number(r.quantity), after: Number(r.quantity), reason: "restock", note: t("inv.firstStock") }));
        if (moves.length) await db.from("stock_moves").insert(moves);
      }
      return rows.length;
    },
    onSuccess: (n) => {
      toast({ title: editing ? t("common.saved") : t("inv.added", { count: n }) });
      qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["stock-moves"] });
      onClose();
    },
    onError: (e: Error) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  const quick = useMutation({
    mutationFn: async (delta: number) => {
      const after = Math.max(0, Math.round((Number(item!.quantity) + delta) * 100) / 100);
      await applyChanges([{ item: item!, after, reason: delta < 0 ? "use" : "restock" }], v2);
      setOne((o) => ({ ...o, qty: fmtQty(after) }));
      item!.quantity = after;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["stock-moves"] }); },
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error, count } = await db.from("warehouse_items").delete({ count: "exact" }).eq("id", item!.id);
      if (error) throw error;
      if (count === 0) throw new Error(t("del.notAllowed"));
    },
    onSuccess: () => { toast({ title: t("inv.deleted") }); qc.invalidateQueries({ queryKey: ["stock"] }); onClose(); },
    onError: (e: Error) => toast({ title: t("del.failed"), description: e.message, variant: "destructive" }),
  });

  const field = (d: Draft, set: (d: Draft) => void, compact = false) => (
    <div className={cn("grid gap-2", compact ? "grid-cols-[1fr_auto_auto_auto] items-center" : "grid-cols-2 sm:grid-cols-4")}>
      {compact ? <span className="min-w-0 truncate text-sm">{d.name}<span className="ml-1 text-xs text-muted-foreground">{d.volume}</span></span> : null}
      <Labeled label={t("inv.qty")} hide={compact}><Input inputMode="decimal" value={d.qty} onChange={(e) => set({ ...d, qty: e.target.value })} placeholder="0" className={cn("font-mono", compact && "h-8 w-20")} /></Labeled>
      <Labeled label={t("inv.min")} hide={compact}><Input inputMode="decimal" value={d.min} onChange={(e) => set({ ...d, min: e.target.value })} placeholder="2" className={cn("font-mono", compact && "h-8 w-20")} /></Labeled>
      <Labeled label={t("inv.cost")} hide={compact}><Input inputMode="decimal" value={d.cost} onChange={(e) => set({ ...d, cost: e.target.value })} placeholder="€" className={cn("font-mono", compact && "h-8 w-20")} /></Labeled>
      {!compact && (
        <Labeled label={t("inv.unit")}>
          <select value={d.unit} onChange={(e) => set({ ...d, unit: e.target.value })} className="h-10 w-full rounded-md border bg-background px-2 text-sm">
            {UNITS.map((u) => <option key={u} value={u}>{t(`inv.u.${u}`)}</option>)}
          </select>
        </Labeled>
      )}
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? item!.name : t("inv.addTitle")}</DialogTitle>
          <DialogDescription>{editing ? [item!.brand, item!.volume, t(`inv.cat.${item!.cat}`)].filter(Boolean).join(" · ") : t("inv.addHint")}</DialogDescription>
        </DialogHeader>

        {editing && (
          <div className="grid grid-cols-4 items-center gap-2 rounded-xl border p-3 sm:flex sm:flex-wrap sm:gap-3">
            <div className="col-span-4 sm:mr-auto">
              <p className="text-xs text-muted-foreground">{t("inv.inStock")}</p>
              <p className="font-mono text-2xl font-semibold">{fmtQty(item!.quantity)} <span className="text-sm font-normal text-muted-foreground">{t(`inv.u.${item!.unit ?? "pcs"}`, { defaultValue: item!.unit ?? "" })}</span></p>
            </div>
            {[-1, -0.5, 0.5, 1].map((d) => (
              <Button key={d} variant="outline" size="sm" className="h-10 gap-1 font-mono sm:h-9" disabled={quick.isPending || (d < 0 && Number(item!.quantity) <= 0)} onClick={() => quick.mutate(d)}>
                {d < 0 ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}{Math.abs(d) === 0.5 ? "½" : "1"}
              </Button>
            ))}
          </div>
        )}

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("inv.category")}</Label>
            <div className="rk-chips flex flex-wrap gap-1.5">
              {CATS.map((c) => (
                <button key={c} type="button" onClick={() => setCat(c)}
                  className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", cat === c ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>
                  {t(`inv.cat.${c}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="inv-brand">{t("inv.brand")}</Label>
            <Input id="inv-brand" value={editing ? one.brand : brand} placeholder={t("inv.brandPh")} list="inv-brands"
              onChange={(e) => (editing ? setOne({ ...one, brand: e.target.value }) : setBrand(e.target.value))} />
            <datalist id="inv-brands">{brandsFor(cat).map((b) => <option key={b} value={b} />)}</datalist>
            {!editing && !brand && (
              <div className="flex flex-wrap gap-1.5">
                {brandChips.map((b) => <button key={b} type="button" onClick={() => setBrand(b)} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:border-foreground/40 hover:text-foreground">{b}</button>)}
              </div>
            )}
          </div>

          {!editing && brand.trim().length >= 2 && (
            <div className="space-y-2 rounded-xl border border-accent/40 bg-accent/5 p-3">
              <p className="flex items-center gap-1.5 text-sm font-medium"><Sparkles className="h-4 w-4 text-accent" />
                {offers.length ? t("inv.offers", { brand: offers[0].brand || brand, cat: t(`inv.cat.${cat}`) }) : t("inv.noOffers")}
              </p>
              {offers.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {offers.map((o) => {
                    const on = picked.some((d) => d.key === `${o.brand}|${o.name}`), owned = have.has(o.name.toLowerCase());
                    return (
                      <button key={o.name} type="button" onClick={() => toggle(o)}
                        className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
                          on ? "border-accent bg-accent text-accent-foreground" : "hover:border-foreground/40", owned && !on && "opacity-50")}
                        title={owned ? t("inv.owned") : undefined}>
                        {on && <Check className="h-3 w-3" />}{o.name}{o.volume ? <span className="opacity-70">· {o.volume}</span> : null}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={askAi} disabled={aiBusy}><Sparkles className="h-3.5 w-3.5" />{t("inv.aiMore")}</Button>
                {picked.length > 0 && <span className="text-xs text-muted-foreground">{t("inv.picked", { count: picked.length })}</span>}
              </div>
            </div>
          )}

          {!editing && picked.length > 1 ? (
            <div className="space-y-2">
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 text-[11px] uppercase text-muted-foreground"><span />
                <span className="w-20">{t("inv.qty")}</span><span className="w-20">{t("inv.min")}</span><span className="w-20">{t("inv.cost")}</span></div>
              {picked.map((d, i) => <div key={d.key}>{field(d, (n) => setPicked(picked.map((x, j) => (j === i ? n : x))), true)}</div>)}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid-cols-1 grid gap-2 sm:grid-cols-[1fr_140px]">
                <Labeled label={t("inv.name")}>
                  <Input value={picked[0]?.name ?? one.name} placeholder={t("inv.namePh")}
                    onChange={(e) => (picked[0] ? setPicked([{ ...picked[0], name: e.target.value }]) : setOne({ ...one, name: e.target.value }))} />
                </Labeled>
                <Labeled label={t("inv.volume")}>
                  <Input value={picked[0]?.volume ?? one.volume} placeholder="500 ml"
                    onChange={(e) => (picked[0] ? setPicked([{ ...picked[0], volume: e.target.value }]) : setOne({ ...one, volume: e.target.value }))} />
                </Labeled>
              </div>
              {picked[0] ? field(picked[0], (n) => setPicked([n])) : field(one, setOne)}
              <div className="grid-cols-1 grid gap-2 sm:grid-cols-2">
                <Labeled label={t("inv.supplier")}><Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder={t("inv.supplierPh")} /></Labeled>
                <Labeled label={t("inv.notes")}><Textarea rows={1} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("inv.notesPh")} /></Labeled>
              </div>
              <WarehousePhotoUpload value={photo} onChange={setPhoto} />
            </div>
          )}

          {editing && (moves.data ?? []).length > 0 && (
            <section className="rounded-xl border">
              <h3 className="border-b px-3 py-2 text-sm font-semibold">{t("inv.history")}</h3>
              <ul className="max-h-48 divide-y overflow-y-auto text-sm">
                {(moves.data ?? []).map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-3 py-1.5">
                    <span className="w-28 shrink-0 text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString(currentLocaleTag(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    <span className="flex-1 truncate">{t(`inv.reason.${m.reason}`)}{m.note ? ` · ${m.note}` : ""}</span>
                    <span className={cn("font-mono", Number(m.delta) > 0 ? "text-accent" : Number(m.delta) < 0 ? "text-rose-500" : "text-muted-foreground")}>{Number(m.delta) > 0 ? "+" : ""}{fmtQty(m.delta)}</span>
                    <span className="w-12 text-right font-mono text-xs text-muted-foreground">→ {fmtQty(m.after)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {editing && isManager(me?.role) && (
              <Button variant="ghost" size="sm" className="mr-auto gap-1.5 text-destructive" onClick={() => { if (window.confirm(t("inv.confirmDelete", { name: item!.name }))) remove.mutate(); }}>
                <Trash2 className="h-4 w-4" />{t("common.delete")}
              </Button>
            )}
            {!editing && picked.length > 0 && <span className="mr-auto text-xs text-muted-foreground">{t("inv.value", { value: formatMoney(picked.reduce((a, d) => a + num(d.qty) * num(d.cost), 0)) })}</span>}
            <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>{editing ? t("common.save") : picked.length > 1 ? t("inv.addN", { count: picked.length }) : t("inv.add")}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Labeled({ label, hide, children }: { label: string; hide?: boolean; children: React.ReactNode }) {
  if (hide) return <>{children}</>;
  return <div className="space-y-1"><Label className="text-xs text-muted-foreground">{label}</Label>{children}</div>;
}
