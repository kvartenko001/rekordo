import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, ArrowRight, Bell, CalendarClock, CalendarPlus, Check, CheckCheck, Globe, Inbox, Loader2, Mic, MicOff, Search, Send, Sparkles, Trash2, User, Wrench, X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { supabase } from "@/shared/api/supabase/client";
import { db } from "@/shared/api/db";
import { useMembership } from "@/shared/api/organization";
import { currentLocaleTag } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { canDictate, useDictation } from "@/shared/hooks/useDictation";
import { Plate } from "@/modules/appointments/components/BookingCard";
import { BookingSheet, type BookingDefaults } from "@/modules/appointments/components/BookingSheet";
import { ChannelIcon, ChannelPicker } from "../components/ChannelIcon";
import { ReplyHelper } from "../components/ReplyHelper";
import {
  CH_META, appendMessages, channelLink, markSuggestion, channelTakesText, channelsOf, markRead, newMsgId, unreadOf,
  type Channel, type ChatClient, type ChatMsg,
} from "../lib/chat";
import { clearDemo, seedDemo } from "../lib/demo";
import { suggestFor, type Suggestion } from "../lib/suggest";

type Filter = "all" | "unread" | Channel;
const FILTERS: Filter[] = ["all", "unread", "whatsapp", "instagram", "telegram", "app", "sms", "email"];
const initials = (n: string) => n.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase();
const sameDay = (a: string, b: string) => a.slice(0, 10) === b.slice(0, 10);

