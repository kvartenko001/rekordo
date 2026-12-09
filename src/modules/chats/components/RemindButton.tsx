import { useState } from "react";
import i18n from "i18next";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { Button } from "@/shared/ui/button";
import { db } from "@/shared/api/db";
import { useMembership } from "@/shared/api/organization";
import { currentLocaleTag } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { clientLang } from "@/modules/appointments/lib/requests";
import { ChannelIcon } from "./ChannelIcon";
import { CHANNELS, CH_META, appendMessages, channelLink, channelTakesText, channelsOf, newMsgId, type Channel, type ChatMsg } from "../lib/chat";

interface Info {
  id: number; start_time: string; service_type: string | null; client_id: number;
  clients: { id: number; name: string; phone: string | null; email: string | null; messenger_app: string | null; messenger_username: string | null; communication_language: string | null; custom_fields: { chat?: ChatMsg[] } | null } | null;
  vehicles: { brand: string; model: string; license_plate: string | null } | null;
  services: { name: string } | null;
}
const tagOf = (lang: string) => ({ ru: "ru-RU", de: "de-AT", en: "en-GB", uk: "uk-UA" } as Record<string, string>)[lang] ?? "en-GB";

/**
 * "Remind" for an upcoming booking: pick the channel (the ones the client has are bright), the reminder opens there
 * with the text ready in the client's language, goes into the client's chat and replaces the automatic day-before reminder.
 */
export function RemindButton({ apptId, size = "sm", className }: { apptId: number; size?: "sm" | "xs"; className?: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const [open, setOpen] = useState(false);

  const { data: a, isLoading } = useQuery({
    queryKey: ["remind", apptId], enabled: open, staleTime: 30_000,
    queryFn: async () => {
      const [ap, nt] = await Promise.all([
        db.from("appointments").select("id, start_time, service_type, client_id, clients(id, name, phone, email, messenger_app, messenger_username, communication_language, custom_fields), vehicles(brand, model, license_plate), services(name)").eq("id", apptId).single(),
        db.from("notifications").select("status, sent_at, sent_via, kind").eq("appointment_id", apptId).eq("kind", "day_before"),
      ]);
      return { info: ap.data as unknown as Info | null, auto: ((nt.data ?? []) as { status: string; sent_at: string | null }[])[0] ?? null };
    },
  });

  const info = a?.info;
  const c = info?.clients;
  const reach = c ? channelsOf(c) : [];
  const last = c?.custom_fields?.chat?.filter((m) => m.kind === "reminder" && m.appt === apptId).pop();
  const sentAt = last?.at ?? (a?.auto?.status === "sent" ? a.auto.sent_at : null);
  const lang = c ? clientLang(c) : i18n.language;

  const textFor = () => {
    if (!info || !c) return "";
    const T = i18n.getFixedT(lang);
    const when = new Date(info.start_time).toLocaleString(tagOf(lang), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    return T("chat.tpl.remindCar", { name: c.name.split(" ")[0], service: info.services?.name ?? info.service_type ?? "", when, car: info.vehicles ? `${info.vehicles.brand} ${info.vehicles.model}` : T("req.tpl.yourCar"), studio: me?.org.name ?? "" });
  };

  const send = async (ch: Channel) => {
    if (!info || !c) return;
    const text = textFor();
    const link = channelLink(ch, c, text, me?.org.name ?? "");
    if (link) {
      if (!channelTakesText(ch)) navigator.clipboard?.writeText(text).catch(() => undefined);
      if (link.startsWith("http")) window.open(link, "_blank", "noopener"); else window.location.href = link;
    }
    try {
      const now = new Date().toISOString();
      await appendMessages(c.id, [
        { id: newMsgId(), at: now, dir: "event", ch, kind: "reminder", appt: apptId, text: info.services?.name ?? info.service_type ?? "" },
        { id: newMsgId(), at: new Date(Date.now() + 1000).toISOString(), dir: "out", ch, text, appt: apptId },
      ]);
      // the automatic day-before reminder is not needed any more
      await db.from("notifications").update({ status: "sent", sent_at: now, sent_via: ch === "whatsapp" || ch === "sms" || ch === "email" || ch === "telegram" ? ch : "other" })
        .eq("appointment_id", apptId).eq("kind", "day_before").eq("status", "pending");
      toast.success(t("remind.done", { name: c.name }), { description: ch === "app" ? t("req.viaApp") : !channelTakesText(ch) ? t("req.copied") : undefined });
      qc.invalidateQueries({ queryKey: ["remind", apptId] }); qc.invalidateQueries({ queryKey: ["chat-clients"] }); qc.invalidateQueries({ queryKey: ["outbox"] });
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    // sits inside clickable strips: keep its clicks from opening the strip
    <span className="inline-flex" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" onClick={(e) => e.stopPropagation()}
          className={cn("gap-1.5 rounded-full", size === "xs" ? "h-7 px-2.5 text-xs" : "h-8", className)}>
          <Bell className="h-3.5 w-3.5" />{t("remind.btn")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuLabel className="space-y-1">
          <span className="block">{t("remind.title")}</span>
          {sentAt && <span className="flex items-center gap-1 text-xs font-normal text-emerald-600 dark:text-emerald-400"><Check className="h-3.5 w-3.5" />{t("remind.already", { when: new Date(sentAt).toLocaleString(currentLocaleTag(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}</span>}
        </DropdownMenuLabel>
        {isLoading || !info ? <div className="grid place-items-center py-4"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div> : (
          <>
            <p className="mx-2 mb-2 line-clamp-4 rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-muted-foreground">{textFor()}</p>
            <DropdownMenuSeparator />
            {CHANNELS.map((ch) => {
              const ok = reach.includes(ch);
              return (
                <DropdownMenuItem key={ch} disabled={!ok} onSelect={() => send(ch)} className={cn("gap-2", !ok && "opacity-40 grayscale")}>
                  <ChannelIcon ch={ch} size={20} />
                  <span className="flex-1">{CH_META[ch].label}</span>
                  {!ok && <span className="text-[10px] text-muted-foreground">{t(`chat.missing.${ch}`)}</span>}
                  {ok && ch === reach[0] && <BellRing className="h-3.5 w-3.5 text-accent" />}
                </DropdownMenuItem>
              );
            })}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
    </span>
  );
}
