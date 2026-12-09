import { useEffect, useState } from "react";
import { CreditCard, FileText, Mail, Building2 } from "lucide-react";
import { useMembership } from "@/shared/api/organization";
import { useOrg, useOrgSection, useSaveOrgSection } from "@/shared/api/orgSettings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/hooks/use-toast";

const BILLING_EMAIL = "rekordo.detail@gmail.com";

interface BillingDetails { company: string; vat: string; email: string; address: string }
const EMPTY: BillingDetails = { company: "", vat: "", email: "", address: "" };

/**
 * Billing: who the invoices are made out to, and what has been charged.
 * Card payments are not connected yet, so there is no stored card and no invoice until the first one is issued.
 */
export default function BillingPaymentSettings() {
  const { toast } = useToast();
  const { data: me } = useMembership();
  const isOwner = me?.role === "owner";
  const org = useOrg();
  const { data: saved, loading } = useOrgSection<BillingDetails>("billing_details", EMPTY);
  const { data: invoices } = useOrgSection<{ items: { id: string; period: string; amount: number; status: string; url?: string }[] }>("invoices", { items: [] });
  const save = useSaveOrgSection();
  const [form, setForm] = useState<BillingDetails>(EMPTY);

  useEffect(() => {
    if (!loading) setForm({ ...EMPTY, company: saved.company || me?.org.name || "", vat: saved.vat, email: saved.email, address: saved.address });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, me?.org.name, JSON.stringify(saved)]);

  const set = (k: keyof BillingDetails) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const valid = !form.email || /^\S+@\S+\.\S+$/.test(form.email);
  const submit = () =>
    save.mutate({ key: "billing_details", value: form }, {
      onSuccess: () => toast({ title: "Billing details saved" }),
      onError: (e) => toast({ title: "Couldn't save", description: (e as Error).message, variant: "destructive" }),
    });

  const mail = (subject: string) =>
    `mailto:${BILLING_EMAIL}?subject=${encodeURIComponent(`${subject} · ${me?.org.name ?? ""}`)}&body=${encodeURIComponent(`Studio: ${me?.org.name ?? ""}\nStudio ID: ${me?.orgId ?? ""}\n\n`)}`;
  const hasCard = !!org.data?.stripe_customer_id;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5" />Payment method</CardTitle>
          <CardDescription>How the subscription is paid.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-dashed p-5">
            {hasCard ? (
              <p className="text-sm">A card is on file with our payment provider. To change it, write to us and we'll send a secure link.</p>
            ) : (
              <>
                <p className="font-medium">No card on file</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {org.data?.subscription_status === "trialing"
                    ? "You're on the free trial, so nothing is charged. When you pick a plan we send a secure payment link to your email."
                    : "We send a secure payment link to your billing email for each period."}
                </p>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-2" asChild>
              <a href={mail(hasCard ? "Change payment method" : "Payment link")}><Mail className="h-4 w-4" />{hasCard ? "Change card" : "Ask for a payment link"}</a>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Billing questions: {BILLING_EMAIL}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" />Billing details</CardTitle>
          <CardDescription>Printed on every invoice.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="b-company">Company name</Label><Input id="b-company" value={form.company} onChange={set("company")} disabled={!isOwner} /></div>
            <div className="space-y-1"><Label htmlFor="b-vat">VAT / UID number</Label><Input id="b-vat" value={form.vat} onChange={set("vat")} placeholder="ATU12345678" disabled={!isOwner} /></div>
            <div className="space-y-1 sm:col-span-2"><Label htmlFor="b-email">Invoice email</Label><Input id="b-email" type="email" value={form.email} onChange={set("email")} placeholder="office@studio.com" disabled={!isOwner} /></div>
            <div className="space-y-1 sm:col-span-2"><Label htmlFor="b-addr">Billing address</Label><Textarea id="b-addr" rows={3} value={form.address} onChange={set("address")} disabled={!isOwner} /></div>
          </div>
          {isOwner
            ? <Button onClick={submit} disabled={!valid || save.isPending}>{save.isPending ? "Saving…" : "Save billing details"}</Button>
            : <p className="text-sm text-muted-foreground">Only the studio owner can change billing details.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" />Invoices</CardTitle>
          <CardDescription>Every invoice for {me?.org.name ?? "your studio"}.</CardDescription>
        </CardHeader>
        <CardContent>
          {invoices.items.length === 0 ? (
            <div className="text-sm text-muted-foreground space-y-3">
              <p>No invoices yet. The first one appears here after your trial, when you pick a plan.</p>
              <Button variant="outline" size="sm" className="gap-2" asChild><a href={mail("Invoice question")}><Mail className="h-4 w-4" />Ask about an invoice</a></Button>
            </div>
          ) : (
            <div className="space-y-2">
              {invoices.items.map((inv) => (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                  <span className="font-medium">{inv.period}</span>
                  <span>€{inv.amount.toFixed(2)}</span>
                  <span className="text-muted-foreground">{inv.status}</span>
                  {inv.url
                    ? <Button variant="outline" size="sm" asChild><a href={inv.url} target="_blank" rel="noopener noreferrer">Open PDF</a></Button>
                    : <Button variant="outline" size="sm" asChild><a href={mail(`Invoice ${inv.period}`)}>Request PDF</a></Button>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
