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
  { id: "start", name: "Start", desc: "For a small studio", price: 19.99, seats: 3, feats: ["Every feature", "3 team logins", "Calendar, clients and cars", "QR check-in and shifts"] },
  { id: "studio", name: "Studio", desc: "For a busy studio", price: 29.99, seats: 10, hot: true, feats: ["Every feature", "10 team logins", "Calendar, clients and cars", "QR check-in and shifts"] },
  { id: "pro", name: "Pro", desc: "For large and multi-bay studios", price: 49.99, seats: 25, feats: ["Every feature", "25 team logins", "QR check-in and shifts", "Personal help moving your data"] },
] as const;

const STATUS: Record<string, { label: string; tone: string }> = {
  trialing: { label: "Free trial", tone: "bg-primary/15 text-primary" },
  active: { label: "Active", tone: "bg-emerald-500/15 text-emerald-600" },
  past_due: { label: "Payment overdue", tone: "bg-amber-500/15 text-amber-600" },
  canceled: { label: "Cancelled", tone: "bg-destructive/15 text-destructive" },
  expired: { label: "Trial ended", tone: "bg-destructive/15 text-destructive" },
};
const fmt = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "";
const eur = (n: number) => `€${n.toFixed(2)}`;

interface Billing { plan?: string; requested_plan?: string; requested_at?: string }

export default function SubscriptionPlanSettings() {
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
      onSuccess: () => toast({ title: "Plan request sent", description: "We'll switch your studio and email the payment link to the owner." }),
      onError: (e) => toast({ title: "Couldn't save", description: (e as Error).message, variant: "destructive" }),
    });
  const cancelRequest = () =>
    save.mutate({ key: "billing", value: { requested_plan: undefined, requested_at: undefined } }, {
      onSuccess: () => toast({ title: "Request withdrawn" }),
    });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><TrendingUp className="h-5 w-5" />Your subscription</CardTitle>
          <CardDescription>What {me?.org.name ?? "your studio"} is on right now.</CardDescription>
        </CardHeader>
        <CardContent className="grid-cols-1 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground">Status</p>
            <Badge variant="outline" className={`mt-2 ${s.tone}`}>{s.label}</Badge>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" />{status === "trialing" ? "Trial ends" : "Renews"}</p>
            <p className="mt-1 font-semibold">{status === "trialing" ? fmt(org.data?.trial_ends_at) : fmt(org.data?.current_period_end) || "—"}</p>
            {status === "trialing" && daysLeft > 0 && <p className="text-xs text-muted-foreground">{daysLeft} {daysLeft === 1 ? "day" : "days"} left</p>}
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground flex items-center gap-1"><Users className="h-3 w-3" />Team logins</p>
            <p className="mt-1 font-semibold">{people.data ?? "…"}</p>
            <p className="text-xs text-muted-foreground">Best fit: {PLANS.find((p) => p.id === fits)?.name}</p>
          </div>
        </CardContent>
        {billing.requested_plan && (
          <CardContent className="pt-0">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/10 p-3 text-sm">
              <span>
                You asked for <b>{PLANS.find((p) => p.id === billing.requested_plan)?.name}</b> on {fmt(billing.requested_at)}. We'll email the payment link.
              </span>
              {isOwner && <Button variant="ghost" size="sm" onClick={cancelRequest}>Withdraw</Button>}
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
                <div className="absolute -top-3 left-1/2 -translate-x-1/2"><Badge className="bg-primary text-primary-foreground">Fits your team</Badge></div>
              )}
              <CardHeader>
                <CardTitle className="text-xl">{plan.name}</CardTitle>
                <CardDescription>{plan.desc}</CardDescription>
                <div className="mt-3">
                  <span className="text-3xl font-bold">{eur(plan.price)}</span>
                  <span className="text-muted-foreground"> / month</span>
                </div>
                <p className="text-xs text-muted-foreground">up to {plan.seats} people</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2">
                  {plan.feats.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm"><Check className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" /><span>{f}</span></li>
                  ))}
                </ul>
                <Button
                  variant={isCurrent || isRequested ? "secondary" : "default"}
                  className="w-full"
                  disabled={!isOwner || isCurrent || isRequested || save.isPending}
                  onClick={() => choose(plan.id)}
                >
                  {isCurrent ? "Current plan" : isRequested ? "Requested" : `Choose ${plan.name}`}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {!isOwner && <p className="text-sm text-muted-foreground">Only the studio owner can change the plan.</p>}
    </div>
  );
}
