import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle, Send, Phone, Mail, MessageSquare, Search, Car, CalendarClock, Inbox } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { useMembership } from "@/shared/api/organization";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Badge } from "@/shared/ui/badge";
import { cn } from "@/shared/lib/utils";

interface Client {
  id: number; name: string; phone: string | null; email: string | null;
  messenger_app: string | null; messenger_username: string | null;
  vehicles: { brand: string; model: string; license_plate: string | null }[];
  appointments: { start_time: string | null; service_type: string | null; status: string | null }[];
}

const digits = (p: string | null) => (p ?? "").replace(/[^\d]/g, "");
const fmtWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * Write to a client in one tap on the channel they use: WhatsApp, Telegram, SMS, email or a call.
 * Ready-made texts fill in the client's name, car and booking; the message opens in that app, ready to send.
 */
export default function ChatsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: me } = useMembership();
  const studio = me?.org.name ?? "our studio";
  const [q, setQ] = useState("");
  const [selId, setSelId] = useState<number | null>(null);
  const [text, setText] = useState("");

  const list = useQuery({
    queryKey: ["contact-clients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clients")
        .select("id, name, phone, email, messenger_app, messenger_username, vehicles(brand, model, license_plate), appointments(start_time, service_type, status)")
        .order("name");
      if (error) throw error;
      return (data ?? []) as unknown as Client[];
    },
  });

  const clients = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list.data ?? []).filter((c) => !s || [c.name, c.phone, c.email, ...c.vehicles.map((v) => `${v.brand} ${v.model} ${v.license_plate}`)].join(" ").toLowerCase().includes(s));
  }, [list.data, q]);
  const sel = clients.find((c) => c.id === selId) ?? (list.data ?? []).find((c) => c.id === selId) ?? null;

  const now = Date.now();
  const next = sel?.appointments.filter((a) => a.start_time && new Date(a.start_time).getTime() > now && a.status !== "canceled")
    .sort((a, b) => a.start_time!.localeCompare(b.start_time!))[0];
  const car = sel?.vehicles[0] ? `${sel.vehicles[0].brand} ${sel.vehicles[0].model}` : "your car";
  const first = sel?.name.split(" ")[0] ?? "";

  const templates = sel ? [
    { label: "Car is ready", text: `Hi ${first}, your ${car} is ready for pick-up at ${studio}. See you soon!` },
    next?.start_time
      ? { label: "Booking reminder", text: `Hi ${first}, a reminder of your ${next.service_type ?? "booking"} at ${studio} on ${fmtWhen(next.start_time)}. Reply here if you need to move it.` }
      : { label: "Time for a visit", text: `Hi ${first}, it's been a while since we saw your ${car}. Shall we book a wash or a check-up at ${studio}?` },
    { label: "Thank you", text: `Thank you for visiting ${studio}, ${first}! If you liked the result, a short review would mean a lot to us.` },
  ] : [];

  const pick = (c: Client) => { setSelId(c.id); setText(""); };
  const enc = encodeURIComponent(text);
  const tgUser = sel?.messenger_app?.toLowerCase() === "telegram" ? (sel.messenger_username ?? "").replace(/^@/, "") : "";
  const channels = sel ? [
    { id: "wa", label: "WhatsApp", icon: MessageCircle, href: digits(sel.phone) ? `https://wa.me/${digits(sel.phone)}${text ? `?text=${enc}` : ""}` : null, main: sel.messenger_app?.toLowerCase() === "whatsapp" },
    { id: "tg", label: "Telegram", icon: Send, href: tgUser ? `https://t.me/${tgUser}` : digits(sel.phone) ? `https://t.me/+${digits(sel.phone)}` : null, main: !!tgUser },
    { id: "sms", label: "SMS", icon: MessageSquare, href: digits(sel.phone) ? `sms:+${digits(sel.phone)}${text ? `?&body=${enc}` : ""}` : null },
    { id: "mail", label: "Email", icon: Mail, href: sel.email ? `mailto:${sel.email}?subject=${encodeURIComponent(studio)}&body=${enc}` : null },
    { id: "call", label: "Call", icon: Phone, href: digits(sel.phone) ? `tel:+${digits(sel.phone)}` : null },
  ] : [];

  return (
    <div className="container mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t("nav.chats")}</h1>
        <p className="text-muted-foreground">Write to any client on the app they use. Pick a ready text or type your own.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Card className={cn("overflow-hidden", sel && "hidden lg:block")}>
          <div className="p-3 border-b">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or car" className="pl-9" />
            </div>
          </div>
          <div className="max-h-[65vh] overflow-y-auto divide-y">
            {list.isLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
            {!list.isLoading && clients.length === 0 && <p className="p-4 text-sm text-muted-foreground">No clients found.</p>}
            {clients.map((c) => (
              <button key={c.id} type="button" onClick={() => pick(c)}
                className={cn("w-full text-left px-4 py-3 hover:bg-muted/50 flex items-center gap-3", c.id === selId && "bg-accent/10")}>
                <span className="h-9 w-9 shrink-0 rounded-full bg-accent/15 text-accent-foreground grid place-items-center text-sm font-semibold">
                  {c.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium truncate">{c.name}</span>
                  <span className="block text-xs text-muted-foreground truncate">
                    {c.vehicles[0] ? `${c.vehicles[0].brand} ${c.vehicles[0].model}` : c.phone ?? c.email ?? "No contact yet"}
                  </span>
                </span>
                {c.messenger_app && <Badge variant="outline" className="text-[10px]">{c.messenger_app}</Badge>}
              </button>
            ))}
          </div>
        </Card>

        {sel ? (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Button variant="ghost" size="sm" className="lg:hidden -ml-3 mb-1" onClick={() => setSelId(null)}>← All clients</Button>
                  <CardTitle>{sel.name}</CardTitle>
                  <CardDescription>{[sel.phone, sel.email].filter(Boolean).join(" · ") || "No phone or email saved"}</CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={() => navigate(`/clients?open=${sel.id}`)}>Open client card</Button>
              </div>
              <div className="flex flex-wrap gap-2 pt-2 text-xs">
                {sel.vehicles.map((v, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1"><Car className="h-3 w-3" />{v.brand} {v.model}{v.license_plate ? ` · ${v.license_plate}` : ""}</span>
                ))}
                {next?.start_time && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1"><CalendarClock className="h-3 w-3" />Next: {next.service_type ?? "booking"}, {fmtWhen(next.start_time)}</span>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <p className="text-sm font-medium">Ready texts</p>
                <div className="flex flex-wrap gap-2">
                  {templates.map((tp) => (
                    <Button key={tp.label} variant={text === tp.text ? "default" : "outline"} size="sm" onClick={() => setText(tp.text)}>{tp.label}</Button>
                  ))}
                </div>
                <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message to ${first}…`} />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">Send with</p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {channels.map((ch) => {
                    const Icon = ch.icon;
                    return ch.href ? (
                      <Button key={ch.id} variant={ch.main ? "default" : "outline"} className="gap-2" asChild>
                        <a href={ch.href} target={ch.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer"><Icon className="h-4 w-4" />{ch.label}</a>
                      </Button>
                    ) : (
                      <Button key={ch.id} variant="outline" className="gap-2" disabled title="No contact saved for this"><Icon className="h-4 w-4" />{ch.label}</Button>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">The message opens in that app with the text filled in. Telegram and calls don't carry the text: copy it first if you need it.</p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="hidden lg:flex items-center justify-center min-h-[300px]">
            <div className="text-center text-muted-foreground p-8">
              <Inbox className="h-10 w-10 mx-auto mb-3 opacity-50" />
              <p className="font-medium text-foreground">Pick a client</p>
              <p className="text-sm">Their phone, messenger and next booking show here.</p>
              <Button variant="link" className="mt-2" onClick={() => navigate("/settings?section=integrations")}>Want a shared WhatsApp inbox? Ask for it in Integrations</Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
