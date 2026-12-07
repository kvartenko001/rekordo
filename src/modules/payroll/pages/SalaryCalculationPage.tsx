import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Calculator, DollarSign, TrendingUp, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { SalaryGrid } from "@/modules/payroll/components/salary/SalaryGrid";
import { SalaryStats } from "@/modules/payroll/components/salary/SalaryStats";
import { SalarySummary } from "@/modules/payroll/components/salary/SalarySummary";

export default function SalaryCalculationPage() {
  const { t } = useTranslation();
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  return (
    <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex items-start gap-3">
          <Calculator className="h-6 w-6 sm:h-8 sm:w-8 text-primary flex-shrink-0 mt-1" />
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t("pages.salary.title")}</h1>
            <p className="text-sm sm:text-base text-muted-foreground">{t("pages.salary.subtitle")}</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <Badge variant="outline" className="text-xs sm:text-sm w-fit">
            Year {selectedYear}
          </Badge>
          <div className="flex gap-2 overflow-x-auto">
            <button 
              onClick={() => setSelectedYear(selectedYear - 1)}
              className="px-3 py-1 text-sm rounded border hover:bg-accent flex-shrink-0"
            >
              {selectedYear - 1}
            </button>
            <button 
              onClick={() => setSelectedYear(new Date().getFullYear())}
              className="px-3 py-1 text-sm rounded border bg-primary text-primary-foreground flex-shrink-0"
            >
              {new Date().getFullYear()}
            </button>
            <button 
              onClick={() => setSelectedYear(selectedYear + 1)}
              className="px-3 py-1 text-sm rounded border hover:bg-accent flex-shrink-0"
            >
              {selectedYear + 1}
            </button>
          </div>
        </div>
      </div>

      <SalaryStats year={selectedYear} />
      
      <div className="mt-8">
        <SalarySummary year={selectedYear} />
      </div>
      
      <div className="mt-8">
        <SalaryGrid year={selectedYear} />
      </div>
    </div>
  );
}