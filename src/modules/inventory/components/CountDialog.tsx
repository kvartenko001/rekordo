import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCheck, Minus, Plus, Search } from "lucide-react";
import { db } from "@/shared/api/db";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { toast } from "@/shared/ui/use-toast";
import { CATS, type Cat } from "@/modules/inventory/lib/catalog";
import { applyChanges, fmtQty, minOf, type Item } from "@/modules/inventory/lib/stock";

const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) && n >= 0 ? n : null; };

/**
 * Quick stocktaking: go category by category; tap ✓ when the shelf matches, or type / step the real number.
 * "All match" closes a category in one tap. Only items you touched are saved, so one shelf can be counted on its own.
 */
export function CountDialog({ items, v2, onClose, startCat }: { items: Item[]; v2: boolean; onClose: () => void; startCat: Cat | null }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const cats = CATS.filter((c) => items.some((i) => i.cat === c));
  const [cat, setCat] = useState<Cat | "all">(startCat && cats.includes(startCat) ? startCat : cats[0] ?? "all");
  const [q, setQ] = useState("");
  const [counted, setCounted] = useState<Record<number, string>>({});
  const [note, setNote] = useState("");
  const [review, setReview] = useState(false);
  const inputs = useRef<Record<number, HTMLInputElement | null>>({});

  const shown = items.filter((i) => (cat === "all" || i.cat === cat) && (!q || `${i.name} ${i.brand ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const done = (i: Item) => counted[i.id] !== undefined && num(counted[i.id]) !== null;
  const diff = (i: Item) => (done(i) ? Math.round((num(counted[i.id])! - Number(i.quantity)) * 100) / 100 : 0);
  const checked = items.filter(done);
  const diffs = checked.filter((i) => diff(i) !== 0);
  const catProgress = (c: Cat) => { const l = items.filter((i) => i.cat === c); return `${l.filter(done).length}/${l.length}`; };

  const set = (i: Item, v: string) => setCounted((c) => ({ ...c, [i.id]: v }));
  const step = (i: Item, d: number) => set(i, fmtQty(Math.max(0, (num(counted[i.id] ?? "") ?? Number(i.quantity)) + d)));
  const allMatch = () => setCounted((c) => { const n = { ...c }; for (const i of shown) if (n[i.id] === undefined) n[i.id] = fmtQty(i.quantity); return n; });
  const next = (i: Item) => { const k = shown.findIndex((x) => x.id === i.id); inputs.current[shown[k + 1]?.id]?.focus(); };

  const save = useMutation({
    mutationFn: async () => {
      const changes = checked.map((i) => ({ item: i, after: num(counted[i.id])!, reason: "count" as const }));
      await applyChanges(changes, v2);
      const snapshot = checked.map((i) => ({
        id: i.id, name: i.name, unit: i.unit, previous: Number(i.quantity), counted: num(counted[i.id]),
        needs_restock: num(counted[i.id])! <= 0 || (minOf(i) > 0 && num(counted[i.id])! <= minOf(i)),
      }));
      const { error } = await db.from("stocktakings").insert({
        total_items_checked: checked.length, items_needing_restock: snapshot.filter((s) => s.needs_restock).length,
        notes: [note.trim(), cat !== "all" && checked.every((i) => i.cat === cat) ? t(`inv.cat.${cat}`) : ""].filter(Boolean).join(" · ") || null, snapshot,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: t("inv.countSaved", { count: checked.length }), description: diffs.length ? t("inv.countDiffs", { count: diffs.length }) : t("inv.countAllOk") });
      qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["stock-moves"] }); qc.invalidateQueries({ queryKey: ["stocktakings"] });
      onClose();
    },
    onError: (e: Error) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  const unit = (i: Item) => t(`inv.u.${i.unit ?? "pcs"}`, { defaultValue: i.unit ?? "" });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rk-full flex max-h-[94vh] max-w-3xl flex-col gap-3 overflow-hidden">
        <DialogHeader>
          <DialogTitle>{t("inv.countTitle")}</DialogTitle>
          <DialogDescription className="hidden sm:block">{t("inv.countHint")}</DialogDescription>
          <DialogDescription className="text-xs sm:hidden">{t("inv.countHintShort")}</DialogDescription>
        </DialogHeader>

        {!review ? (
          <>
            <div className="rk-chips flex flex-wrap gap-1.5">
              {cats.map((c) => (
                <button key={c} type="button" onClick={() => setCat(c)}
                  className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", cat === c ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>
                  {t(`inv.cat.${c}`)} <span className="ml-1 font-mono text-xs opacity-70">{catProgress(c)}</span>
                </button>
              ))}
              <button type="button" onClick={() => setCat("all")}
                className={cn("rounded-full border px-3 py-1.5 text-sm", cat === "all" ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>{t("inv.all")}</button>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("inv.search")} className="pl-9" />
              </div>
              <Button variant="outline" className="shrink-0 gap-1.5 px-3" onClick={allMatch} title={t("inv.allMatch")}><CheckCheck className="h-4 w-4" /><span className="hidden min-[400px]:inline">{t("inv.allMatch")}</span></Button>
            </div>

            <div className="-mx-1 min-h-0 flex-1 space-y-1.5 overflow-y-auto px-1">
              {shown.map((i) => {
                const d = diff(i), isDone = done(i);
                return (
                  <div key={i.id} className={cn("flex items-center gap-1.5 rounded-xl border px-2.5 py-2 sm:gap-2 sm:px-3",
                    isDone && d === 0 && "border-accent/50 bg-accent/5", isDone && d !== 0 && "border-amber-500/50 bg-amber-500/5")}>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium leading-tight sm:truncate">{i.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{[i.brand, i.volume].filter(Boolean).join(" · ")}{i.brand || i.volume ? " · " : ""}{t("inv.expected", { qty: fmtQty(i.quantity), unit: unit(i) })}</p>
                    </div>
                    {isDone && d !== 0 && <span className="font-mono text-sm text-amber-600 dark:text-amber-300">{d > 0 ? "+" : ""}{fmtQty(d)}</span>}
                    <Button size="icon" variant={isDone && d === 0 ? "default" : "outline"} className="h-10 w-10 shrink-0 sm:h-9 sm:w-9" title={t("inv.matches")} onClick={() => { set(i, fmtQty(i.quantity)); next(i); }}><Check className="h-4 w-4" /></Button>
                    <Button size="icon" variant="outline" className="h-10 w-9 shrink-0 sm:h-9" onClick={() => step(i, -1)} aria-label="−1"><Minus className="h-4 w-4" /></Button>
                    <Input ref={(el) => { inputs.current[i.id] = el; }} inputMode="decimal" value={counted[i.id] ?? ""} placeholder={fmtQty(i.quantity)}
                      onChange={(e) => set(i, e.target.value)} onKeyDown={(e) => e.key === "Enter" && next(i)}
                      className="h-10 w-14 shrink-0 px-1 text-center font-mono sm:h-9 sm:w-16" />
                    <Button size="icon" variant="outline" className="h-10 w-9 shrink-0 sm:h-9" onClick={() => step(i, 1)} aria-label="+1"><Plus className="h-4 w-4" /></Button>
                  </div>
                );
              })}
              {!shown.length && <p className="py-8 text-center text-sm text-muted-foreground">{t("inv.nothing")}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <span className="mr-auto text-sm">{t("inv.countProgress", { done: checked.length, total: items.length })}{diffs.length ? <span className="ml-1 text-amber-600 dark:text-amber-300">· {t("inv.countDiffs", { count: diffs.length })}</span> : null}</span>
              <Button variant="ghost" className="hidden sm:inline-flex" onClick={onClose}>{t("common.cancel")}</Button>
              <Button disabled={!checked.length} onClick={() => setReview(true)}>{t("inv.countNext")}</Button>
            </div>
          </>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
              <p className="text-sm">{t("inv.countProgress", { done: checked.length, total: items.length })}</p>
              {diffs.length ? (
                <ul className="divide-y rounded-xl border text-sm">
                  {diffs.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 px-3 py-2">
                      <span className="flex-1 truncate">{i.name}</span>
                      <span className="font-mono text-muted-foreground">{fmtQty(i.quantity)} → {counted[i.id]}</span>
                      <span className={cn("w-14 text-right font-mono", diff(i) > 0 ? "text-accent" : "text-rose-500")}>{diff(i) > 0 ? "+" : ""}{fmtQty(diff(i))}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="rounded-xl border border-accent/40 bg-accent/5 px-3 py-2 text-sm">{t("inv.countAllOk")}</p>}
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("inv.countNotePh")} />
            </div>
            <div className="flex justify-end gap-2 border-t pt-3">
              <Button variant="ghost" onClick={() => setReview(false)}>{t("common.back")}</Button>
              <Button onClick={() => save.mutate()} disabled={save.isPending}>{t("inv.countSave")}</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
