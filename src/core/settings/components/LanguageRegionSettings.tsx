import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Globe, Coins, Clock } from "lucide-react";
import { Card } from "@/shared/ui/card";
import { Label } from "@/shared/ui/label";
import { Button } from "@/shared/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { supabase } from "@/shared/api/supabase/client";
import { useMembership } from "@/shared/api/organization";
import { LANGUAGES, setLanguage, type LanguageCode } from "@/shared/i18n";
import { formatMoney, setMoneyCurrency } from "@/shared/lib/money";
import { useToast } from "@/shared/hooks/use-toast";

const CURRENCIES = ["EUR", "CHF", "GBP", "USD", "PLN", "CZK", "HUF", "UAH", "AED"];
const TIMEZONES = [
  "Europe/Vienna", "Europe/Berlin", "Europe/Zurich", "Europe/London", "Europe/Warsaw",
  "Europe/Prague", "Europe/Budapest", "Europe/Kyiv", "Asia/Dubai", "America/New_York",
];

/** Language is personal (this browser + profile); currency and time zone belong to the studio. */
export default function LanguageRegionSettings() {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const isOwner = me?.role === "owner";
  const [currency, setCurrency] = useState("EUR");
  const [timezone, setTimezone] = useState("Europe/Vienna");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (me?.org) {
      setCurrency(me.org.currency);
      setTimezone(me.org.timezone);
    }
  }, [me?.org]);

  const changeLanguage = async (code: LanguageCode) => {
    setLanguage(code);
    const { data } = await supabase.auth.getUser();
    if (data.user) await supabase.from("profiles").update({ locale: code } as never).eq("id", data.user.id);
  };

  const saveRegion = async () => {
    if (!me) return;
    setSaving(true);
    const { error } = await supabase
      .from("organizations" as never)
      .update({ currency, timezone } as never)
      .eq("id", me.orgId);
    setSaving(false);
    if (error) {
      toast({ title: t("common.error"), description: error.message, variant: "destructive" });
      return;
    }
    setMoneyCurrency(currency);
    qc.invalidateQueries();
    toast({ title: t("common.saved") });
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="mb-6 flex items-start gap-3">
          <Globe className="mt-1 h-6 w-6 text-primary" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">{t("settings.language.title")}</h2>
            <p className="text-muted-foreground">{t("settings.language.hint")}</p>
          </div>
        </div>
        <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
          {LANGUAGES.map((l) => {
            const active = i18n.language === l.code;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => changeLanguage(l.code)}
                className={
                  "flex items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors " +
                  (active ? "border-accent bg-accent/10" : "border-border hover:bg-muted")
                }
                aria-pressed={active}
              >
                <span className="font-medium">{l.label}</span>
                <span className="text-xs uppercase text-muted-foreground">{l.code}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-6 flex items-start gap-3">
          <Coins className="mt-1 h-6 w-6 text-primary" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">{t("settings.region.title")}</h2>
            <p className="text-muted-foreground">{isOwner ? t("settings.region.hint") : t("settings.region.ownerOnly")}</p>
          </div>
        </div>
        <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>{t("settings.region.currency")}</Label>
            <Select value={currency} onValueChange={setCurrency} disabled={!isOwner}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c} value={c}>{c} · {formatMoney(1234.5, c)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{t("settings.region.timezone")}</Label>
            <Select value={timezone} onValueChange={setTimezone} disabled={!isOwner}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TIMEZONES.map((z) => <SelectItem key={z} value={z}>{z.replace("_", " ")}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        {isOwner && (
          <Button className="mt-6" onClick={saveRegion} disabled={saving}>{t("common.save")}</Button>
        )}
      </Card>
    </div>
  );
}
