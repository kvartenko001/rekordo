import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, Check, Globe, Loader2, MapPin, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { useMembership } from "@/shared/api/organization";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Plate } from "./BookingCard";
import { ChannelPicker } from "@/modules/chats/components/ChannelIcon";
import { channelLink, channelTakesText, channelsOf, type Channel } from "@/modules/chats/lib/chat";
import { REASONS, clashes, clientLang, decide, freeStarts, polishWithAI, replyText, serviceMismatch, type Reason, type RequestRow, type Style, type Svc } from "../lib/requests";
import { db } from "@/shared/api/db";

interface Props { request: RequestRow | null; mode: "accept" | "decline"; onOpenChange: (o: boolean) => void; onDone: () => void }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hm = (iso: string) => new Date(iso).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" });

/** Answer an online request: see if the time is free, accept (maybe at another time) or decline with a reason and other times, and send the reply on the client's channel. */
export function RequestReplyDialog({ request: r, mode, onOpenChange, onDone }: Props) {
  const { t } = useTranslation();
  const { data: me } = useMembership();
  const open = !!r;
  const [accept, setAccept] = useState(mode === "accept");
  const [reason, setReason] = useState<Reason>("no_slots");
  const [day, setDay] = useState("");
  const [start, setStart] = useState("");
  const [proposals, setProposals] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [text, setText] = useState("");
  const [edited, setEdited] = useState(false);
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState<Style>("std");
  const [polishing, setPolishing] = useState(false);
  const [touched, setTouched] = useState(false); // the person picked times themselves
  const [svc, setSvc] = useState<Svc | null>(null); // accept under another service than the one the client picked
  const { data: services = [] } = useQuery({
    queryKey: ["services-lite"], staleTime: 300_000,
    queryFn: async () => ((await db.from("services").select("id, name, category, price, duration_minutes, is_active")).data ?? []) as Svc[],
  });
  const mismatch = useMemo(() => (r ? serviceMismatch(r, services) : null), [r, services]);

  const minutes = svc?.duration_minutes ?? r?.services?.duration_minutes ?? (r?.start_time && r.end_time ? Math.round((new Date(r.end_time).getTime() - new Date(r.start_time).getTime()) / 60000) : 60);
  const chans = useMemo(() => (r?.clients ? channelsOf(r.clients) : (["app"] as Channel[])), [r]);
  const lang = clientLang(r?.clients ?? null);
  const studio = me?.org.name ?? "";

  useEffect(() => {
    if (!r) return;
    setAccept(mode === "accept"); setReason("no_slots"); setNote(""); setProposals([]); setEdited(false); setBusy(false); setStyle("std"); setTouched(false); setSvc(null);
    const s = r.start_time ?? new Date().toISOString();
    setStart(s); setDay(ymd(new Date(s))); setChannel(chans[0] ?? "app");
  }, [r, mode, chans]);

  const load = useQuery({ queryKey: ["req-clash", r?.id], enabled: open, queryFn: () => clashes(r!) });

  // free times: the chosen day for accepting; the requested day and the next days for offering
  const days = useMemo(() => {
    if (!day) return [];
    const d0 = new Date(`${day}T00:00:00`);
    return Array.from({ length: accept ? 3 : 4 }, (_, i) => new Date(d0.getTime() + i * 864e5));
  }, [day, accept]);
  const free = useQuery({ queryKey: ["req-free", r?.id, day, accept, minutes], enabled: open && days.length > 0, queryFn: () => freeStarts(days, minutes, r?.id) });

  useEffect(() => { if (mismatch && !accept && !touched) setReason("wrong_service"); else if (!mismatch && reason === "wrong_service") setReason("no_slots"); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mismatch, accept]);

  // when the asked time is taken: pick the nearest free time to accept, or 3 free times to offer, so nobody has to search
  const askedFull = !!load.data && load.data.count >= load.data.capacity;
  useEffect(() => {
    if (!r || touched || !free.data || !load.data) return;
    const asked = new Date(r.start_time ?? Date.now()).getTime();
    const near = (xs: string[]) => [...xs].sort((a, b) => Math.abs(new Date(a).getTime() - asked) - Math.abs(new Date(b).getTime() - asked));
    const all = free.data.flatMap((d) => d.starts);
    if (accept && askedFull && all.length && start === r.start_time) { const n = near(all)[0]; setStart(n); }
    if (!accept && !proposals.length && all.length) {
      const picks = free.data.filter((d) => d.starts.length).slice(0, 3).map((d) => near(d.starts)[0]);
      setProposals(picks.sort());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [free.data, load.data, accept, touched]);

  useEffect(() => {
    if (!r || edited) return;
    setText(replyText({ r, accept, start: start || r.start_time || new Date().toISOString(), reason, proposals: reason === "wrong_service" ? [] : proposals, note, studio, lang, style,
      service: accept ? svc?.name : undefined, topic: mismatch?.topic, suggested: mismatch?.suggested?.name }));
  }, [r, accept, start, reason, proposals, note, studio, lang, edited, style, svc, mismatch]);

  const polish = async () => {
    setPolishing(true);
    const out = await polishWithAI(text, lang);
    setPolishing(false);
    if (out) { setText(out); setEdited(true); } else toast.message(t("req.aiOff"));
  };

  if (!r) return null;
  const busyNow = load.data ? load.data.count : 0;
  const cap = load.data?.capacity ?? 2;
  const full = busyNow >= cap;
  const toggleProposal = (iso: string) => { setTouched(true); setProposals((p) => (p.includes(iso) ? p.filter((x) => x !== iso) : p.length >= 4 ? p : [...p, iso].sort())); };

  const send = async () => {
    setBusy(true);
    const link = channelLink(channel, r.clients ?? {}, text, studio);
    const job = decide({ r, accept, start: start || r.start_time!, minutes, reason, note, proposals, text, channel, service: accept ? svc : null });
    if (link) {
      if (!channelTakesText(channel)) navigator.clipboard?.writeText(text).catch(() => undefined);
      if (link.startsWith("http")) window.open(link, "_blank", "noopener"); else window.location.href = link;
    }
    try {
      await job;
      toast.success(accept ? t("req.doneAccepted", { name: r.clients?.name ?? "" }) : reason === "wrong_service" ? t("req.doneAsked", { name: r.clients?.name ?? "" }) : t("req.doneDeclined", { name: r.clients?.name ?? "" }),
        { description: channel === "app" ? t("req.viaApp") : !channelTakesText(channel) ? t("req.copied") : undefined });
      onDone(); onOpenChange(false);
    } catch (e) { toast.error((e as Error).message || t("requests.error")); }
    finally { setBusy(false); }
  };

  const freeList = free.data ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[94vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-5 py-4 text-left">
          <DialogTitle>{t("req.replyTitle")}</DialogTitle>
          <DialogDescription>{r.clients?.name}{r.booking_ref ? ` · ${r.booking_ref}` : ""}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {/* what was asked */}
          <div className="space-y-2 rounded-2xl border p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-2.5 py-1 text-xs font-medium text-violet-600 dark:text-violet-300">
                {r.source === "map" ? <MapPin className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}{t(r.source === "map" ? "req.fromMap" : "req.fromSite")}
              </span>
              {r.created_at && <span className="text-xs text-muted-foreground">{t("req.sentAt", { when: new Date(r.created_at).toLocaleString(currentLocaleTag(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}</span>}
            </div>
            <p className="text-lg font-semibold">{r.services?.name ?? r.service_type}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              {r.start_time && <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-4 w-4" />{new Date(r.start_time).toLocaleString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</span>}
              <span className="text-muted-foreground">{minutes} {t("svc.min")}{r.price ? ` · ${formatMoney(Number(r.price), undefined, 0)}` : ""}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {r.vehicles && <span>{r.vehicles.brand} {r.vehicles.model}</span>}
              {r.vehicles?.license_plate && <Plate>{r.vehicles.license_plate}</Plate>}
              {r.clients?.phone && <span className="text-muted-foreground">· {r.clients.phone}</span>}
            </div>
            {r.special_instructions && <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm italic">“{r.special_instructions}”</p>}
            {mismatch && (
              <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm">
                <p className="flex items-start gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <span>{t("req.mismatch", { topic: t(`req.topic.${mismatch.topic}`), service: r.services?.name ?? r.service_type ?? "" })}{mismatch.suggested ? ` ${t("req.mismatchSuggest", { name: mismatch.suggested.name })}` : ""}</span></p>
                <div className="flex flex-wrap gap-1.5 pl-6">
                  {mismatch.suggested && (
                    <Button size="sm" variant={accept && svc ? "default" : "outline"} className="h-7 text-xs" onClick={() => { setAccept(true); setSvc(svc ? null : mismatch.suggested); setEdited(false); }}>
                      {svc ? <><Check className="mr-1 h-3.5 w-3.5" />{t("req.bookAsOn", { name: mismatch.suggested.name })}</> : t("req.bookAs", { name: mismatch.suggested.name })}
                    </Button>
                  )}
                  <Button size="sm" variant={!accept && reason === "wrong_service" ? "default" : "outline"} className="h-7 text-xs" onClick={() => { setAccept(false); setReason("wrong_service"); setTouched(true); setEdited(false); }}>{t("req.askClient")}</Button>
                </div>
              </div>
            )}
            {load.data && (
              <div className={cn("flex items-start gap-2 rounded-xl px-3 py-2 text-sm", full ? "bg-destructive/10 text-destructive" : busyNow ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300")}>
                {full ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <Check className="mt-0.5 h-4 w-4 shrink-0" />}
                <span>
                  {t(full ? "req.loadFull" : busyNow ? "req.loadSome" : "req.loadFree", { n: busyNow, cap })}
                  {load.data.list.length > 0 && <span className="block text-xs opacity-80">{load.data.list.slice(0, 4).map((a) => `${hm(a.start_time)} ${a.vehicles ? `${a.vehicles.brand} ${a.vehicles.model}` : a.service_type ?? ""}`).join(" · ")}</span>}
                </span>
              </div>
            )}
          </div>

          {/* decision */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-muted/50 p-1">
            <button type="button" onClick={() => { setAccept(true); setEdited(false); }} className={cn("flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition-colors", accept ? "bg-accent text-accent-foreground shadow" : "text-muted-foreground hover:text-foreground")}><Check className="h-4 w-4" />{t("req.accept")}</button>
            <button type="button" onClick={() => { setAccept(false); setEdited(false); }} className={cn("flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition-colors", !accept ? "bg-background text-foreground shadow" : "text-muted-foreground hover:text-foreground")}><X className="h-4 w-4" />{t("req.decline")}</button>
          </div>

          {accept ? (
            <section className="space-y-2.5">
              <p className="text-sm font-medium">{t("req.whenAccept")}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Input type="date" value={start ? ymd(new Date(start)) : day} onChange={(e) => { setDay(e.target.value); setTouched(true); setEdited(false); }} className="w-44" />
                {r.start_time && start !== r.start_time && <Button size="sm" variant="ghost" onClick={() => { setStart(r.start_time!); setDay(ymd(new Date(r.start_time!))); setTouched(true); setEdited(false); }}>{t("req.backToAsked")}</Button>}
              </div>
              {askedFull && r.start_time && start !== r.start_time && (
                <p className="flex items-start gap-2 rounded-xl bg-accent/10 px-3 py-2 text-sm"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{t("req.autoAccept", { when: new Date(start).toLocaleString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}</p>
              )}
              {free.isLoading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : (
                <div className="space-y-2">
                  {freeList.filter((d) => d.starts.length).map((d) => (
                    <div key={d.day.toISOString()} className="flex flex-wrap items-center gap-1.5">
                      <span className="w-24 shrink-0 text-xs text-muted-foreground">{d.day.toLocaleDateString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short" })}</span>
                      <TimeChips loading={false} starts={d.starts} selected={[start]} asked={r.start_time && ymd(new Date(r.start_time)) === ymd(d.day) ? r.start_time : null}
                        onPick={(iso) => { setStart(iso); setDay(ymd(new Date(iso))); setTouched(true); setEdited(false); }} empty="" />
                    </div>
                  ))}
                  {!freeList.some((d) => d.starts.length) && <p className="text-xs text-muted-foreground">{t("req.noFree")}</p>}
                </div>
              )}
            </section>
          ) : (
            <section className="space-y-3">
              <p className="text-sm font-medium">{t("req.why")}</p>
              <div className="flex flex-wrap gap-1.5">
                {REASONS.filter((x) => x !== "wrong_service" || mismatch).map((x) => (
                  <button key={x} type="button" onClick={() => { setReason(x); setTouched(true); setEdited(false); }}
                    className={cn("rounded-full border px-3 py-1.5 text-xs transition-colors", reason === x ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>{t(`req.reason.${x}`)}</button>
                ))}
              </div>
              {reason !== "wrong_service" && <>
              <p className="pt-1 text-sm font-medium">{t("req.offerTimes")} <span className="font-normal text-muted-foreground">· {t("req.offerHint")}</span></p>
              {!touched && proposals.length > 0 && <p className="flex items-start gap-2 rounded-xl bg-accent/10 px-3 py-2 text-sm"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{t("req.autoOffer", { count: proposals.length })}</p>}
              {free.isLoading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : (
                <div className="space-y-2">
                  {freeList.filter((d) => d.starts.length).slice(0, 3).map((d) => (
                    <div key={d.day.toISOString()} className="flex flex-wrap items-center gap-1.5">
                      <span className="w-24 shrink-0 text-xs text-muted-foreground">{d.day.toLocaleDateString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short" })}</span>
                      {d.starts.filter((_, i) => i % 2 === 0).slice(0, 8).map((iso) => (
                        <button key={iso} type="button" onClick={() => { toggleProposal(iso); setEdited(false); }}
                          className={cn("rounded-full border px-2.5 py-1 font-mono text-xs", proposals.includes(iso) ? "border-accent bg-accent text-accent-foreground" : "hover:border-foreground/40")}>{hm(iso)}</button>
                      ))}
                    </div>
                  ))}
                  {!freeList.some((d) => d.starts.length) && <p className="text-xs text-muted-foreground">{t("req.noFree")}</p>}
                </div>
              )}
              </>}
            </section>
          )}

          <Textarea rows={2} value={note} onChange={(e) => { setNote(e.target.value); setEdited(false); }} placeholder={t("req.notePh")} />

          {/* reply */}
          <section className="space-y-2.5 rounded-2xl border p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">{t("req.message")} <span className="font-normal text-muted-foreground">· {t("req.inLang", { lang: lang.toUpperCase() })}</span></p>
              {edited && <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => setEdited(false)}><RefreshCw className="h-3 w-3" />{t("req.regen")}</Button>}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["std", "short", "warm"] as Style[]).map((x) => (
                <button key={x} type="button" onClick={() => { setStyle(x); setEdited(false); }}
                  className={cn("rounded-full border px-3 py-1 text-xs transition-colors", style === x && !edited ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>{t(`req.style.${x}`)}</button>
              ))}
              <button type="button" onClick={polish} disabled={polishing || !text.trim()} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-accent/60 px-3 py-1 text-xs text-accent hover:bg-accent/10 disabled:opacity-50">
                {polishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{t("req.polish")}
              </button>
            </div>
            <Textarea rows={6} value={text} onChange={(e) => { setText(e.target.value); setEdited(true); }} />
            <ChannelPicker options={chans} value={channel} onChange={setChannel} />
            <p className="text-xs text-muted-foreground">{channel === "app" ? t("req.hintApp") : channelTakesText(channel) ? t("req.hintOpen") : t("req.hintCopy")}</p>
          </section>
        </div>

        <div className="flex justify-end gap-2 border-t px-5 py-3.5">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={send} disabled={busy || !text.trim()} className={cn("gap-1.5", !accept && "bg-foreground text-background hover:bg-foreground/90")}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : accept ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
            {accept ? t("req.sendAccept") : reason === "wrong_service" ? t("req.sendAsk") : t("req.sendDecline")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TimeChips({ starts, selected, asked, onPick, loading, empty }: { starts: string[]; selected: string[]; asked: string | null; onPick: (iso: string) => void; loading: boolean; empty: string }) {
  if (loading) return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />;
  const all = asked && !starts.includes(asked) && selected.includes(asked) ? [asked, ...starts] : starts;
  if (!all.length) return empty ? <p className="text-xs text-muted-foreground">{empty}</p> : null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {all.map((iso) => (
        <button key={iso} type="button" onClick={() => onPick(iso)}
          className={cn("rounded-full border px-2.5 py-1 font-mono text-xs", selected.includes(iso) ? "border-accent bg-accent text-accent-foreground" : "hover:border-foreground/40", iso === asked && !selected.includes(iso) && "border-violet-400")}>{hm(iso)}</button>
      ))}
    </div>
  );
}
