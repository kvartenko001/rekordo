import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Plus, Package, Grid, List, CheckCircle, History } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { CreateWarehouseItemForm } from "@/modules/inventory/components/CreateWarehouseItemForm";
import { WarehouseTable } from "@/modules/inventory/components/WarehouseTable";
import { WarehouseCards } from "@/modules/inventory/components/WarehouseCards";
import { StocktakingModal } from "@/modules/inventory/components/StocktakingModal";
import { StocktakingHistory } from "@/modules/inventory/components/StocktakingHistory";

export default function WarehousePage() {
  const { t } = useTranslation();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showStocktakingModal, setShowStocktakingModal] = useState(false);
  const [showStocktakingHistory, setShowStocktakingHistory] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  return (
    <div className="container mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 sm:h-6 sm:w-6" />
          <h1 className="text-2xl sm:text-3xl font-bold">{t("pages.inventory.title")}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button 
            variant="outline" 
            onClick={() => setShowStocktakingHistory(true)}
            className="flex items-center gap-2 text-sm"
            size="sm"
          >
            <History className="h-4 w-4" />
            History
          </Button>
          <Button 
            variant="outline" 
            onClick={() => setShowStocktakingModal(true)}
            className="flex items-center gap-2 text-sm"
            size="sm"
          >
            <CheckCircle className="h-4 w-4" />
            Stocktaking
          </Button>
          <Button onClick={() => setShowCreateForm(true)} size="sm" className="text-sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Item
          </Button>
        </div>
      </div>

      <Tabs defaultValue="cards" className="space-y-4">
        <TabsList>
          <TabsTrigger value="cards" className="flex items-center gap-2 text-sm">
            <Grid className="h-4 w-4" />
            Cards
          </TabsTrigger>
          <TabsTrigger value="table" className="flex items-center gap-2 text-sm">
            <List className="h-4 w-4" />
            Table
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cards">
          <WarehouseCards refreshToken={refreshToken} />
        </TabsContent>

        <TabsContent value="table">
          <Card>
            <CardHeader>
              <CardTitle>Warehouse Items</CardTitle>
            </CardHeader>
            <CardContent>
              <WarehouseTable refreshToken={refreshToken} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <CreateWarehouseItemForm 
        open={showCreateForm} 
        onOpenChange={setShowCreateForm}
        onCreated={() => setRefreshToken((t) => t + 1)} 
      />

      <StocktakingModal 
        open={showStocktakingModal}
        onOpenChange={setShowStocktakingModal}
        onComplete={() => setRefreshToken((t) => t + 1)}
      />

      <StocktakingHistory
        open={showStocktakingHistory}
        onOpenChange={setShowStocktakingHistory}
      />
    </div>
  );
}