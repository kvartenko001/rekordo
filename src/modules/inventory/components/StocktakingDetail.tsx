import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Package } from "lucide-react";

interface Stocktaking {
  id: number;
  stocktaking_date: string;
  month_year: string;
  total_items_checked: number;
  items_needing_restock: number;
  notes: string | null;
  created_at: string;
}

interface StocktakingDetailProps {
  stocktaking: Stocktaking | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBack: () => void;
}

export function StocktakingDetail({ stocktaking, open, onOpenChange, onBack }: StocktakingDetailProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Stocktaking Details
          </DialogTitle>
        </DialogHeader>
        <div className="text-center py-8">
          <p className="text-muted-foreground">
            Stocktaking details require additional database tables to be set up.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
