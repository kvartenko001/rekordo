import { useTranslation } from "react-i18next";

export default function FinancePage() {
  const { t } = useTranslation();
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-foreground">{t("nav.finance")}</h1>
      <p className="text-muted-foreground">{t("common.financeSoon")}</p>
    </div>
  );
}
