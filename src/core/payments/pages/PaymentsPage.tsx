import { useTranslation } from "react-i18next";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { PaymentsList } from "@/core/payments/components/PaymentsList";
import { PaymentsAnalytics } from "@/core/payments/components/PaymentsAnalytics";
import { CreditCard, BarChart3, List } from "lucide-react";

export default function PaymentsPage() {
  const { t } = useTranslation();
  return (
    <div className="container mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="rk-title flex items-start gap-3">
        <CreditCard className="h-6 w-6 sm:h-8 sm:w-8 text-primary flex-shrink-0 mt-1" />
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t("pages.payments.title")}</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            {t("pages.payments.subtitle")}
          </p>
        </div>
      </div>

      <Tabs defaultValue="list" className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="list" className="flex items-center gap-2">
            <List className="h-4 w-4" /> {t("payments.tabList")}
          </TabsTrigger>
          <TabsTrigger value="analytics" className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4" /> {t("payments.tabAnalytics")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-6">
          <PaymentsList />
        </TabsContent>
        <TabsContent value="analytics" className="mt-6">
          <PaymentsAnalytics />
        </TabsContent>
      </Tabs>
    </div>
  );
}
