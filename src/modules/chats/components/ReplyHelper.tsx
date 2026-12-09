import { useMemo, useState } from "react";
import i18n from "i18next";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { History, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { db as supabase } from "@/shared/api/db";
import { cn } from "@/shared/lib/utils";
import { clientLang, freeStarts } from "@/modules/appointments/lib/requests";
import type { ChatClient } from "../lib/chat";
import { WASH_SERVICE, aiContext, contextOf, intentOf } from "../lib/replies";

interface Draft { label: string; text: string; ai?: boolean }
const tagOf = (lang: string) => ({ ru: "ru-RU", de: "de-AT", en: "en-GB", uk: "uk-UA" } as Record<string, string>)[lang] ?? "en-GB";

/**
 * Ready replies above the message box: reads the last client message together with their visits
 * (e.g. "can I wash it?" 9 days after ceramic → yes, and offer the free first wash with free times from the calendar).
 */
export function ReplyHelper({ c, studio, onPick }: { c: ChatClient; studio: string; onPick: (text: string) => void }) {
  const { t } = useTranslation();
  const lang = clientLang({ name: c.name, phone: c.phone, email: c.email, communication_language: c.communication_language ?? null });
  const T = i18n.getFixedT(lang);
  const ctx = useMemo(() => contextOf(c), [c]);
  const intent = useMemo(() => intentOf(c, ctx), [c, ctx]);
  const [aiDrafts, setAiDrafts] = useState<Draft[]>([]);
  const [asking, setAsking] = useState(false);

  const needSlots = intent?.kind === "wantsBooking" || (intent?.kind === "aftercare");
  const { data: washMinutes = 90 } = useQuery({
    queryKey: ["svc-wash-min"], staleTime: 300_000,
    queryFn: async () => {
      const { data } = await supabase.from("services").select("name, duration_minutes").eq("is_active", true);
      return ((data ?? []) as { name: string; duration_minutes: number | null }[]).find((s) => WASH_SERVICE.test(s.name))?.duration_minutes ?? 90;
    },
  });
  const { data: free = [] } = useQuery({
    queryKey: ["chat-free", c.id, washMinutes], enabled: needSlots || asking, staleTime: 60_000,
    queryFn: async () => {
      const d0 = new Date(); d0.setHours(0, 0, 0, 0);
      const days = await freeStarts(Array.from({ length: 5 }, (_, i) => new Date(d0.getTime() + (i + 1) * 864e5)), washMinutes);
      // one or two good times per day: the first free morning time and the first after lunch
      return days.flatMap((d) => {
        const m = d.starts.find((s) => new Date(s).getHours() < 12), a = d.starts.find((s) => new Date(s).getHours() >= 13);
        return [m, a].filter(Boolean) as string[];
      });
    },
  });

  const first = c.name.split(" ")[0];
  const car = c.vehicles[0] ? `${c.vehicles[0].brand} ${c.vehicles[0].model}` : T("req.tpl.yourCar");
  const fmt = (iso: string) => new Date(iso).toLocaleString(tagOf(lang), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const list = free.slice(0, 4).map(fmt).join(", ");

  const drafts: Draft[] = [];
  if (intent?.kind === "aftercare") {
    const what = T(`chat.kind.${intent.prot}`);
    if (intent.days >= intent.wait) {
      drafts.push({ label: t("chat.dl.yes"), text: T("chat.dr.washYes", { name: first, what, days: intent.days, studio }) });
      if (list) drafts.push({ label: t("chat.dl.yesSlots"), text: T("chat.dr.washYesSlots", { name: first, what, days: intent.days, list }) });
    } else {
      const ok = new Date(Date.now() + (intent.wait - intent.days) * 864e5);
      drafts.push({ label: t("chat.dl.wait"), text: T("chat.dr.washWait", { name: first, what, days: intent.days, left: intent.wait - intent.days, date: ok.toLocaleDateString(tagOf(lang), { day: "numeric", month: "long" }) }) });
    }
  } else if (intent?.kind === "wantsBooking") {
    if (list) drafts.push({ label: t("chat.dl.slots"), text: T("chat.dr.slots", { name: first, list }) });
    drafts.push({ label: t("chat.dl.askWhen"), text: T("chat.dr.askWhen", { name: first }) });
  } else if (intent?.kind === "status") {
    const a = intent.appt;
    const end = a.end_time ? new Date(a.end_time).toLocaleTimeString(tagOf(lang), { hour: "2-digit", minute: "2-digit" }) : "";
    const key = a.status === "in_progress" ? "chat.dr.inWork" : a.status === "completed" ? "chat.dr.ready" : "chat.dr.planned";
    drafts.push({ label: t("chat.dl.status"), text: T(key, { name: first, car, service: a.service_type ?? "", time: end, when: a.start_time ? fmt(a.start_time) : "" }) });
  } else if (intent?.kind === "thanks") {
    drafts.push({ label: t("chat.dl.thanks"), text: T("chat.dr.thanks", { name: first }) });
  }

  const askAI = async () => {
    setAsking(true);
    try {
      const { data, error } = await supabase.functions.invoke("ai-agent", { body: { task: "chat_reply", lang, studio, context: aiContext(c, ctx, free, lang) } });
      const ds = (data?.drafts ?? []) as Draft[];
      if (error || !ds.length) { toast.message(t("chat.ai.off")); return; }
      setAiDrafts(ds.slice(0, 3).map((d) => ({ ...d, ai: true })));
    } catch { toast.message(t("chat.ai.off")); }
    finally { setAsking(false); }
  };

  const all = [...aiDrafts, ...drafts];
  const visit = ctx.prot ? `${t(`chat.kindN.${ctx.prot.prot}`)} · ${t("chat.ai.daysAgo", { count: Math.max(0, Math.floor((Date.now() - new Date(ctx.prot.at).getTime()) / 864e5)) })}`
    : ctx.lastDone ? `${ctx.lastDone.appt.service_type ?? ""} · ${t("chat.ai.daysAgo", { count: ctx.lastDone.days })}` : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        {visit && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5"><History className="h-3 w-3" />{t("chat.ai.lastVisit")}: {visit}</span>}
        <button type="button" onClick={askAI} disabled={asking} className="ml-auto inline-flex items-center gap-1 rounded-full border border-accent/60 px-2.5 py-0.5 font-medium text-accent hover:bg-accent/10 disabled:opacity-50">
          {asking ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}{t("chat.ai.btn")}
        </button>
      </div>
      {all.length > 0 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5">
          {all.map((d, i) => (
            <button key={i} type="button" onClick={() => onPick(d.text)}
              className={cn("w-64 shrink-0 rounded-xl border p-2.5 text-left transition-colors hover:border-accent/70 sm:w-72", d.ai ? "border-accent/50 bg-accent/[.07]" : "bg-background")}>
              <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-accent"><Sparkles className="h-3 w-3" />{d.label}</span>
              <span className="line-clamp-3 text-xs text-foreground/90">{d.text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
