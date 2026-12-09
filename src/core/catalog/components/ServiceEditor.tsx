import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown, ArrowUp, Calculator, Clock, FileText, ImagePlus, ListOrdered, Loader2, Mic, MicOff, Plus, Sparkles, Tag, Trash2, Video, Wand2, X,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Switch } from "@/shared/ui/switch";
import { supabase } from "@/shared/api/supabase/client";
import { formatMoney } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { canDictate, useDictation } from "@/shared/hooks/useDictation";
import { localized } from "../lib/i18nService";
import {
  CATEGORIES, TEMPLATES, fromTemplate, isVideo, newId, stepsToText, structureLocally, structureWithAI, templateName, uploadMedia,
  type Material, type Media, type Service, type Step,
} from "../lib/service";

interface Props { open: boolean; onOpenChange: (o: boolean) => void; service?: Service | null; onSaved: (id: number) => void }

const MINUTES = [30, 60, 90, 120, 180, 240, 360, 480];
const num = (v: string) => { const n = parseFloat(v.replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const emptyStep = (): Step => ({ id: newId(), title: "", text: "", media: [] });

/** Add or change a service: basics, dictation that turns speech into steps, steps as numbered blocks with photos and videos, materials and cost. */
export function ServiceEditor({ open, onOpenChange, service, onSaved }: Props) {
  const { t, i18n } = useTranslation();
  const editing = !!service;
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [minutes, setMinutes] = useState("");
  const [active, setActive] = useState(true);
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState<Step[]>([emptyStep()]);
  const [materials, setMaterials] = useState<{ name: string; quantity: string; cost: string }[]>([]);
  const [labor, setLabor] = useState("");
  const [overhead, setOverhead] = useState("");
  const [cover, setCover] = useState<Media[]>([]);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);

  // dictation of the whole service
  const [speech, setSpeech] = useState("");
  const [structuring, setStructuring] = useState(false);
  const [pending, setPending] = useState<{ description?: string; steps: Step[]; ai: boolean } | null>(null);
  const [micTarget, setMicTarget] = useState<string | null>(null); // "all" | "desc" | step id
  const micErr = (code: string) => toast.error(code === "unsupported" ? t("ai.noVoice") : t("ai.voiceError"));
  const dict = useDictation((text) => {
    if (micTarget === "all") setSpeech(text);
    else if (micTarget === "desc") setDescription(text);
    else if (micTarget) setSteps((xs) => xs.map((x) => (x.id === micTarget ? { ...x, text } : x)));
  }, micErr);
  const mic = (target: string, base: string) => {
    if (dict.listening && micTarget === target) { dict.stop(); return; }
    setMicTarget(target); dict.start(base);
  };
  useEffect(() => { if (!dict.listening) setMicTarget((m) => (m === "all" ? "all" : null)); }, [dict.listening]);

  const { data: stock = [] } = useQuery({
    queryKey: ["warehouse-names"], enabled: open, staleTime: 60_000,
    queryFn: async () => ((await supabase.from("warehouse_items").select("name")).data ?? []).map((x: { name: string }) => x.name),
  });

  useEffect(() => {
    if (!open) return;
    setTried(false); setSpeech(""); setPending(null); setSaving(false);
    if (service) {
      const cb = service.cost_breakdown ?? {};
      const lo = localized(service, i18n.language);
      setName(lo.name); setCategory(service.category ?? ""); setPrice(service.price != null ? String(service.price) : "");
      setMinutes(service.duration_minutes != null ? String(service.duration_minutes) : ""); setActive(service.is_active !== false);
      setDescription(lo.description ?? "");
      setSteps(lo.steps.length ? lo.steps : [emptyStep()]);
      setMaterials((service.materials ?? []).map((m) => ({ name: m.name, quantity: m.quantity ?? "", cost: String(m.total_cost ?? m.unit_cost ?? "") })));
      setLabor(cb.labor_cost ? String(cb.labor_cost) : ""); setOverhead(cb.overhead ? String(cb.overhead) : "");
      setCover(cb.media ?? []);
    } else {
      setName(""); setCategory(""); setPrice(""); setMinutes(""); setActive(true); setDescription("");
      setSteps([emptyStep()]); setMaterials([]); setLabor(""); setOverhead(""); setCover([]);
    }
  }, [open, service]);

  const matTotal = materials.reduce((a, m) => a + num(m.cost), 0);
  const cost = matTotal + num(labor) + num(overhead);
  const profit = num(price) - cost;
  const margin = num(price) ? (profit / num(price)) * 100 : 0;
  const filledSteps = steps.filter((s) => s.title.trim() || s.text.trim() || s.media.length);
  const cats = useMemo(() => Array.from(new Set([...CATEGORIES, ...(category && !CATEGORIES.includes(category as never) ? [category] : [])])), [category]);

  const applyTemplate = (key: string) => {
    const tp = TEMPLATES.find((x) => x.key === key); if (!tp) return;
    const v = fromTemplate(tp, i18n.language);
    setName(v.name); setCategory(v.category); setPrice(v.price); setMinutes(v.minutes); setDescription(v.description); setSteps(v.steps);
    setMaterials(v.materials.map((m) => ({ name: m.name, quantity: m.quantity, cost: String(m.total_cost) })));
  };

  const structure = async () => {
    const text = speech.trim(); if (!text) return;
    dict.stop(); setStructuring(true);
    const ai = await structureWithAI(text, i18n.language);
    const r = ai ?? structureLocally(text);
    setStructuring(false);
    if (ai?.name && !name.trim()) setName(ai.name);
    const newSteps = r.steps.map((x) => ({ id: newId(), title: x.title, text: x.text, media: [] }));
    if (!newSteps.length) { toast.error(t("svc.noStepsFound")); return; }
    if (!filledSteps.length) { applyPending({ description: r.description, steps: newSteps, ai: !!ai }, "replace"); return; }
    setPending({ description: r.description, steps: newSteps, ai: !!ai });
  };
  const applyPending = (p: NonNullable<typeof pending>, how: "replace" | "append") => {
    if (p.description && (!description.trim() || how === "replace")) setDescription(p.description);
    setSteps((xs) => (how === "replace" ? p.steps : [...xs.filter((s) => s.title.trim() || s.text.trim() || s.media.length), ...p.steps]));
    setPending(null);
    toast.success(t(p.ai ? "svc.structuredAI" : "svc.structuredLocal", { count: p.steps.length }));
  };

  const upd = (id: string, patch: Partial<Step>) => setSteps((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) => setSteps((xs) => { const a = [...xs]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; });
  const addFiles = async (target: string, files: FileList | null) => {
    if (!files?.length) return;
    setUploading(target);
    try {
      const out: Media[] = [];
      for (const f of Array.from(files)) {
        if (f.size > 200 * 1024 * 1024) { toast.error(t("svc.tooBig", { name: f.name })); continue; }
        out.push(await uploadMedia(f));
      }
      if (target === "cover") setCover((c) => [...c, ...out]);
      else setSteps((xs) => xs.map((x) => (x.id === target ? { ...x, media: [...x.media, ...out] } : x)));
    } catch (e) { toast.error((e as Error).message || t("svc.uploadFailed")); }
    finally { setUploading(null); }
  };

  const save = async () => {
    setTried(true);
    if (!name.trim()) { toast.error(t("svc.needName")); return; }
    setSaving(true);
    const clean = filledSteps.map((s) => ({ ...s, title: s.title.trim(), text: s.text.trim() }));
    const mats: Material[] = materials.filter((m) => m.name.trim()).map((m) => ({ name: m.name.trim(), quantity: m.quantity.trim(), unit_cost: num(m.cost), total_cost: num(m.cost) }));
    const row = {
      name: name.trim(), category: category || null, price: price ? num(price) : null, duration_minutes: minutes ? Math.round(num(minutes)) : null,
      description: description.trim() || null, is_active: active, materials: mats, step_instructions: stepsToText(clean) || null,
      // what is saved becomes the original in the current language; other translations are made again from it
      cost_breakdown: { ...(service?.cost_breakdown ?? {}), lang: i18n.language, i18n: {}, material_cost: matTotal, labor_cost: num(labor), overhead: num(overhead), total_cost: cost, profit_margin: profit, media: cover, steps: clean },
    };
    const res = editing
      ? await supabase.from("services").update(row as never).eq("id", service!.id).select("id").single()
      : await supabase.from("services").insert(row as never).select("id").single();
    setSaving(false);
    if (res.error) { toast.error(res.error.message); return; }
    toast.success(editing ? t("svc.saved") : t("svc.created"));
    onSaved((res.data as { id: number }).id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) dict.stop(); onOpenChange(o); }}>
      <DialogContent className="flex max-h-[94vh] max-w-3xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-5 py-4 text-left">
          <DialogTitle>{editing ? t("svc.editTitle") : t("svc.newTitle")}</DialogTitle>
          <DialogDescription>{editing ? service!.name : t("svc.newText")}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-5">
          {!editing && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-muted-foreground">{t("svc.startFrom")}</span>
              {TEMPLATES.map((tp) => (
                <button key={tp.key} type="button" onClick={() => applyTemplate(tp.key)} className="rounded-full border px-3 py-1 text-xs hover:border-foreground/40">{templateName(tp, i18n.language)}</button>
              ))}
            </div>
          )}

          {/* dictate everything */}
          <section className="space-y-3 rounded-2xl border border-accent/40 bg-accent/[.06] p-4">
            <div className="flex items-start gap-3">
              <button type="button" onClick={() => mic("all", speech)} disabled={!canDictate()}
                className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-full transition-all", dict.listening && micTarget === "all" ? "animate-pulse bg-destructive text-destructive-foreground" : "bg-accent text-accent-foreground hover:scale-105", !canDictate() && "opacity-40")}>
                {dict.listening && micTarget === "all" ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{dict.listening && micTarget === "all" ? t("svc.listening") : t("svc.dictateTitle")}</p>
                <p className="text-xs text-muted-foreground">{canDictate() ? t("svc.dictateText") : t("svc.dictateNo")}</p>
              </div>
            </div>
            {(
              <>
                <Textarea rows={speech ? 4 : 2} value={speech} onChange={(e) => setSpeech(e.target.value)} placeholder={t("svc.speechPh")} className="bg-background" />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="gap-1.5" onClick={structure} disabled={!speech.trim() || structuring}>
                    {structuring ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}{t("svc.structure")}
                  </Button>
                  {speech && <Button size="sm" variant="ghost" onClick={() => { dict.stop(); setSpeech(""); setPending(null); }}>{t("svc.clearSpeech")}</Button>}
                </div>
              </>
            )}
            {pending && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-background p-3 text-sm">
                <Sparkles className="h-4 w-4 text-accent" />
                <span className="mr-auto">{t("svc.foundSteps", { count: pending.steps.length })}</span>
                <Button size="sm" variant="outline" onClick={() => applyPending(pending, "append")}>{t("svc.append")}</Button>
                <Button size="sm" onClick={() => applyPending(pending, "replace")}>{t("svc.replace")}</Button>
              </div>
            )}
          </section>

          {/* basics */}
          <Block icon={Tag} title={t("svc.basics")}>
            <Field label={t("svc.name")} required bad={tried && !name.trim()}>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("svc.namePh")} className="h-11 text-base" />
            </Field>
            <div className="space-y-1.5">
              <span className="block text-xs text-muted-foreground">{t("svc.category")}</span>
              <div className="flex flex-wrap gap-1.5">
                {cats.map((c) => (
                  <button key={c} type="button" onClick={() => setCategory(category === c ? "" : c)}
                    className={cn("rounded-full border px-3 py-1.5 text-xs transition-colors", category === c ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>
                    {t(`svc.cat.${c}`, { defaultValue: c })}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid-cols-1 grid gap-2.5 sm:grid-cols-2">
              <Field label={t("svc.price")}>
                <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" className="font-mono" />
              </Field>
              <Field label={t("svc.duration")}>
                <span className="relative block">
                  <Input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/[^\d]/g, ""))} placeholder="60" className="pr-12 font-mono" />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{t("svc.min")}</span>
                </span>
              </Field>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MINUTES.map((m) => (
                <button key={m} type="button" onClick={() => setMinutes(String(m))}
                  className={cn("rounded-full border px-2.5 py-1 text-xs", minutes === String(m) ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>
                  <Clock className="mr-1 inline h-3 w-3" />{m < 60 ? `${m} ${t("svc.min")}` : `${m / 60} ${t("svc.h")}`}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2.5">
              <span><span className="block text-sm font-medium">{t("svc.online")}</span><span className="block text-xs text-muted-foreground">{t("svc.onlineHint")}</span></span>
              <Switch checked={active} onCheckedChange={setActive} />
            </label>
          </Block>

          {/* description and cover */}
          <Block icon={FileText} title={t("svc.description")}>
            <div className="relative">
              <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("svc.descPh")} className="pr-11" />
              <MicButton on={dict.listening && micTarget === "desc"} onClick={() => mic("desc", description)} />
            </div>
            <MediaRow media={cover} onRemove={(u) => setCover((c) => c.filter((m) => m.url !== u))} onAdd={(f) => addFiles("cover", f)} busy={uploading === "cover"} label={t("svc.coverAdd")} />
          </Block>

          {/* steps */}
          <section className="space-y-3 rounded-2xl border bg-card p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-muted"><ListOrdered className="h-3.5 w-3.5" /></span>
              {t("svc.steps")} <span className="font-normal text-muted-foreground">· {filledSteps.length}</span>
            </h3>
            <ol className="space-y-3">
              {steps.map((s, i) => (
                <li key={s.id} className="relative rounded-2xl border bg-background p-3.5 pl-14">
                  <span className="absolute left-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-full bg-foreground text-sm font-bold text-background">{i + 1}</span>
                  {i < steps.length - 1 && <span className="absolute bottom-[-14px] left-[29px] top-12 w-px bg-border" />}
                  <div className="flex items-start gap-1.5">
                    <Input value={s.title} onChange={(e) => upd(s.id, { title: e.target.value })} placeholder={t("svc.stepTitlePh")} className="h-9 font-medium" />
                    <div className="flex shrink-0">
                      <IconBtn title={t("svc.up")} onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="h-4 w-4" /></IconBtn>
                      <IconBtn title={t("svc.down")} onClick={() => move(i, 1)} disabled={i === steps.length - 1}><ArrowDown className="h-4 w-4" /></IconBtn>
                      <IconBtn title={t("svc.removeStep")} onClick={() => setSteps((xs) => (xs.length > 1 ? xs.filter((x) => x.id !== s.id) : [emptyStep()]))}><Trash2 className="h-4 w-4" /></IconBtn>
                    </div>
                  </div>
                  <div className="relative mt-2">
                    <Textarea rows={2} value={s.text} onChange={(e) => upd(s.id, { text: e.target.value })} placeholder={t("svc.stepTextPh")} className="pr-11" />
                    <MicButton on={dict.listening && micTarget === s.id} onClick={() => mic(s.id, s.text)} />
                  </div>
                  <div className="mt-2">
                    <MediaRow media={s.media} onRemove={(u) => upd(s.id, { media: s.media.filter((m) => m.url !== u) })} onAdd={(f) => addFiles(s.id, f)} busy={uploading === s.id} label={t("svc.mediaAdd")} />
                  </div>
                </li>
              ))}
            </ol>
            <Button variant="outline" className="w-full gap-1.5 border-dashed" onClick={() => setSteps((xs) => [...xs, emptyStep()])}><Plus className="h-4 w-4" />{t("svc.addStep")}</Button>
          </section>

          {/* materials and cost */}
          <Block icon={Calculator} title={t("svc.costTitle")}>
            <div className="space-y-2">
              {materials.map((m, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_88px_96px_32px] gap-1.5">
                  <Input list="svc-stock" value={m.name} onChange={(e) => setMaterials((xs) => xs.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} placeholder={t("svc.matName")} />
                  <Input value={m.quantity} onChange={(e) => setMaterials((xs) => xs.map((x, k) => (k === i ? { ...x, quantity: e.target.value } : x)))} placeholder={t("svc.matQty")} />
                  <Input inputMode="decimal" value={m.cost} onChange={(e) => setMaterials((xs) => xs.map((x, k) => (k === i ? { ...x, cost: e.target.value.replace(/[^\d.,]/g, "") } : x)))} placeholder={t("svc.matCost")} className="font-mono" />
                  <IconBtn title={t("svc.removeMat")} onClick={() => setMaterials((xs) => xs.filter((_, k) => k !== i))}><X className="h-4 w-4" /></IconBtn>
                </div>
              ))}
              <datalist id="svc-stock">{stock.map((n) => <option key={n} value={n} />)}</datalist>
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setMaterials((xs) => [...xs, { name: "", quantity: "", cost: "" }])}><Plus className="h-4 w-4" />{t("svc.addMat")}</Button>
            </div>
            <div className="grid-cols-1 grid gap-2.5 sm:grid-cols-2">
              <Field label={t("svc.labor")}><Input inputMode="decimal" value={labor} onChange={(e) => setLabor(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" className="font-mono" /></Field>
              <Field label={t("svc.overhead")}><Input inputMode="decimal" value={overhead} onChange={(e) => setOverhead(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" className="font-mono" /></Field>
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-3 text-center">
              <Sum label={t("svc.cost")} value={formatMoney(cost)} />
              <Sum label={t("svc.profit")} value={formatMoney(profit)} tone={profit >= 0 ? "good" : "bad"} />
              <Sum label={t("svc.margin")} value={num(price) ? `${margin.toFixed(0)}%` : "—"} tone={margin >= 50 ? "good" : margin < 0 ? "bad" : undefined} />
            </div>
          </Block>
        </div>

        <div className="flex justify-end gap-2 border-t px-5 py-3.5">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={save} disabled={saving || !!uploading}>{saving ? t("sf.saving") : editing ? t("sf.save") : t("svc.create")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MediaRow({ media, onRemove, onAdd, busy, label }: { media: Media[]; onRemove: (url: string) => void; onAdd: (f: FileList | null) => void; busy: boolean; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap gap-2">
      {media.map((m) => (
        <div key={m.url} className="group relative h-20 w-28 overflow-hidden rounded-[10px] border bg-muted">
          {isVideo(m) ? <video src={m.url} className="h-full w-full object-cover" muted playsInline preload="metadata" /> : <img src={m.url} alt="" className="h-full w-full object-cover" loading="lazy" />}
          {isVideo(m) && <span className="absolute bottom-1 left-1 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-white"><Video className="h-3 w-3" /></span>}
          <button type="button" onClick={() => onRemove(m.url)} className="absolute right-1 top-1 hidden h-6 w-6 place-items-center rounded-full bg-black/70 text-white group-hover:grid"><X className="h-3.5 w-3.5" /></button>
        </div>
      ))}
      <button type="button" onClick={() => ref.current?.click()} disabled={busy}
        className="grid h-20 w-28 place-items-center rounded-[10px] border border-dashed text-muted-foreground hover:border-foreground/40 hover:text-foreground">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <span className="grid place-items-center gap-1 px-1 text-center text-[11px] leading-tight"><ImagePlus className="h-5 w-5" />{label}</span>}
      </button>
      <input ref={ref} type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => { onAdd(e.target.files); e.target.value = ""; }} />
    </div>
  );
}

function MicButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  if (!canDictate()) return null;
  return (
    <button type="button" onClick={onClick}
      className={cn("absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full transition-colors", on ? "animate-pulse bg-destructive text-destructive-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
      {on ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
    </button>
  );
}

function IconBtn({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className="grid h-9 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30">{children}</button>;
}

function Sum({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn("font-mono text-sm font-semibold", tone === "good" && "text-emerald-500", tone === "bad" && "text-destructive")}>{value}</p>
    </div>
  );
}

function Block({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><span className="grid h-7 w-7 place-items-center rounded-lg bg-muted"><Icon className="h-3.5 w-3.5" /></span>{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, required, bad, children }: { label: React.ReactNode; required?: boolean; bad?: boolean; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className={cn("block text-xs text-muted-foreground", bad && "text-destructive")}>{label}{required && " *"}</span>
      <span className={cn("block", bad && "[&_input]:border-destructive")}>{children}</span>
    </label>
  );
}
