import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Check, TrendingUp, Clock, Users } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { getCurrentOrgId } from "@/shared/api/org";
import { useMembership } from "@/shared/api/organization";
import { useOrg, useOrgSection, useSaveOrgSection } from "@/shared/api/orgSettings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { useToast } from "@/shared/hooks/use-toast";

/** The same plans as on the Rekordo Detail website. */
export const PLANS = [
  { id: "start", name: "Start", desc: "plan.desc.start", price: 19.99, seats: 3, feats: ["plan.f.all", "plan.f.logins", "plan.f.core", "plan.f.qr"] },
  { id: "studio", name: "Studio", desc: "plan.desc.studio", price: 29.99, seats: 10, hot: true, feats: ["plan.f.all", "plan.f.logins", "plan.f.core", "plan.f.qr"] },
  { id: "pro", name: "Pro", desc: "plan.desc.pro", price: 49.99, seats: 25, feats: ["plan.f.all", "plan.f.logins", "plan.f.qr", "plan.f.move"] },
] as const;

const STATUS: Record<string, { label: string; tone: string }> = {
  trialing: { label: "plan.st.trialing", tone: "bg-primary/15 text-primary" },
  active: { label: "plan.st.active", tone: "bg-emerald-500/15 text-emerald-600" },
  past_due: { label: "plan.st.past_due", tone: "bg-amber-500/15 text-amber-600" },
  canceled: { label: "plan.st.canceled", tone: "bg-destructive/15 text-destructive" },
  expired: { label: "plan.st.expired", tone: "bg-destructive/15 text-destructive" },
};
const fmt = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "long", year: "numeric" }) : "";
const eur = (n: number) => formatMoney(n);

interface Billing { plan?: string; requested_plan?: string; requested_at?: string }

export default function SubscriptionPlanSettings() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { data: me } = useMembership();
  const isOwner = me?.role === "owner";
  const org = useOrg();
  const { data: billing } = useOrgSection<Billing>("billing", {});
  const save = useSaveOrgSection();

  const people = useQuery({
    queryKey: ["team-size"],
    queryFn: async () => {
      const orgId = await getCurrentOrgId();
      const { count } = await supabase.from("organization_members" as never).select("user_id", { count: "exact", head: true }).eq("org_id", orgId);
      return count ?? 1;
    },
  });

  const status = org.data?.subscription_status ?? "trialing";
  const s = STATUS[status] ?? STATUS.trialing;
  const daysLeft = org.data ? Math.ceil((new Date(org.data.trial_ends_at).getTime() - Date.now()) / 864e5) : 0;
  const current = billing.plan;
  const fits = PLANS.find((p) => p.seats >= (people.data ?? 1))?.id ?? "pro";

  const choose = (id: string) =>
    save.mutate({ key: "billing", value: { requested_plan: id, requested_at: new Date().toISOString() } }, {
      onSuccess: () => toast({ title: t("plan.sent"), description: t("plan.sentHint") }),
      onError: (e) => toast({ title: t("acc.saveFailed"), description: (e as Error).message, variant: "destructive" }),
    });
  const cancelRequest = () =>
    save.mutate({ key: "billing", value: { requested_plan: undefined, requested_at: undefined } }, {
      onSuccess: () => toast({ title: t("plan.withdrawn") }),
    });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><TrendingUp className="h-5 w-5" />{t("plan.yours")}</CardTitle>
          <CardDescription>{t("plan.yoursHint", { studio: me?.org.name ?? "" })}</CardDescription>
        </CardHeader>
        <CardContent className="grid-cols-1 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground">{t("plan.status")}</p>
            <Badge variant="outline" className={`mt-2 ${s.tone}`}>{t(s.label)}</Badge>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" />{status === "trialing" ? t("plan.trialEnds") : t("plan.renews")}</p>
            <p className="mt-1 font-semibold">{status === "trialing" ? fmt(org.data?.trial_ends_at) : fmt(org.data?.current_period_end) || "—"}</p>
            {status === "trialing" && daysLeft > 0 && <p className="text-xs text-muted-foreground">{t("plan.daysLeft", { count: daysLeft })}</p>}
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground flex items-center gap-1"><Users className="h-3 w-3" />{t("plan.logins")}</p>
            <p className="mt-1 font-semibold">{people.data ?? "…"}</p>
            <p className="text-xs text-muted-foreground">{t("plan.bestFit")}: {PLANS.find((p) => p.id === fits)?.name}</p>
          </div>
        </CardContent>
        {billing.requested_plan && (
          <CardContent className="pt-0">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/10 p-3 text-sm">
              <span>
                {t("plan.asked")} <b>{PLANS.find((p) => p.id === billing.requested_plan)?.name}</b> · {fmt(billing.requested_at)}. {t("plan.askedHint")}
              </span>
              {isOwner && <Button variant="ghost" size="sm" onClick={cancelRequest}>{t("plan.withdraw")}</Button>}
            </div>
          </CardContent>
        )}
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PLANS.map((plan) => {
          const isCurrent = plan.id === current;
          const isRequested = plan.id === billing.requested_plan;
          return (
            <Card key={plan.id} className={`relative ${isCurrent || isRequested ? "border-primary border-2" : ""}`}>
              {plan.id === fits && !isCurrent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2"><Badge className="bg-primary text-primary-foreground">{t("plan.fits")}</Badge></div>
              )}
              <CardHeader>
                <CardTitle className="text-xl">{plan.name}</CardTitle>
                <CardDescription>{t(plan.desc)}</CardDescription>
                <div className="mt-3">
                  <span className="text-3xl font-bold">{eur(plan.price)}</span>
                  <span className="text-muted-foreground"> / {t("plan.month")}</span>
                </div>
                <p className="text-xs text-muted-foreground">{t("plan.upTo", { n: plan.seats })}</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2">
                  {plan.feats.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm"><Check className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" /><span>{t(f, { n: plan.seats })}</span></li>
                  ))}
                </ul>
                <Button
                  variant={isCurrent || isRequested ? "secondary" : "default"}
                  className="w-full"
                  disabled={!isOwner || isCurrent || isRequested || save.isPending}
                  onClick={() => choose(plan.id)}
                >
                  {isCurrent ? t("plan.current") : isRequested ? t("plan.requested") : t("plan.choose", { name: plan.name })}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {!isOwner && <p className="text-sm text-muted-foreground">{t("plan.ownerOnly")}</p>}
    </div>
  );
}
