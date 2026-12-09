import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, Globe, HelpCircle, Inbox, MessageSquareText, Phone, Sparkles, X } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { db as supabase } from "@/shared/api/db";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Plate } from "../components/BookingCard";
import { BookingSheet } from "../components/BookingSheet";
import { RequestReplyDialog } from "../components/RequestReplyDialog";
import { ChannelIcon } from "@/modules/chats/components/ChannelIcon";
import { serviceMismatch, type RequestRow, type Svc } from "../lib/requests";
import MessagesPage from "./MessagesPage";

type Tab = "new" | "done" | "auto";
const SELECT = "id, start_time, end_time, status, source, booking_ref, service_type, service_id, price, special_instructions, created_at, custom_fields, client_id, vehicle_id, clients(id, name, phone, email, messenger_app, messenger_username, communication_language), vehicles(brand, model, license_plate), services(name, duration_minutes)";
const when = (iso: string) => new Date(iso).toLocaleString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const ago = (iso: string, t: (k: string, o?: Record<string, unknown>) => string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? t("req.agoMin", { n: m }) : m < 60 * 24 ? t("req.agoH", { n: Math.round(m / 60) }) : t("req.agoD", { n: Math.round(m / 1440) });
};

/** Online requests: answer new ones (accept, move or decline with a reason), see what was answered and the automatic messages. */
export default function RequestsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "new";
  const [reply, setReply] = useState<{ r: RequestRow; mode: "accept" | "decline" } | null>(null);
  const [sheet, setSheet] = useState<number | null>(null);

  const fresh = useQuery({
    queryKey: ["requests", "new"], refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("appointments").select(SELECT).eq("status", "requested").order("start_time");
      if (error) throw error;
      return (data ?? []) as unknown as RequestRow[];
    },
  });
  const done = useQuery({
    queryKey: ["requests", "done"], enabled: tab === "done",
    queryFn: async () => {
      const { data } = await supabase.from("appointments").select(SELECT).eq("source", "online").neq("status", "requested").order("created_at", { ascending: false }).limit(60);
      return (data ?? []) as unknown as RequestRow[];
    },
  });
  const { data: services = [] } = useQuery({
    queryKey: ["services-lite"], staleTime: 300_000,
    queryFn: async () => ((await supabase.from("services").select("id, name, category, price, duration_minutes, is_active")).data ?? []) as Svc[],
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["requests"] }); qc.invalidateQueries({ queryKey: ["calendar-requests"] }); qc.invalidateQueries({ queryKey: ["calendar"] }); qc.invalidateQueries({ queryKey: ["chat-clients"] }); };
  const n = fresh.data?.length ?? 0;
  const setTab = (x: Tab) => setParams(x === "new" ? {} : { tab: x }, { replace: true });

  return (
    <div className="container mx-auto space-y-5 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{t("nav.requests")}</h1>
        <p className="text-muted-foreground">{t("req.subtitle")}</p>
      </div>

      <div className="grid w-full grid-cols-3 rounded-xl border bg-muted/40 p-1 sm:inline-flex sm:w-auto">
        {([["new", t("req.tabNew"), n], ["done", t("req.tabDone"), 0], ["auto", t("req.tabAuto"), 0]] as [Tab, string, number][]).map(([k, l, c]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={cn("inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-1.5 py-1.5 text-[13px] font-medium transition-colors sm:gap-2 sm:px-3.5 sm:text-sm", tab === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            {l}{c > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-violet-500 px-1.5 text-[11px] font-bold text-white">{c}</span>}
          </button>
        ))}
      </div>

      {tab === "auto" ? <MessagesPage embedded /> : tab === "new" ? (
        fresh.isLoading ? <Skeleton /> : n === 0 ? <Empty text={t("req.emptyNew")} /> : (
          <div className="rk-swipe rk-swipe-wide grid-cols-1 grid gap-3 lg:grid-cols-2">
            {fresh.data!.map((r) => (
              <article key={r.id} className="flex flex-col gap-3 rounded-[22px] border border-violet-400/40 bg-card p-4">
                <Head r={r} />
                <Body r={r} onOpen={() => setSheet(r.id)} />
                {r.special_instructions && <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm italic">“{r.special_instructions}”</p>}
                {(() => { const mm = serviceMismatch(r, services); return mm && (
                  <p className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {t("req.mismatch", { topic: t(`req.topic.${mm.topic}`), service: r.services?.name ?? r.service_type ?? "" })}{mm.suggested ? ` ${t("req.mismatchSuggest", { name: mm.suggested.name })}` : ""}</p>
                ); })()}
                {r.custom_fields?.request?.decision === "asked" && (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground"><HelpCircle className="h-3.5 w-3.5" />{t("req.askedAt", { when: when(r.custom_fields.request.at) })}</p>
                )}
                <div className="mt-auto flex flex-wrap gap-2">
                  {r.clients?.phone && <Button size="sm" variant="ghost" className="gap-1.5" asChild><a href={`tel:${r.clients.phone.replace(/\s/g, "")}`}><Phone className="h-4 w-4" />{t("req.call")}</a></Button>}
                  {r.client_id && <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => navigate(`/chats?client=${r.client_id}`)}><MessageSquareText className="h-4 w-4" />{t("req.chat")}</Button>}
                  <Button size="sm" variant="outline" className="ml-auto gap-1.5" onClick={() => setReply({ r, mode: "decline" })}><X className="h-4 w-4" />{t("req.decline")}</Button>
                  <Button size="sm" className="gap-1.5" onClick={() => setReply({ r, mode: "accept" })}><Check className="h-4 w-4" />{t("req.accept")}</Button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        done.isLoading ? <Skeleton /> : !(done.data?.length) ? <Empty text={t("req.emptyDone")} /> : (
          <div className="space-y-2.5">
            {done.data!.map((r) => {
              const info = r.custom_fields?.request;
              const ok = info ? info.decision === "accepted" : !["canceled", "cancelled"].includes(r.status ?? "");
              return (
                <article key={r.id} className="grid-cols-1 grid gap-3 rounded-2xl border bg-card p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", ok ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-destructive/15 text-destructive")}>
                        {ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}{ok ? t("req.accepted") : t("req.declined")}
                      </span>
                      {!ok && info?.reason && <span className="rounded-full bg-muted px-2.5 py-1 text-xs">{t(`req.reason.${info.reason}`)}</span>}
                      {info?.moved_from && <span className="rounded-full bg-muted px-2.5 py-1 text-xs">{t("req.moved", { from: when(info.moved_from) })}</span>}
                    </div>
                    <Body r={r} onOpen={() => setSheet(r.id)} />
                  </div>
                  <div className="space-y-1.5">
                    {info?.reply ? (
                      <>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          {info.channel && <ChannelIcon ch={info.channel} size={16} />}{t("req.repliedAt", { when: when(info.at) })}
                        </div>
                        <p className="whitespace-pre-line rounded-xl bg-muted/50 px-3 py-2 text-sm">{info.reply}</p>
                      </>
                    ) : <p className="text-sm text-muted-foreground">{t("req.noReply")}</p>}
                    {r.client_id && <Button size="sm" variant="ghost" className="h-7 gap-1.5 px-2 text-xs" onClick={() => navigate(`/chats?client=${r.client_id}`)}><MessageSquareText className="h-3.5 w-3.5" />{t("req.openChat")}</Button>}
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}

      <RequestReplyDialog request={reply?.r ?? null} mode={reply?.mode ?? "accept"} onOpenChange={(o) => !o && setReply(null)} onDone={refresh} />
      {sheet != null && <BookingSheet open onOpenChange={(o) => !o && setSheet(null)} appointmentId={sheet} onSaved={() => { setSheet(null); refresh(); }} />}
    </div>
  );

  function Head({ r }: { r: RequestRow }) {
    return (
      <div className="flex items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-2.5 py-1 font-medium text-violet-600 dark:text-violet-300"><Globe className="h-3.5 w-3.5" />{t("req.fromSite")}</span>
        {r.booking_ref && <span className="font-mono text-muted-foreground">{r.booking_ref}</span>}
        {r.created_at && <span className="ml-auto text-muted-foreground">{ago(r.created_at, t)}</span>}
      </div>
    );
  }
}

function Body({ r, onOpen }: { r: RequestRow; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="block w-full space-y-1 text-left">
      <p className="font-semibold leading-snug">{r.clients?.name ?? "—"} <span className="font-normal text-muted-foreground">· {r.services?.name ?? r.service_type}</span></p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {r.start_time && <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-4 w-4 text-muted-foreground" />{when(r.start_time)}</span>}
        {r.vehicles && <span>{r.vehicles.brand} {r.vehicles.model}</span>}
        {r.vehicles?.license_plate && <Plate>{r.vehicles.license_plate}</Plate>}
        {r.price ? <span className="font-mono text-muted-foreground">{formatMoney(Number(r.price), undefined, 0)}</span> : null}
      </p>
    </button>
  );
}

const Skeleton = () => <div className="grid-cols-1 grid gap-3 lg:grid-cols-2">{[0, 1].map((i) => <div key={i} className="h-44 animate-pulse rounded-[22px] bg-muted" />)}</div>;
const Empty = ({ text }: { text: string }) => (
  <div className="grid place-items-center gap-2 rounded-[22px] border border-dashed p-12 text-center text-muted-foreground"><Inbox className="h-8 w-8 opacity-60" /><p>{text}</p></div>
);
