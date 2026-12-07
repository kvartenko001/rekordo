import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { History, FileText, AlertTriangle, Loader2, ChevronRight } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { supabase } from "@/shared/api/supabase/client";
import { format } from "date-fns";

interface Stocktaking {
  id: string;
  stocktaking_date: string;
  total_items_checked: number;
  items_needing_restock: number;
  notes: string | null;
  snapshot: any[];
  created_at: string;
}

export function StocktakingHistory({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [records, setRecords] = useState<Stocktaking[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Stocktaking | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    setLoading(true);
    supabase
      .from("stocktakings" as any)
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setRecords((data as any[]) || []);
        setLoading(false);
      });
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            {selected ? "Stocktaking Details" : "Stocktaking History"}
          </DialogTitle>
          <DialogDescription>
            {selected
              ? format(new Date(selected.created_at), "PPP p")
              : "Review previous inventory counts"}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : selected ? (
          <div className="flex-1 overflow-y-auto space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Items checked</p>
                <p className="text-xl font-semibold">{selected.total_items_checked}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Need restock</p>
                <p className="text-xl font-semibold text-[#32CD32]">
                  {selected.items_needing_restock}
                </p>
              </div>
            </div>
            {selected.notes && (
              <div className="rounded-lg border p-3 bg-muted/30">
                <p className="text-xs text-muted-foreground mb-1">Notes</p>
                <p className="text-sm">{selected.notes}</p>
              </div>
            )}
            <div className="space-y-1">
              {selected.snapshot.map((row: any) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between p-2 rounded border text-sm"
                >
                  <span className="font-medium truncate">{row.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-muted-foreground text-xs">
                      {row.previous} → <strong className="text-foreground">{row.counted}</strong>{" "}
                      {row.unit || ""}
                    </span>
                    {row.needs_restock && (
                      <Badge className="bg-[#32CD32] text-black gap-1 text-[10px]">
                        <AlertTriangle className="h-3 w-3" />
                        Low
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <Button variant="outline" size="sm" onClick={() => setSelected(null)}>
              Back to list
            </Button>
          </div>
        ) : records.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            No stocktaking records yet.
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-2">
            {records.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelected(r)}
                className="w-full text-left p-3 rounded-lg border bg-card hover:bg-accent transition-colors flex items-center gap-3"
              >
                <div className="h-9 w-9 rounded-lg bg-primary/15 flex items-center justify-center">
                  <FileText className="h-4 w-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">
                    {format(new Date(r.created_at), "PPP")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.total_items_checked} items • {r.items_needing_restock} need restock
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
