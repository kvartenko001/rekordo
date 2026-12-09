import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import {
  ArrowUp, Bot, CalendarDays, Car, ExternalLink, FileDown, Gift, ImagePlus, Loader2, Mic, Square, Trash2, User, UserCog, X, CalendarPlus, LayoutGrid,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { Textarea } from "@/shared/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { supabase } from "@/shared/api/supabase/client";
import { readLocal, writeLocal } from "@/shared/api/orgSettings";
import { cn } from "@/shared/lib/utils";
import { BookingSheet, type BookingDefaults } from "@/modules/appointments/components/BookingSheet";
import { exportToPDF } from "@/core/reports/lib/reportExport";

/* ---------- types ---------- */
interface Action { type: string; id?: number | null; label: string; sub?: string; client_id?: number; vehicle_id?: number; date?: string; path?: string }
interface Chart { title: string; type: "bar" | "line" | "pie"; data: { name: string; value: number }[] }
interface Msg {
  role: "user" | "assistant"; content: string; image?: string; actions?: Action[]; charts?: Chart[];
  pdfReport?: Record<string, unknown>; error?: boolean; at: number;
}

/* ---------- speech ---------- */
type Rec = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: any) => void) | null; onend: (() => void) | null; onerror: ((e: any) => void) | null };
const SpeechCtor = (): (new () => Rec) | null => (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null;
const VOICE_LANGS = [
  ["ru-RU", "Русский"], ["uk-UA", "Українська"], ["de-DE", "Deutsch"], ["de-AT", "Deutsch (AT)"], ["en-US", "English"], ["nl-NL", "Nederlands"],
  ["pl-PL", "Polski"], ["tr-TR", "Türkçe"], ["sr-RS", "Srpski"], ["hr-HR", "Hrvatski"], ["ar-SA", "العربية"], ["es-ES", "Español"], ["it-IT", "Italiano"], ["fr-FR", "Français"],
] as const;
const uiToVoice: Record<string, string> = { ru: "ru-RU", uk: "uk-UA", de: "de-DE", en: "en-US" };

/** Shrinks a photo before sending: max 1600 px, JPEG. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}

const HISTORY = "rk.ai.history.v2";

/** The studio's assistant: ask anything about clients, cars, bookings, team and money by text, voice or photo; it answers and offers the cards to open. */
export default function AIAgentPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [msgs, setMsgs] = useState<Msg[]>(() => readLocal<{ m: Msg[] }>(HISTORY, { m: [] }).m);
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [voiceLang, setVoiceLang] = useState(() => readLocal<{ l: string }>("rk.ai.voice", { l: uiToVoice[i18n.language] ?? "ru-RU" }).l);
  const [listening, setListening] = useState(false);
  const recRef = useRef<Rec | null>(null);
  const baseText = useRef("");
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = useState<{ id?: number | null; defaults?: BookingDefaults } | null>(null);

  useEffect(() => { writeLocal(HISTORY, { m: msgs.slice(-60).map((m) => ({ ...m, image: m.image && m.image.length > 400_000 ? undefined : m.image })) }); }, [msgs]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs.length, busy]);

  const send = async (override?: string) => {
    const content = (override ?? text).trim();
    if ((!content && !image) || busy) return;
    if (listening) recRef.current?.stop();
    const mine: Msg = { role: "user", content: content || t("ai.photoQuestion"), image: image ?? undefined, at: Date.now() };
    const history = [...msgs, mine];
    setMsgs(history); setText(""); setImage(null); setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("ai-agent", {
        body: {
          messages: history.filter((m) => !m.error).slice(-20).map((m) => ({ role: m.role, content: m.content })),
          image: mine.image ?? null, lang: i18n.language, page: "AI assistant",
        },
      });
      if (error || data?.error) throw new Error(data?.error ?? (error as Error)?.message ?? "error");
      setMsgs((m) => [...m, { role: "assistant", content: String(data.content ?? ""), actions: data.actions, charts: data.charts, pdfReport: data.pdfReport, at: Date.now() }]);
    } catch (e) {
      const raw = (e as Error).message || "";
      const setup = /AI_API_KEY|not found|404|Failed to send|FunctionsFetchError|FunctionsHttpError/i.test(raw);
      setMsgs((m) => [...m, { role: "assistant", content: setup ? t("ai.notConnected") : t("ai.failed", { msg: raw }), error: true, at: Date.now() }]);
    } finally { setBusy(false); }
  };

  const toggleMic = () => {
    const Ctor = SpeechCtor();
    if (!Ctor) { toast.error(t("ai.noVoice")); return; }
    if (listening) { recRef.current?.stop(); return; }
    const r = new Ctor();
    r.lang = voiceLang; r.continuous = true; r.interimResults = true;
    baseText.current = text ? `${text.trim()} ` : "";
    r.onresult = (e) => {
      let fin = "", tmp = "";
      for (let i = 0; i < e.results.length; i++) { const x = e.results[i]; (x.isFinal ? (fin += x[0].transcript) : (tmp += x[0].transcript)); }
      setText(baseText.current + fin + tmp);
    };
    r.onerror = (e) => { if (e?.error !== "aborted" && e?.error !== "no-speech") toast.error(t("ai.voiceError")); };
    r.onend = () => setListening(false);
    recRef.current = r; r.start(); setListening(true);
  };

  const pickPhoto = async (f?: File | null) => { if (f && f.type.startsWith("image/")) setImage(await shrink(f)); };

  const openAction = (a: Action) => {
    const id = a.id ?? undefined;
    switch (a.type) {
      case "client": return navigate(`/clients?open=${id}`);
      case "vehicle": return navigate(`/vehicles?open=${id}`);
      case "staff": return navigate(`/staff?open=${id}`);
      case "certificate": return navigate(`/certificates?open=${id}`);
      case "service": return navigate(`/services?open=${id}`);
      case "calendar_day": return navigate(`/calendar?date=${a.date ?? ""}`);
      case "appointment": return setSheet({ id: Number(id) });
      case "new_booking": return setSheet({ defaults: { clientId: a.client_id ?? null, vehicleId: a.vehicle_id ?? null, date: a.date ? new Date(`${a.date}T09:00:00`) : undefined } });
      case "page": return a.path && navigate(a.path);
    }
  };

  const suggestions = [t("ai.s1"), t("ai.s2"), t("ai.s3"), t("ai.s4"), t("ai.s5"), t("ai.s6")];

  return (
    <div className="rk-fill mx-auto flex h-[calc(100dvh-5rem)] max-w-4xl flex-col px-4 py-4 sm:px-6 md:h-[calc(100dvh-2rem)]"
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pickPhoto(e.dataTransfer.files?.[0]); }}>
      <div className="flex items-center gap-3 pb-3">
        <span className="rk-title grid h-10 w-10 place-items-center rounded-xl bg-accent text-accent-foreground"><Bot className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold leading-tight sm:text-2xl">{t("nav.ai")}</h1>
          <p className="truncate text-xs text-muted-foreground sm:text-sm">{t("ai.subtitle")}</p>
        </div>
        {msgs.length > 0 && <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => setMsgs([])}><Trash2 className="h-4 w-4" />{t("ai.clear")}</Button>}
      </div>

      {/* conversation */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto rounded-2xl border bg-card/40 p-3 sm:p-4">
        {msgs.length === 0 && (
          <div className="grid h-full place-items-center">
            <div className="max-w-lg text-center">
              <p className="text-lg font-semibold">{t("ai.hello")}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t("ai.helloText")}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {suggestions.map((s) => <button key={s} type="button" onClick={() => send(s)} className="rounded-full border px-3 py-1.5 text-sm hover:border-accent hover:text-accent">{s}</button>)}
              </div>
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[92%] space-y-2.5 rounded-2xl px-3.5 py-2.5 sm:max-w-[80%]",
              m.role === "user" ? "bg-accent text-accent-foreground" : m.error ? "border border-amber-400/40 bg-amber-400/5" : "border bg-card")}>
              {m.image && <img src={m.image} alt="" className="max-h-56 rounded-xl object-cover" />}
              {m.content && <p className="whitespace-pre-wrap text-sm leading-relaxed">{m.content}</p>}
              {m.actions && m.actions.length > 0 && (
                <div className="grid-cols-1 grid gap-1.5 sm:grid-cols-2">
                  {m.actions.map((a, k) => <ActionCard key={k} a={a} onClick={() => openAction(a)} />)}
                </div>
              )}
              {m.charts?.map((c, k) => <ChartView key={k} c={c} />)}
              {m.pdfReport && (
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => {
                  const r = m.pdfReport as any;
                  exportToPDF({ title: String(r.title ?? "Rekordo report"), subtitle: String(r.subtitle ?? ""), metrics: r.metrics ?? [], paymentBreakdown: r.paymentBreakdown, additionalData: r.additionalData }, String(r.filename ?? "rekordo-report"));
                }}><FileDown className="h-4 w-4" />{t("ai.pdf")}</Button>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t("ai.thinking")}</div>
        )}
        <div ref={endRef} />
      </div>

      {/* composer */}
      <div className="mt-3 rounded-2xl border bg-card p-2">
        {image && (
          <div className="relative mb-2 inline-block">
            <img src={image} alt="" className="h-20 rounded-lg object-cover" />
            <button type="button" onClick={() => setImage(null)} className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-background shadow"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}
        <div className="flex items-end gap-1.5">
          <Button size="icon" variant="ghost" className="h-10 w-10 shrink-0" title={t("ai.photo")} onClick={() => fileRef.current?.click()}><ImagePlus className="h-5 w-5" /></Button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
          <Textarea rows={1} value={text} onChange={(e) => setText(e.target.value)}
            onPaste={(e) => { const f = Array.from(e.clipboardData.files).find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); pickPhoto(f); } }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder={listening ? t("ai.listening") : t("ai.placeholder")}
            className="max-h-40 min-h-[40px] flex-1 resize-none border-0 bg-transparent px-1 py-2.5 shadow-none focus-visible:ring-0" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="h-10 shrink-0 rounded-lg px-1.5 font-mono text-[11px] uppercase text-muted-foreground hover:text-foreground" title={t("ai.voiceLang")}>{voiceLang.slice(0, 2)}</button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t("ai.voiceLang")}</DropdownMenuLabel>
              {VOICE_LANGS.map(([code, name]) => (
                <DropdownMenuItem key={code} onClick={() => { setVoiceLang(code); writeLocal("rk.ai.voice", { l: code }); }} className={cn(code === voiceLang && "text-accent")}>{name}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="icon" variant={listening ? "default" : "ghost"} className={cn("h-10 w-10 shrink-0", listening && "animate-pulse")} title={t("ai.voice")} onClick={toggleMic}>
            {listening ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
          </Button>
          <Button size="icon" className="h-10 w-10 shrink-0 rounded-xl" disabled={busy || (!text.trim() && !image)} onClick={() => send()} aria-label={t("ai.send")}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      <BookingSheet open={!!sheet} appointmentId={sheet?.id ?? null} defaults={sheet?.defaults} onOpenChange={(o) => !o && setSheet(null)} onSaved={() => setSheet(null)} />
    </div>
  );
}

const ICONS: Record<string, React.ElementType> = { client: User, vehicle: Car, appointment: CalendarDays, staff: UserCog, certificate: Gift, service: Wrench, calendar_day: CalendarDays, new_booking: CalendarPlus, page: LayoutGrid };

function ActionCard({ a, onClick }: { a: Action; onClick: () => void }) {
  const { t } = useTranslation();
  const Icon = ICONS[a.type] ?? ExternalLink;
  return (
    <button type="button" onClick={onClick}
      className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-[12px] border px-3 py-2 text-left transition-colors hover:border-accent",
        a.type === "new_booking" && "border-accent/50 bg-accent/10")}>
      <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-muted"><Icon className="h-4 w-4" /></span>
      <span className="min-w-0"><b className="block truncate text-sm">{a.label || t(`ai.act.${a.type}`)}</b>{a.sub && <small className="block truncate text-xs text-muted-foreground">{a.sub}</small>}</span>
      <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
    </button>
  );
}

function ChartView({ c }: { c: Chart }) {
  const tip = { background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12 };
  return (
    <div className="rounded-xl border bg-background/40 p-3">
      {c.title && <p className="mb-2 text-xs font-semibold">{c.title}</p>}
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          {c.type === "pie" ? (
            <PieChart><Tooltip contentStyle={tip} /><Pie data={c.data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
              {c.data.map((_, i) => <Cell key={i} fill={`hsl(var(--accent) / ${[1, 0.65, 0.42, 0.26, 0.16][i % 5]})`} />)}</Pie></PieChart>
          ) : c.type === "line" ? (
            <LineChart data={c.data}><XAxis dataKey="name" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} /><Tooltip contentStyle={tip} /><Line dataKey="value" stroke="hsl(var(--accent))" strokeWidth={2.5} dot={false} /></LineChart>
          ) : (
            <BarChart data={c.data}><XAxis dataKey="name" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} /><Tooltip contentStyle={tip} cursor={{ fill: "hsl(var(--muted) / .4)" }} /><Bar dataKey="value" fill="hsl(var(--accent))" radius={[5, 5, 2, 2]} /></BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