/** One inbox for every client conversation: WhatsApp, Instagram, Telegram, the Rekordo app, SMS and email, next to their cars and bookings. */
export default function ChatsPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data: me } = useMembership();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selId, setSelId] = useState<number | null>(null);
  const [sheet, setSheet] = useState<{ id?: number | null; defaults?: BookingDefaults } | null>(null);
  const [seeding, setSeeding] = useState(false);

  const list = useQuery({
    queryKey: ["chat-clients"], refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("clients")
        .select("id, name, phone, email, messenger_app, messenger_username, communication_language, custom_fields, vehicles(id, brand, model, license_plate), appointments(id, start_time, end_time, status, service_type, service_id, vehicle_id)")
        .order("name");
      if (error) throw error;
      return (data ?? []) as unknown as ChatClient[];
    },
  });
  const all = useMemo(() => list.data ?? [], [list.data]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["chat-clients"] });

  // other screens open a conversation with ?client=<id>
  useEffect(() => {
    const id = Number(params.get("client"));
    if (!id || !all.length) return;
    if (all.some((c) => c.id === id)) setSelId(id);
    setParams({}, { replace: true });
  }, [params, all, setParams]);

  const last = (c: ChatClient) => { const ch = c.custom_fields?.chat ?? []; return ch[ch.length - 1]; };
  const threads = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all
      .filter((c) => (s ? `${c.name} ${c.phone ?? ""} ${c.vehicles.map((v) => `${v.brand} ${v.model} ${v.license_plate}`).join(" ")}`.toLowerCase().includes(s) : (c.custom_fields?.chat?.length ?? 0) > 0))
      .filter((c) => filter === "all" || (filter === "unread" ? unreadOf(c) > 0 : (c.custom_fields?.chat ?? []).some((m) => m.ch === filter)))
      .sort((a, b) => (last(b)?.at ?? "").localeCompare(last(a)?.at ?? ""));
  }, [all, q, filter]);
  const sel = all.find((c) => c.id === selId) ?? null;
  const totalUnread = all.reduce((a, c) => a + unreadOf(c), 0);
  const hasDemo = all.some((c) => (c.custom_fields?.chat ?? []).some((m) => m.demo));
  const anyChat = all.some((c) => (c.custom_fields?.chat?.length ?? 0) > 0);

  useEffect(() => {
    if (sel && unreadOf(sel) > 0) markRead(sel.id, sel.custom_fields).then(refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.id]);

  const seed = async () => {
    setSeeding(true);
    try { await seedDemo(all, ["ru", "uk"].includes(i18n.language)); toast.success(t("chat.demoDone")); refresh(); qc.invalidateQueries({ queryKey: ["requests"] }); qc.invalidateQueries({ queryKey: ["calendar-requests"] }); }
    catch (e) { toast.error((e as Error).message); }
    finally { setSeeding(false); }
  };
  const unseed = async () => {
    setSeeding(true);
    try { await clearDemo(all); toast.success(t("chat.demoCleared")); setSelId(null); refresh(); qc.invalidateQueries({ queryKey: ["requests"] }); qc.invalidateQueries({ queryKey: ["calendar-requests"] }); }
    finally { setSeeding(false); }
  };

  return (
    <div className="rk-fill container mx-auto flex h-[calc(100dvh-9rem)] flex-col gap-4 px-3 py-4 sm:px-6 sm:py-6 md:h-[calc(100dvh-1rem)]">
      <div className={cn("flex flex-wrap items-end justify-between gap-3", sel && "hidden lg:flex")}>
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{t("nav.chats")}</h1>
          <p className="text-muted-foreground">{totalUnread ? t("chat.subUnread", { count: totalUnread }) : t("chat.sub")}</p>
        </div>
        {me?.role === "owner" && hasDemo && <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" disabled={seeding} onClick={unseed}><Trash2 className="h-4 w-4" />{t("chat.demoClear")}</Button>}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-[22px] border bg-card lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* conversations */}
        <aside className={cn("flex min-h-0 min-w-0 flex-col lg:border-r", sel && "hidden lg:flex")}>
          <div className="space-y-2.5 border-b p-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("chat.search")} className="pl-9" />
            </div>
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
              {FILTERS.map((f) => (
                <button key={f} type="button" onClick={() => setFilter(f)}
                  className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors", filter === f ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>
                  {f !== "all" && f !== "unread" && <ChannelIcon ch={f} size={14} />}
                  {f === "all" ? t("chat.all") : f === "unread" ? t("chat.unread") : CH_META[f].label}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {list.isLoading && <p className="p-4 text-sm text-muted-foreground">{t("common.loading")}</p>}
            {!list.isLoading && threads.length === 0 && (
              <div className="grid place-items-center gap-3 p-8 text-center text-sm text-muted-foreground">
                <Inbox className="h-8 w-8 opacity-60" />
                <p>{q ? t("chat.noMatch") : t("chat.empty")}</p>
                {!anyChat && me?.role === "owner" && (
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={seed} disabled={seeding}>
                    {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{t("chat.demoFill")}
                  </Button>
                )}
              </div>
            )}
            {threads.map((c) => {
              const m = last(c); const u = unreadOf(c);
              return (
                <button key={c.id} type="button" onClick={() => setSelId(c.id)}
                  className={cn("flex w-full items-center gap-3 border-b px-3.5 py-3 text-left transition-colors hover:bg-muted/50", c.id === selId && "bg-accent/10")}>
                  <span className="relative shrink-0">
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-muted text-sm font-semibold">{initials(c.name)}</span>
                    {m && <ChannelIcon ch={m.ch} size={18} className="absolute -bottom-0.5 -right-0.5 ring-2 ring-card" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className={cn("truncate", u ? "font-semibold" : "font-medium")}>{c.name}</span>
                      {m && <span className={cn("ml-auto shrink-0 text-[11px]", u ? "font-semibold text-accent" : "text-muted-foreground")}>{shortWhen(m.at)}</span>}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={cn("min-w-0 flex-1 truncate text-sm", u ? "text-foreground" : "text-muted-foreground")}>
                        {m ? (m.dir === "out" ? `${t("chat.you")}: ` : "") + preview(m, t) : c.vehicles[0] ? `${c.vehicles[0].brand} ${c.vehicles[0].model}` : t("chat.start")}
                      </span>
                      {u > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-accent-foreground">{u}</span>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* thread */}
        {sel ? (
          <Thread key={sel.id} c={sel} onBack={() => setSelId(null)} onChanged={refresh}
            onOpenBooking={(id) => setSheet({ id })} onNewBooking={() => setSheet({ defaults: { clientId: sel.id, vehicleId: sel.vehicles.length === 1 ? sel.vehicles[0].id : null } })}
            onOpenClient={() => navigate(`/clients?open=${sel.id}`)} onOpenCar={(id) => navigate(`/vehicles?open=${id}`)} />
        ) : (
          <div className="hidden place-items-center p-8 text-center lg:grid">
            <div className="max-w-sm space-y-3 text-muted-foreground">
              <div className="flex justify-center gap-1.5">{(["whatsapp", "instagram", "telegram", "app", "sms", "email"] as Channel[]).map((c) => <ChannelIcon key={c} ch={c} size={30} />)}</div>
              <p className="font-medium text-foreground">{t("chat.pick")}</p>
              <p className="text-sm">{t("chat.pickText")}</p>
            </div>
          </div>
        )}
      </div>

      {sheet && <BookingSheet open onOpenChange={(o) => !o && setSheet(null)} appointmentId={sheet.id ?? null} defaults={sheet.defaults} onSaved={() => { setSheet(null); refresh(); }} />}
    </div>
  );
}

function shortWhen(iso: string) {
  const d = new Date(iso), now = new Date();
  if (sameDay(iso, now.toISOString())) return d.toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" });
  if (now.getTime() - d.getTime() < 6 * 864e5) return d.toLocaleDateString(currentLocaleTag(), { weekday: "short" });
  return d.toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" });
}
function preview(m: ChatMsg, t: (k: string) => string) {
  if (m.dir !== "event") return m.text;
  return `${t(`chat.ev.${m.kind ?? "reminder"}`)}`;
}

function Thread({ c, onBack, onChanged, onOpenBooking, onNewBooking, onOpenClient, onOpenCar }: {
  c: ChatClient; onBack: () => void; onChanged: () => void; onOpenBooking: (id: number) => void; onNewBooking: () => void; onOpenClient: () => void; onOpenCar: (id: number) => void;
}) {
  const { t } = useTranslation();
  const { data: me } = useMembership();
  const msgs = c.custom_fields?.chat ?? [];
  const chans = channelsOf(c);
  const lastIn = [...msgs].reverse().find((m) => m.dir === "in");
  const [ch, setCh] = useState<Channel>(lastIn?.ch && chans.includes(lastIn.ch) ? lastIn.ch : chans[0]);
  const [text, setText] = useState("");
  const [incoming, setIncoming] = useState(false);
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const dict = useDictation(setText, (code) => toast.error(code === "unsupported" ? t("ai.noVoice") : t("ai.voiceError")));
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  const now = Date.now();
  const next = c.appointments.filter((a) => a.start_time && new Date(a.start_time).getTime() > now && !["canceled", "cancelled", "no_show", "requested"].includes(a.status ?? "")).sort((a, b) => a.start_time!.localeCompare(b.start_time!))[0];
  const first = c.name.split(" ")[0];
  const car = c.vehicles[0] ? `${c.vehicles[0].brand} ${c.vehicles[0].model}` : "";
  const studio = me?.org.name ?? "";
  const tpl = [
    { k: "ready", v: t("chat.tpl.ready", { name: first, car: car || t("req.tpl.yourCar"), studio }) },
    next?.start_time ? { k: "remind", v: t("chat.tpl.remind", { name: first, service: next.service_type ?? "", when: new Date(next.start_time).toLocaleString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }), studio }) } : null,
    { k: "photo", v: t("chat.tpl.photo", { name: first }) },
    { k: "thanks", v: t("chat.tpl.thanks", { name: first, studio }) },
  ].filter(Boolean) as { k: string; v: string }[];

  const sug = suggestFor(c, c.custom_fields?.chat_done ?? []);
  const [sugBusy, setSugBusy] = useState(false);
  const [bookSheet, setBookSheet] = useState<BookingDefaults | null>(null);
  const fmtW = (iso: string) => new Date(iso).toLocaleString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const dismiss = async (s: Suggestion) => { await markSuggestion(c.id, s.key); onChanged(); };
  const applyMove = async (s: Extract<Suggestion, { kind: "move" }>) => {
    setSugBusy(true);
    try {
      const a = c.appointments.find((x) => x.id === s.apptId);
      const len = a?.end_time && a.start_time ? new Date(a.end_time).getTime() - new Date(a.start_time).getTime() : 3600e3;
      const up = await db.from("appointments").update({ start_time: s.to, scheduled_date: s.to, end_time: new Date(new Date(s.to).getTime() + len).toISOString() }).eq("id", s.apptId);
      if (up.error) throw up.error;
      await appendMessages(c.id, [{ id: newMsgId(), at: new Date().toISOString(), dir: "event", ch: ch, kind: "moved", appt: s.apptId, text: `${s.service ?? ""} ${fmtW(s.from)} → ${fmtW(s.to)}`.trim() }]);
      await markSuggestion(c.id, s.key);
      toast.success(t("chat.sug.moved", { when: fmtW(s.to) }));
      onChanged();
    } catch (e) { toast.error((e as Error).message); }
    finally { setSugBusy(false); }
  };
  const openBook = (s: Extract<Suggestion, { kind: "book" }>) => {
    const d = new Date(s.to);
    setBookSheet({ clientId: c.id, vehicleId: s.vehicleId, serviceId: s.serviceId, date: d, time: d.toTimeString().slice(0, 5) });
  };

  const send = async () => {
    const body = text.trim(); if (!body) return;
    dict.stop(); setBusy(true);
    const msg: ChatMsg = { id: newMsgId(), at: new Date().toISOString(), dir: incoming ? "in" : "out", ch, text: body, by: incoming ? undefined : undefined };
    if (!incoming && ch !== "app") {
      const link = channelLink(ch, c, body, studio);
      if (!channelTakesText(ch)) navigator.clipboard?.writeText(body).catch(() => undefined);
      if (link) { if (link.startsWith("http")) window.open(link, "_blank", "noopener"); else window.location.href = link; }
    }
    try {
      await appendMessages(c.id, [msg], true);
      setText(""); setIncoming(false); onChanged();
      if (!incoming) toast.success(ch === "app" ? t("chat.sentApp") : channelTakesText(ch) ? t("chat.sentOpen", { ch: CH_META[ch].label }) : t("chat.sentCopy", { ch: CH_META[ch].label }));
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <section className="flex min-h-0 min-w-0 flex-col">
      {/* header */}
      <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
        <Button variant="ghost" size="icon" className="h-9 w-9 lg:hidden" onClick={onBack}><ArrowLeft className="h-4 w-4" /></Button>
        <button type="button" onClick={onOpenClient} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold">{initials(c.name)}</button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onOpenClient} className="block truncate text-left font-semibold hover:underline">{c.name}</button>
          <div className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs text-muted-foreground">
            {c.phone && <span className="hidden sm:inline">{c.phone}</span>}
            {c.vehicles.map((v, i) => (
              <button key={v.id} type="button" onClick={() => onOpenCar(v.id)} className={cn("inline-flex shrink-0 items-center gap-1 hover:text-foreground", i > 0 && "hidden sm:inline-flex")}>
                <span className={cn(i === 0 && "sm:before:content-['·_']")}>{v.brand} {v.model}</span>{v.license_plate && <Plate className="text-[10px]">{v.license_plate}</Plate>}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" className="gap-1.5" onClick={onOpenClient}><User className="h-4 w-4" /><span className="hidden sm:inline">{t("chat.card")}</span></Button>
          <Button size="sm" variant="outline" className="gap-1.5" onClick={onNewBooking}><CalendarPlus className="h-4 w-4" /><span className="hidden sm:inline">{t("chat.book")}</span></Button>
        </div>
        {next?.start_time && (
          <button type="button" onClick={() => onOpenBooking(next.id)} className="flex w-full items-center gap-2 rounded-xl bg-accent/10 px-3 py-2 text-left text-xs hover:bg-accent/15">
            <CalendarPlus className="h-4 w-4 text-accent" />
            <span className="truncate"><b>{t("chat.next")}:</b> {next.service_type} · {new Date(next.start_time).toLocaleString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
          </button>
        )}
      </header>

      {/* messages */}
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto bg-muted/20 px-4 py-4">
        {msgs.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t("chat.noMessages")}</p>}
        {msgs.map((m, i) => {
          const day = i === 0 || !sameDay(msgs[i - 1].at, m.at);
          return (
            <div key={m.id}>
              {day && <div className="my-3 flex justify-center"><span className="rounded-full bg-background px-3 py-1 text-[11px] text-muted-foreground shadow-sm">{new Date(m.at).toLocaleDateString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long" })}</span></div>}
              {m.dir === "event" ? <Event m={m} onOpen={onOpenBooking} /> : <Bubble m={m} prevSameSide={i > 0 && msgs[i - 1].dir === m.dir && !day} />}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {sug && (
        <div className="mx-3 mb-0 mt-2 flex flex-wrap items-center gap-2.5 rounded-2xl border border-accent/50 bg-accent/[.08] p-3 text-sm">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground"><Sparkles className="h-4 w-4" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-accent">{t("chat.sug.label")}</p>
            {sug.kind === "move" ? (
              <p className="leading-snug">{t("chat.sug.moveText", { service: sug.service ?? t("chat.sug.booking") })} <span className="whitespace-nowrap text-muted-foreground line-through">{fmtW(sug.from)}</span> <ArrowRight className="inline h-3.5 w-3.5" /> <b className="whitespace-nowrap">{fmtW(sug.to)}</b></p>
            ) : (
              <p className="leading-snug">{t("chat.sug.bookText", { service: sug.service ?? t("chat.sug.booking") })} <b className="whitespace-nowrap">{fmtW(sug.to)}</b></p>
            )}
          </div>
          <div className="flex gap-1.5">
            {sug.kind === "move" && <Button size="sm" variant="ghost" className="h-8" onClick={() => onOpenBooking(sug.apptId)}>{t("chat.sug.open")}</Button>}
            <Button size="sm" variant="ghost" className="h-8 text-muted-foreground" onClick={() => dismiss(sug)}>{t("chat.sug.no")}</Button>
            <Button size="sm" className="h-8 gap-1.5" disabled={sugBusy} onClick={() => (sug.kind === "move" ? applyMove(sug) : openBook(sug))}>
              {sugBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : sug.kind === "move" ? <CalendarClock className="h-4 w-4" /> : <CalendarPlus className="h-4 w-4" />}
              {sug.kind === "move" ? t("chat.sug.moveBtn") : t("chat.sug.bookBtn")}
            </Button>
          </div>
        </div>
      )}
      {bookSheet && <BookingSheet open onOpenChange={(o) => !o && setBookSheet(null)} defaults={bookSheet}
        onSaved={async () => { setBookSheet(null); if (sug) await markSuggestion(c.id, sug.key); await appendMessages(c.id, [{ id: newMsgId(), at: new Date().toISOString(), dir: "event", ch, kind: "booked", text: sug?.service ?? "" }]); onChanged(); }} />}

      {/* composer */}
      <footer className="space-y-2 border-t p-2.5 sm:space-y-2.5 sm:p-3">
        {!incoming && <ReplyHelper c={c} studio={studio} onPick={setText} />}
        {!incoming && (
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1">
            {tpl.map((x) => <button key={x.k} type="button" onClick={() => setText(x.v)} className="shrink-0 rounded-full border px-2.5 py-1 text-xs hover:border-foreground/40">{t(`chat.tplName.${x.k}`)}</button>)}
          </div>
        )}
        <div className="flex items-end gap-2">
          <div className="relative min-w-0 flex-1">
            <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={incoming ? t("chat.incomingPh") : t("chat.ph", { name: first })}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}
              className={cn("min-h-[64px] resize-none pr-11", incoming && "border-dashed")} />
            {canDictate() && (
              <button type="button" onClick={() => dict.toggle(text)} className={cn("absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full", dict.listening ? "animate-pulse bg-destructive text-destructive-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
                {dict.listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
          <Button size="icon" className="h-11 w-11 shrink-0 rounded-full" onClick={send} disabled={busy || !text.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : incoming ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ChannelPicker options={chans} value={ch} onChange={setCh} />
          <button type="button" onClick={() => setIncoming((v) => !v)} className={cn("ml-auto rounded-full px-2.5 py-1 text-xs", incoming ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
            {incoming ? <span className="inline-flex items-center gap-1"><X className="h-3 w-3" />{t("chat.incomingOff")}</span> : t("chat.incomingOn")}
          </button>
        </div>
        <p className="hidden text-[11px] text-muted-foreground sm:block">{incoming ? t("chat.incomingHint") : ch === "app" ? t("chat.hintApp") : channelTakesText(ch) ? t("chat.hintOpen", { ch: CH_META[ch].label }) : t("chat.hintCopy", { ch: CH_META[ch].label })}</p>
      </footer>
    </section>
  );
}

function Bubble({ m, prevSameSide }: { m: ChatMsg; prevSameSide: boolean }) {
  const out = m.dir === "out";
  return (
    <div className={cn("flex", out ? "justify-end" : "justify-start", !prevSameSide && "pt-1.5")}>
      <div className={cn("max-w-[78%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug shadow-sm", out ? "rounded-br-md bg-accent text-accent-foreground" : "rounded-bl-md bg-background")}>
        <p className="whitespace-pre-line">{m.text}</p>
        <p className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", out ? "text-accent-foreground/60" : "text-muted-foreground")}>
          <ChannelIcon ch={m.ch} size={12} />
          {new Date(m.at).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" })}
          {out && <CheckCheck className="h-3 w-3" />}
        </p>
      </div>
    </div>
  );
}

function Event({ m, onOpen }: { m: ChatMsg; onOpen: (id: number) => void }) {
  const { t } = useTranslation();
  const Icon = m.kind === "request" ? Globe : m.kind === "accepted" ? Check : m.kind === "declined" ? X : m.kind === "ready" ? Wrench : m.kind === "moved" ? CalendarClock : m.kind === "booked" ? CalendarPlus : Bell;
  const tone = m.kind === "accepted" || m.kind === "ready" || m.kind === "moved" || m.kind === "booked" ? "text-emerald-600 dark:text-emerald-400" : m.kind === "declined" ? "text-destructive" : m.kind === "request" ? "text-violet-600 dark:text-violet-300" : "text-muted-foreground";
  const detail = m.text && !/^(accepted|declined:)/.test(m.text) ? m.text : m.text?.startsWith("declined:") ? t(`req.reason.${m.text.slice(9)}`) : "";
  return (
    <div className="flex justify-center py-1">
      <button type="button" disabled={!m.appt} onClick={() => m.appt && onOpen(m.appt)}
        className={cn("inline-flex max-w-[90%] items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs", tone, m.appt && "hover:border-foreground/40")}>
        <Icon className="h-3.5 w-3.5 shrink-0" /><b className="shrink-0 whitespace-nowrap font-semibold">{t(`chat.ev.${m.kind ?? "reminder"}`)}</b>
        {detail && detail !== t(`chat.ev.${m.kind ?? "reminder"}`) && <span className="truncate text-muted-foreground">· {detail}</span>}
        <span className="text-muted-foreground">{new Date(m.at).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" })}</span>
      </button>
    </div>
  );
}
