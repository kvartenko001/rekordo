import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { supabase } from "@/shared/api/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { AlertTriangle } from "lucide-react";
import { WarehouseItemPhoto } from "@/modules/inventory/components/WarehouseItemPhoto";

interface WarehouseItem {
  id: number;
  name: string;
  category: string | null;
  unit: string | null;
  quantity: number;
  min_stock_level: number | null;
  low_stock_at: number | null;
  cost_per_unit: number | null;
  supplier: string | null;
  photo: string | null;
  created_at: string;
}

export function WarehouseCards({ refreshToken = 0 }: { refreshToken?: number }) {
  const [items, setItems] = useState<WarehouseItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchItems();
  }, [refreshToken]);

  const fetchItems = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("warehouse_items")
      .select("*")
      .order("name");
    if (!error) setItems((data as any[]) || []);
    setLoading(false);
  };

  const threshold = (i: WarehouseItem) => i.low_stock_at ?? i.min_stock_level ?? 0;
  const needsRestock = (i: WarehouseItem) =>
    i.quantity === 0 || (threshold(i) > 0 && i.quantity <= threshold(i));

  if (loading) return <div className="flex justify-center py-8">Loading...</div>;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
      {items.map((item) => (
        <Card key={item.id} className="overflow-hidden">
          <div className="aspect-square w-full bg-muted">
            <WarehouseItemPhoto
              path={item.photo}
              alt={item.name}
              className="w-full h-full"
            />
          </div>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="secondary" className="text-xs">
                {item.category || "N/A"}
              </Badge>
              {needsRestock(item) && (
                <Badge className="flex items-center gap-1 bg-[#32CD32] text-black hover:bg-[#32CD32]/80 font-semibold text-xs">
                  <AlertTriangle className="h-3 w-3" />
                  RESTOCK
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <CardTitle className="text-lg leading-tight">{item.name}</CardTitle>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Quantity</span>
                <span className="font-medium">
                  {item.quantity} {item.unit || ""}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Low at</span>
                <span className="font-medium">{threshold(item) || "—"}</span>
              </div>
              {item.cost_per_unit ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Price/unit</span>
                  <span className="font-medium">{formatMoney(Number(Number(item.cost_per_unit)) || 0)}</span>
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ))}

      {items.length === 0 && (
        <div className="col-span-full text-center py-12 text-muted-foreground">
          No warehouse items found. Add your first item to get started.
        </div>
      )}
    </div>
  );
}
