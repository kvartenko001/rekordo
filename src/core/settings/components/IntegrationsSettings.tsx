import { useNavigate } from "react-router-dom";
import {
  CalendarCheck, QrCode, Bell, MapPinned, CalendarDays, MessageCircle, Send, Instagram, CreditCard, Mail, Wallet, Check,
} from "lucide-react";
import { useMembership } from "@/shared/api/organization";
import { useOrgSection, useSaveOrgSection } from "@/shared/api/orgSettings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { useToast } from "@/shared/hooks/use-toast";

type Item = {
  id: string; name: string; desc: string; icon: React.ElementType;
  live?: { label: string; to?: string; href?: string };
};

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Built into Rekordo",
    items: [
      { id: "booking", name: "Online booking", desc: "Your own booking link and QR. Requests land in the calendar.", icon: CalendarCheck, live: { label: "Set up", to: "/settings?section=booking" } },
      { id: "reminders", name: "Client reminders", desc: "Confirmation and reminder emails before each visit.", icon: Bell, live: { label: "Set up", to: "/settings?section=reminders" } },
      { id: "kiosk", name: "QR shift kiosk", desc: "A tablet or laptop in the studio shows the code staff scan to start a shift.", icon: QrCode, live: { label: "Open kiosk", to: "/kiosk" } },
      { id: "map", name: "Rekordo Map", desc: "Car owners find your studio on the map and book a free time.", icon: MapPinned, live: { label: "Open map", href: "https://kvartenko001.github.io/rekordo/map/" } },
    ],
  },
  {
    title: "Coming next",
    items: [
      { id: "google-calendar", name: "Google and Apple Calendar", desc: "See studio bookings in your phone's calendar.", icon: CalendarDays },
      { id: "whatsapp", name: "WhatsApp Business", desc: "Send confirmations and reminders on WhatsApp.", icon: MessageCircle },
      { id: "telegram", name: "Telegram bot", desc: "Reminders and booking requests in Telegram.", icon: Send },
      { id: "instagram", name: "Instagram booking button", desc: "A Book button on your Instagram profile.", icon: Instagram },
      { id: "stripe", name: "Card payments (Stripe)", desc: "Take deposits and payments online at booking.", icon: CreditCard },
      { id: "email-domain", name: "Emails from your domain", desc: "Reminders sent from you@yourstudio.com.", icon: Mail },
      { id: "wallet", name: "Apple and Google Wallet", desc: "Loyalty cards and gift certificates in the client's wallet.", icon: Wallet },
    ],
  },
];

/**
 * What Rekordo connects to. Built-in tools open their screen; the planned ones can be requested,
 * and the requests tell us which studio wants what first.
 */
export default function IntegrationsSettings() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data: me } = useMembership();
  const isOwner = me?.role === "owner";
  const { data: req } = useOrgSection<Record<string, string>>("integration_requests", {});
  const save = useSaveOrgSection();

  const toggle = (it: Item) => {
    const on = !!req[it.id];
    save.mutate({ key: "integration_requests", value: { [it.id]: on ? undefined : new Date().toISOString() } }, {
      onSuccess: () => toast({ title: on ? "Request withdrawn" : `${it.name} requested`, description: on ? undefined : "We'll let you know as soon as it's ready for your studio." }),
      onError: (e) => toast({ title: "Couldn't save", description: (e as Error).message, variant: "destructive" }),
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Integrations</CardTitle>
        <CardDescription>Tools Rekordo works with. Ask for the ones you need and we build those first.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        {GROUPS.map((g) => (
          <section key={g.title} className="space-y-3">
            <h4 className="text-sm font-semibold text-muted-foreground">{g.title}</h4>
            <div className="grid-cols-1 grid gap-3 md:grid-cols-2">
              {g.items.map((it) => {
                const Icon = it.icon;
                const asked = !!req[it.id];
                return (
                  <div key={it.id} className="flex gap-3 rounded-xl border p-4">
                    <div className="h-10 w-10 shrink-0 rounded-lg bg-primary/10 text-primary grid place-items-center"><Icon className="h-5 w-5" /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{it.name}</p>
                        {it.live ? <Badge variant="outline" className="bg-emerald-500/15 text-emerald-600">Live</Badge>
                          : asked ? <Badge variant="outline" className="bg-primary/15 text-primary">Requested</Badge>
                          : <Badge variant="outline">Planned</Badge>}
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">{it.desc}</p>
                      <div className="mt-3">
                        {it.live ? (
                          it.live.href
                            ? <Button size="sm" variant="outline" asChild><a href={it.live.href} target="_blank" rel="noopener noreferrer">{it.live.label}</a></Button>
                            : <Button size="sm" variant="outline" onClick={() => navigate(it.live!.to!)}>{it.live.label}</Button>
                        ) : (
                          <Button size="sm" variant={asked ? "secondary" : "default"} disabled={!isOwner || save.isPending} onClick={() => toggle(it)} className="gap-2">
                            {asked && <Check className="h-4 w-4" />}{asked ? "Requested · withdraw" : "I want this"}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        {!isOwner && <p className="text-sm text-muted-foreground">Only the studio owner can request integrations.</p>}
      </CardContent>
    </Card>
  );
}
