import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, Mail, MessageCircle, MessageSquare, Check, X, Settings2, Inbox } from "lucide-react";
import { db } from "@/shared/api/db";
import { currentLocaleTag } from "@/shared/lib/money";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { useToast } from "@/shared/hooks/use-toast";

interface Msg {
  id: number; appointment_id: number; kind: string; scheduled_for: string; status: string;
  sent_at: string | null; sent_via: string | null; subject: string; body: string; client_name: string | null;
  email: string | null; phone: string | null; messenger_app: string | null; messenger_username: string | null; start_at: string | null;
}
type Scope = "due" | "upcoming" | "done";
type Via = "whatsapp" | "sms" | "email" | "other";

const digits = (p: string) => p.replace(/^\+/, "").replace(/^00/, "").replace(/\D/g, "");
const when = (iso: string | null) => iso
  ? new Date(iso).toLocaleString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
  : "—";

/** Messages to clients: send the due ones in one tap, see what is planned and what went out. */
export default function MessagesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [scope, setScope] = useState<Scope>("due");

  const list = useQuery({
    queryKey: ["outbox", scope],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await db.rpc("notification_outbox", { _scope: scope });
      if (error) throw error;
      return (data ?? []) as Msg[];
    },
  });

  const mark = useMutation({
    mutationFn: async ({ id, status, via }: { id: number; status: "sent" | "canceled" | "pending"; via?: Via | null }) => {
      const { error } = await db.from("notifications")
        .update({ status, sent_via: status === "sent" ? via ?? "other" : null, sent_at: status === "sent" ? new Date().toISOString() : null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["outbox"] }),
  });

  const sendVia = (m: Msg, via: Via) => {
    const text = encodeURIComponent(m.body);
    const url = via === "whatsapp" ? `https://wa.me/${digits(m.phone ?? "")}?text=${text}`
      : via === "sms" ? `sms:${(m.phone ?? "").replace(/\s/g, "")}?&body=${text}`
      : via === "email" ? `mailto:${m.email}?subject=${encodeURIComponent(m.subject)}&body=${text}` : null;
    if (url) window.open(url, "_blank", "noopener");
    mark.mutate({ id: m.id, status: "sent", via });
    toast({
      title: t("messages.markedSent", { name: m.client_name ?? "" }),
      action: <Button variant="outline" size="sm" onClick={() => mark.mutate({ id: m.id, status: "pending" })}>{t("messages.undo")}</Button>,
    });
  };

  const rows = list.data ?? [];

  return (
    <div className="space-y-4">
      <div className={embedded ? "flex justify-end" : "flex flex-col sm:flex-row sm:items-center justify-between gap-3"}>
        {!embedded && <div>
          <h1 className="text-xl md:text-3xl font-bold">{t("messages.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("messages.subtitle")}</p>
        </div>}
        <Button variant="outline" size="sm" className="gap-2" asChild>
          <Link to="/settings?section=reminders"><Settings2 className="h-4 w-4" />{t("messages.settings")}</Link>
        </Button>
      </div>

      <Tabs value={scope} onValueChange={(v) => setScope(v as Scope)}>
        <TabsList>
          <TabsTrigger value="due">{t("messages.due")}</TabsTrigger>
          <TabsTrigger value="upcoming">{t("messages.upcoming")}</TabsTrigger>
          <TabsTrigger value="done">{t("messages.done")}</TabsTrigger>
        </TabsList>
      </Tabs>

      {!list.isLoading && rows.length === 0 && (
        <Card className="p-10 text-center text-muted-foreground space-y-2">
          <Inbox className="h-8 w-8 mx-auto opacity-60" />
          <p>{t(`messages.empty.${scope}`)}</p>
        </Card>
      )}

      <div className="space-y-3">
        {rows.map((m) => (
          <Card key={m.id} className="p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{t(`reminders.kind.${m.kind}`)}</Badge>
              <span className="font-medium">{m.client_name ?? "—"}</span>
              <span className="text-sm text-muted-foreground">
                {t("messages.booking")}: {when(m.start_at)}
              </span>
              <span className="ml-auto text-xs text-muted-foreground">
                {scope === "upcoming" ? `${t("messages.goesOut")} ${when(m.scheduled_for)}`
                  : scope === "done" ? (m.status === "sent" ? `${t("messages.sent")} ${when(m.sent_at)}${m.sent_via ? ` · ${m.sent_via}` : ""}` : t("messages.skipped"))
                  : m.status === "failed" ? t("messages.failed") : when(m.scheduled_for)}
              </span>
            </div>
            <p className="text-sm whitespace-pre-wrap rounded-lg bg-muted/40 p-3">{m.body}</p>
            {scope === "due" && (
              <div className="flex flex-wrap gap-2">
                {m.phone && <Button size="sm" className="gap-1.5" onClick={() => sendVia(m, "whatsapp")}><MessageCircle className="h-4 w-4" />WhatsApp</Button>}
                {m.phone && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => sendVia(m, "sms")}><MessageSquare className="h-4 w-4" />SMS</Button>}
                {m.email && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => sendVia(m, "email")}><Mail className="h-4 w-4" />Email</Button>}
                <Button size="sm" variant="ghost" className="gap-1.5"
                  onClick={() => { navigator.clipboard.writeText(m.body); toast({ title: t("messages.copied") }); }}>
                  <Copy className="h-4 w-4" />{t("messages.copy")}
                </Button>
                <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => mark.mutate({ id: m.id, status: "sent", via: "other" })}>
                  <Check className="h-4 w-4" />{t("messages.markSent")}
                </Button>
                <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground" onClick={() => mark.mutate({ id: m.id, status: "canceled" })}>
                  <X className="h-4 w-4" />{t("messages.skip")}
                </Button>
                {!m.phone && !m.email && <span className="text-xs text-muted-foreground self-center">{t("messages.noContact")}</span>}
              </div>
            )}
            {scope === "upcoming" && (
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground" onClick={() => mark.mutate({ id: m.id, status: "canceled" })}>
                  <X className="h-4 w-4" />{t("messages.dontSend")}
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
