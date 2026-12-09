import { useQuery } from "@tanstack/react-query";
import { db } from "@/shared/api/db";
import { catOf, type Cat } from "@/modules/inventory/lib/catalog";
import { currentLocaleTag } from "@/shared/lib/money";

export interface Item {
  id: number; name: string; category: string | null; brand: string | null; volume: string | null; sku: string | null;
  quantity: number; unit: string | null; min_stock_level: number | null; low_stock_at: number | null;
  cost_per_unit: number | null; supplier: string | null; photo: string | null; notes: string | null;
  counted_at: string | null; created_at: string | null;
  cat: Cat;
}
export type MoveReason = "restock" | "use" | "count" | "adjust";
export interface Move { id: number; item_id: number; delta: number; after: number | null; reason: MoveReason; note: string | null; created_at: string; warehouse_items?: { name: string; unit: string | null } | null }

export const minOf = (i: Pick<Item, "min_stock_level" | "low_stock_at">) => Math.max(Number(i.min_stock_level ?? 0), Number(i.low_stock_at ?? 0));
export const stateOf = (i: Item): "out" | "low" | "ok" => (Number(i.quantity) <= 0 ? "out" : minOf(i) > 0 && Number(i.quantity) <= minOf(i) ? "low" : "ok");
/** How much to order to get comfortably above the minimum. */
export const toOrder = (i: Item) => Math.max(1, Math.ceil(minOf(i) * 2 - Number(i.quantity)));
export const fmtQty = (n: number | null | undefined) => {
  const v = Number(n ?? 0);
  return Number.isInteger(v) ? String(v) : v.toLocaleString(currentLocaleTag(), { maximumFractionDigits: 2 });
};

const COLS = "id, name, category, brand, volume, sku, quantity, unit, min_stock_level, low_stock_at, cost_per_unit, supplier, photo, notes, counted_at, created_at";
const OLD = "id, name, category, quantity, unit, min_stock_level, low_stock_at, cost_per_unit, supplier, photo, created_at";

/** All items. Works before the database update too (then brand, size and history are simply empty). */
export function useStock() {
  return useQuery({
    queryKey: ["stock"],
    queryFn: async () => {
      let r: { data: unknown[] | null; error: unknown } = await db.from("warehouse_items").select(COLS).order("name");
      let v2 = true;
      if (r.error) { r = await db.from("warehouse_items").select(OLD).order("name"); v2 = false; }
      if (r.error) throw r.error;
      const items = ((r.data ?? []) as Omit<Item, "cat">[]).map((i) => ({
        brand: null, volume: null, sku: null, notes: null, counted_at: null, ...i,
        quantity: Number(i.quantity ?? 0), cat: catOf(i.category),
      })) as Item[];
      return { items, v2 };
    },
  });
}

export function useMoves(itemId?: number, limit = 60) {
  return useQuery({
    queryKey: ["stock-moves", itemId ?? "all", limit],
    queryFn: async () => {
      let q = db.from("stock_moves").select("id, item_id, delta, after, reason, note, created_at, warehouse_items(name, unit)").order("created_at", { ascending: false }).limit(limit);
      if (itemId) q = q.eq("item_id", itemId);
      const { data, error } = await q;
      if (error) return [] as Move[];
      return (data ?? []) as unknown as Move[];
    },
  });
}

/** Sets new quantities and writes one log line per change. `v2` = the database already has the log. */
export async function applyChanges(changes: { item: Item; after: number; reason: MoveReason; note?: string; cost?: number | null }[], v2: boolean) {
  const now = new Date().toISOString();
  for (const c of changes) {
    const patch: Record<string, unknown> = { quantity: c.after };
    if (v2) patch.updated_at = now;
    if (v2 && c.reason === "count") patch.counted_at = now;
    if (c.cost != null && c.cost > 0) patch.cost_per_unit = c.cost;
    const { error } = await db.from("warehouse_items").update(patch).eq("id", c.item.id);
    if (error) throw error;
  }
  if (v2) {
    const rows = changes.filter((c) => c.after !== Number(c.item.quantity) || c.reason === "count").map((c) => ({
      item_id: c.item.id, delta: Math.round((c.after - Number(c.item.quantity)) * 100) / 100, after: c.after, reason: c.reason, note: c.note?.trim() || null,
    }));
    if (rows.length) await db.from("stock_moves").insert(rows);
  }
}
