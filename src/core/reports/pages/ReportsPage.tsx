import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { MonthlyAnalytics } from "@/core/reports/components/MonthlyAnalytics";
import { DailyAnalytics } from "@/core/reports/components/DailyAnalytics";
import { YearlyAnalytics } from "@/core/reports/components/YearlyAnalytics";
import { CertificateAnalytics } from "@/core/reports/components/CertificateAnalytics";
import { BarChart3, Calendar, TrendingUp, Award, CalendarDays } from "lucide-react";

export default function ReportsPage() {
  const { t } = useTranslation();
  return (
    <div className="container mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex items-start gap-3">
        <BarChart3 className="h-6 w-6 sm:h-8 sm:w-8 text-primary flex-shrink-0 mt-1" />
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t("pages.reports.title")}</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            {t("pages.reports.subtitle")}
          </p>
        </div>
      </div>

      <Tabs defaultValue="daily" className="w-full">
        <TabsList className="grid w-full grid-cols-4 h-auto">
          <TabsTrigger value="daily" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-2 py-1.5">
            <Calendar className="h-3 w-3 sm:h-4 sm:w-4 hidden sm:block" />
            <span className="truncate">Daily</span>
          </TabsTrigger>
          <TabsTrigger value="monthly" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-2 py-1.5">
            <TrendingUp className="h-3 w-3 sm:h-4 sm:w-4 hidden sm:block" />
            <span className="truncate">Monthly</span>
          </TabsTrigger>
          <TabsTrigger value="yearly" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-2 py-1.5">
            <CalendarDays className="h-3 w-3 sm:h-4 sm:w-4 hidden sm:block" />
            <span className="truncate">Yearly</span>
          </TabsTrigger>
          <TabsTrigger value="certificates" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-2 py-1.5">
            <Award className="h-3 w-3 sm:h-4 sm:w-4 hidden sm:block" />
            <span className="truncate">Gift Certificates</span>
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="daily">
          <DailyAnalytics />
        </TabsContent>
        
        <TabsContent value="monthly">
          <MonthlyAnalytics />
        </TabsContent>
        
        <TabsContent value="yearly">
          <YearlyAnalytics />
        </TabsContent>
        
        <TabsContent value="certificates">
          <CertificateAnalytics />
        </TabsContent>
      </Tabs>
    </div>
  );
}
