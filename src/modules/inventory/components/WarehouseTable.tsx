import { useState, useEffect } from "react";
import { supabase } from "@/shared/api/supabase/client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Badge } from "@/shared/ui/badge";
import { AlertTriangle, Package } from "lucide-react";

interface WarehouseItem {
  id: number;
  name: string;
  category: string | null;
  unit: string | null;
  quantity: number;
  min_stock_level: number | null;
  created_at: string;
}

export function WarehouseTable({ refreshToken = 0 }: { refreshToken?: number }) {
  const [items, setItems] = useState<WarehouseItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchItems();
  }, [refreshToken]);

  const fetchItems = async () => {
    try {
      const { data, error } = await supabase
        .from("warehouse_items")
        .select("*")
        .order("name");

      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error("Error fetching warehouse items:", error);
    } finally {
      setLoading(false);
    }
  };

  const isLowStock = (item: WarehouseItem) => {
    return item.min_stock_level && item.quantity <= item.min_stock_level;
  };

  const isOutOfStock = (item: WarehouseItem) => {
    return item.quantity === 0;
  };

  const needsRestock = (item: WarehouseItem) => {
    return isOutOfStock(item) || isLowStock(item);
  };

  if (loading) {
    return <div className="flex justify-center py-8">Loading...</div>;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Category</TableHead>
          <TableHead>Quantity</TableHead>
          <TableHead>Unit</TableHead>
          <TableHead>Min Stock</TableHead>
          <TableHead>Stock Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="font-medium">{item.name}</TableCell>
            <TableCell>
              <Badge variant="secondary">{item.category || 'N/A'}</Badge>
            </TableCell>
            <TableCell>{item.quantity}</TableCell>
            <TableCell>{item.unit || 'N/A'}</TableCell>
            <TableCell>{item.min_stock_level || 'N/A'}</TableCell>
            <TableCell>
              {needsRestock(item) ? (
                <Badge 
                  className="flex items-center gap-1 bg-[#32CD32] text-black hover:bg-[#32CD32]/80 font-semibold"
                >
                  <AlertTriangle className="h-3 w-3" />
                  NEEDS RESTOCK
                </Badge>
              ) : (
                <Badge variant="default">In Stock</Badge>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}