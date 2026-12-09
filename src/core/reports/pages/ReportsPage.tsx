import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { PeriodReport } from "@/core/reports/components/PeriodReport";
import { CertificatesReport } from "@/core/reports/components/CertificatesReport";

const TABS = ["day", "month", "year", "certificates"] as const;

/** Reports: a day, a month, a year and gift certificates — live from bookings, payments, shifts and pay. */
export default function ReportsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = (TABS as readonly string[]).includes(params.get("tab") ?? "") ? params.get("tab")! : "day";
  return (
    <div className="container mx-auto space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{t("pages.reports.title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("rep.subtitle")}</p>
      </div>
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList className="grid h-auto w-full grid-cols-4">
          {TABS.map((k) => <TabsTrigger key={k} value={k} className="py-1.5 text-xs sm:text-sm">{t(`rep.tab.${k}`)}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="day" className="mt-5"><PeriodReport mode="day" /></TabsContent>
        <TabsContent value="month" className="mt-5"><PeriodReport mode="month" /></TabsContent>
        <TabsContent value="year" className="mt-5"><PeriodReport mode="year" /></TabsContent>
        <TabsContent value="certificates" className="mt-5"><CertificatesReport /></TabsContent>
      </Tabs>
    </div>
  );
}
