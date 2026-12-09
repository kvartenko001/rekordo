import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { StaffCards } from "@/core/staff/components/StaffCards";
import { StaffTable } from "@/core/staff/components/StaffTable";
import { CreateStaffForm } from "@/core/staff/components/CreateStaffForm";
import { Button } from "@/shared/ui/button";
import { Plus } from "lucide-react";

export default function StaffPage() {
  const { t } = useTranslation();
  const [isCreateFormOpen, setIsCreateFormOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const handleStaffCreated = () => {
    setRefreshTrigger(prev => prev + 1);
    setIsCreateFormOpen(false);
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t("pages.staff.title")}</h1>
          <p className="text-sm sm:text-base text-muted-foreground">{t("pages.staff.subtitle")}</p>
        </div>
        <Button onClick={() => setIsCreateFormOpen(true)} className="rk-fab w-full sm:w-auto">
          <Plus className="h-4 w-4 mr-2" />
          {t("staffList.add")}
        </Button>
      </div>

      <Tabs defaultValue="cards" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="cards" className="text-sm">{t("staffList.cards")}</TabsTrigger>
          <TabsTrigger value="table" className="text-sm">{t("staffList.table")}</TabsTrigger>
        </TabsList>
        
        <TabsContent value="cards" className="space-y-4">
          <StaffCards refreshTrigger={refreshTrigger} />
        </TabsContent>
        
        <TabsContent value="table" className="space-y-4">
          <StaffTable refreshTrigger={refreshTrigger} />
        </TabsContent>
      </Tabs>

      <CreateStaffForm 
        open={isCreateFormOpen}
        onOpenChange={setIsCreateFormOpen}
        onSuccess={handleStaffCreated}
      />
    </div>
  );
}