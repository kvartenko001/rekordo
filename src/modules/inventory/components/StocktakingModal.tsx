import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { Badge } from "@/shared/ui/badge";
import { ClipboardCheck, Loader2, AlertTriangle } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { toast } from "sonner";

interface Item {
  id: number;
  name: string;
  unit: string | null;
  quantity: number;
  low_stock_at: number | null;
  min_stock_level: number | null;
}

interface StocktakingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: () => void;
}

export function StocktakingModal({ open, onOpenChange, onComplete }: StocktakingModalProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    supabase
      .from("warehouse_items")
      .select("id, name, unit, quantity, low_stock_at, min_stock_level")
      .order("name")
      .then(({ data, error }) => {
        if (error) {
          toast.error("Failed to load items");
        } else {
          const list = (data as any[]) || [];
          setItems(list);
          const initial: Record<number, number> = {};
          list.forEach((i) => (initial[i.id] = i.quantity ?? 0));
          setCounts(initial);
        }
        setLoading(false);
      });
    setNotes("");
  }, [open]);

  const threshold = (i: Item) => i.low_stock_at ?? i.min_stock_level ?? 0;
  const needsRestock = (i: Item) => {
    const c = counts[i.id] ?? 0;
    return c === 0 || (threshold(i) > 0 && c <= threshold(i));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Update each item's quantity
      const updates = items.map((i) =>
        supabase
          .from("warehouse_items")
          .update({ quantity: counts[i.id] ?? 0 })
          .eq("id", i.id)
      );
      await Promise.all(updates);

      const itemsNeedingRestock = items.filter(needsRestock).length;

      const snapshot = items.map((i) => ({
        id: i.id,
        name: i.name,
        previous: i.quantity,
        counted: counts[i.id] ?? 0,
        unit: i.unit,
        needs_restock: needsRestock(i),
      }));

      const { error } = await supabase.from("stocktakings").insert({
        total_items_checked: items.length,
        items_needing_restock: itemsNeedingRestock,
        notes: notes || null,
        snapshot,
      } as any);
      if (error) throw error;

      toast.success("Stocktaking saved");
      onOpenChange(false);
      onComplete();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to save stocktaking");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            New Stocktaking
          </DialogTitle>
          <DialogDescription>
            Count each item, then save to update inventory and create a record.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Add warehouse items first before performing stocktaking.
          </p>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {items.map((item) => {
              const restock = needsRestock(item);
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 p-3 rounded-lg border bg-card/50"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      System: {item.quantity} {item.unit || ""}
                    </p>
                  </div>
                  {restock && (
                    <Badge className="bg-[#32CD32] text-black gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      Low
                    </Badge>
                  )}
                  <Input
                    type="number"
                    min="0"
                    className="w-24"
                    value={counts[item.id] ?? 0}
                    onChange={(e) =>
                      setCounts((c) => ({
                        ...c,
                        [item.id]: Number(e.target.value),
                      }))
                    }
                  />
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="stk-notes">Notes (optional)</Label>
          <Textarea
            id="stk-notes"
            placeholder="Anything noteworthy about this stocktaking..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || items.length === 0}>
            {saving ? "Saving..." : "Save Stocktaking"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
