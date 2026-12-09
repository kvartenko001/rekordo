import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, EyeOff, ListOrdered, Plus, Search, Sparkles, Video, Wrench } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { supabase } from "@/shared/api/supabase/client";
import { formatMoney } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { CATEGORIES, costOf, coverOf, isVideo, stepsOf, type Service } from "../lib/service";
import { applyLibrary, localized } from "../lib/i18nService";
import { libraryFor } from "../lib/library";
import { toast } from "sonner";
import { BookOpen, Loader2 } from "lucide-react";
import { ServiceEditor } from "../components/ServiceEditor";
import { ServiceView } from "../components/ServiceView";

export type { Service } from "../lib/service";

/** Services as cards: photo, time, price, margin, steps and how often it was done; open one for its steps, PDF and video. */
export default function ServicesPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [openId, setOpenId] = useState<number | null>(null);
  const [editor, setEditor] = useState<{ service: Service | null } | null>(null);

  const list = useQuery({
    queryKey: ["services-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase.from("services").select("*").order("name");
      if (error) throw error;
      return (data ?? []) as unknown as Service[];
    },
  });
  const usage = useQuery({
    queryKey: ["services-usage"],
    queryFn: async () => {
      const since = new Date(Date.now() - 90 * 864e5).toISOString();
      const { data } = await supabase.from("appointments").select("service_id, status, start_time").gte("start_time", since);
      const m = new Map<number, number>();
      for (const a of (data ?? []) as { service_id: number | null; status: string | null }[]) if (a.service_id && a.status === "completed") m.set(a.service_id, (m.get(a.service_id) ?? 0) + 1);
      return m;
    },
  });

  const services = useMemo(() => list.data ?? [], [list.data]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["services-catalog"] }); qc.invalidateQueries({ queryKey: ["service-use"] }); };

  // other screens and the assistant open a service with ?open=<id>
  useEffect(() => {
    const id = Number(params.get("open"));
    if (!id || !services.length) return;
    if (services.some((s) => s.id === id)) setOpenId(id);
    setParams({}, { replace: true });
  }, [params, services, setParams]);

  const cats = useMemo(() => {
    const used = new Set(services.map((s) => s.category).filter(Boolean) as string[]);
    return ["all", ...CATEGORIES.filter((c) => used.has(c)), ...Array.from(used).filter((c) => !CATEGORIES.includes(c as never))];
  }, [services]);

  const shown = services.filter((s) => {
    const lo = localized(s, i18n.language);
    const text = `${s.name} ${lo.name} ${lo.description ?? ""} ${s.description ?? ""} ${s.category ?? ""} ${lo.steps.map((x) => `${x.title} ${x.text}`).join(" ")}`.toLowerCase();
    return (cat === "all" || s.category === cat) && (!q.trim() || text.includes(q.trim().toLowerCase()));
  });
  const opened = services.find((s) => s.id === openId) ?? null;
  // services that have a ready step-by-step procedure in the Rekordo library and don't use it yet
  const libraryTodo = services.map((s) => ({ s, e: libraryFor(s.name) })).filter((x) => x.e && (x.s.cost_breakdown as { library?: string } | null)?.library !== x.e.key) as { s: Service; e: NonNullable<ReturnType<typeof libraryFor>> }[];
  const [libBusy, setLibBusy] = useState(false);
  const applyAll = async () => {
    setLibBusy(true);
    try { for (const x of libraryTodo) await applyLibrary(x.s, x.e); toast.success(t("svc.lib.done", { count: libraryTodo.length })); refresh(); }
    catch (e) { toast.error((e as Error).message); }
    finally { setLibBusy(false); }
  };
  const withSteps = services.filter((s) => stepsOf(s).length > 0).length;
  const avgMargin = (() => { const xs = services.filter((s) => s.price && costOf(s).total > 0).map((s) => costOf(s).margin); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; })();

  return (
    <div className="container mx-auto space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t("pages.services.title")}</h1>
          <p className="text-muted-foreground">{t("svc.pageSub", { count: services.length, steps: withSteps, margin: Math.round(avgMargin) })}</p>
        </div>
        <Button className="rk-fab w-full gap-2 sm:w-auto" onClick={() => setEditor({ service: null })}><Plus className="h-4 w-4" />{t("svc.add")}</Button>
      </div>

      {libraryTodo.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-[18px] border border-accent/45 bg-accent/[.07] p-3 sm:p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><BookOpen className="h-5 w-5" /></span>
          <div className="min-w-[12rem] flex-1">
            <p className="font-semibold">{t("svc.lib.title", { count: libraryTodo.length })}</p>
            <p className="hidden text-sm text-muted-foreground sm:block">{libraryTodo.map((x) => localized(x.s, i18n.language).name).join(" · ")} — {t("svc.lib.text")}</p>
          </div>
          <Button className="w-full gap-1.5 sm:w-auto" disabled={libBusy} onClick={applyAll}>{libBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}{t("svc.lib.apply")}</Button>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("svc.search")} className="pl-9" />
        </div>
        <div className="rk-chips flex flex-wrap gap-1.5">
          {cats.map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)}
              className={cn("rounded-full border px-3 py-1.5 text-xs transition-colors", cat === c ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>
              {c === "all" ? t("svc.allCats") : t(`svc.cat.${c}`, { defaultValue: c })}
            </button>
          ))}
        </div>
      </div>

      {list.isLoading ? (
        <div className="grid-cols-1 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-72 animate-pulse rounded-[22px] bg-muted" />)}</div>
      ) : shown.length === 0 ? (
        <div className="grid place-items-center gap-3 rounded-[22px] border border-dashed p-12 text-center">
          <Wrench className="h-8 w-8 text-muted-foreground" />
          <p className="font-medium">{services.length ? t("svc.nothingFound") : t("svc.empty")}</p>
          {!services.length && <Button className="gap-2" onClick={() => setEditor({ service: null })}><Sparkles className="h-4 w-4" />{t("svc.emptyCta")}</Button>}
        </div>
      ) : (
        <div className="grid-cols-1 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((s) => <Tile key={s.id} s={s} done={usage.data?.get(s.id) ?? 0} onClick={() => setOpenId(s.id)} />)}
        </div>
      )}

      <ServiceView service={opened} open={!!opened} onOpenChange={(o) => !o && setOpenId(null)} onChanged={refresh}
        onEdit={() => setEditor({ service: opened })} onDuplicated={(id) => setOpenId(id)} />
      <ServiceEditor open={!!editor} onOpenChange={(o) => !o && setEditor(null)} service={editor?.service ?? null}
        onSaved={(id) => { refresh(); setOpenId(id); }} />
    </div>
  );
}

function Tile({ s, done, onClick }: { s: Service; done: number; onClick: () => void }) {
  const { t, i18n } = useTranslation();
  const lo = localized(s, i18n.language);
  const steps = lo.steps;
  const cover = coverOf(s);
  const videos = steps.reduce((a, x) => a + x.media.filter(isVideo).length, 0);
  const c = costOf(s);
  const hidden = s.is_active === false;
  return (
    <button type="button" onClick={onClick}
      className={cn("group flex flex-col overflow-hidden rounded-[22px] border bg-card text-left transition-all hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-xl", hidden && "opacity-70")}>
      <div className="relative aspect-[2/1] overflow-hidden bg-muted sm:aspect-[16/9]">
        {cover
          ? <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
          : <div className="grid h-full w-full place-items-center bg-gradient-to-br from-muted to-muted/40"><span className="font-mono text-5xl font-bold text-foreground/10">{lo.name.slice(0, 2).toUpperCase()}</span></div>}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {s.category && <span className="rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">{t(`svc.cat.${s.category}`, { defaultValue: s.category })}</span>}
          {hidden && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/90 px-2 py-1 text-[11px] font-medium text-black"><EyeOff className="h-3 w-3" />{t("svc.hiddenBadge")}</span>}
        </div>
        <span className="absolute bottom-3 right-3 rounded-full bg-background/95 px-3 py-1 font-mono text-sm font-bold">{s.price != null ? formatMoney(Number(s.price), undefined, 0) : "—"}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3 sm:gap-3 sm:p-4">
        <div>
          <p className="line-clamp-1 font-semibold leading-snug sm:line-clamp-2">{lo.name}</p>
          {lo.description && <p className="mt-0.5 line-clamp-1 text-[13px] text-muted-foreground sm:mt-1 sm:line-clamp-2 sm:text-sm">{lo.description}</p>}
        </div>
        <div className="mt-auto flex flex-nowrap gap-1.5 overflow-x-auto text-xs [scrollbar-width:none] sm:flex-wrap [&>*]:shrink-0">
          <Chip><Clock className="h-3 w-3" />{s.duration_minutes ?? 0} {t("svc.min")}</Chip>
          <Chip className={steps.length ? "" : "text-amber-600 dark:text-amber-400"}><ListOrdered className="h-3 w-3" />{steps.length ? t("svc.stepsCount", { count: steps.length }) : t("svc.noStepsShort")}</Chip>
          {videos > 0 && <Chip><Video className="h-3 w-3" />{videos}</Chip>}
          {s.price && c.total > 0 ? <Chip className={c.margin >= 50 ? "text-emerald-600 dark:text-emerald-400" : c.margin < 0 ? "text-destructive" : ""}>{t("svc.marginShort", { p: Math.round(c.margin) })}</Chip> : null}
          <Chip>{t("svc.done90Short", { count: done })}</Chip>
        </div>
      </div>
    </button>
  );
}

const Chip = ({ children, className }: { children: React.ReactNode; className?: string }) =>
  <span className={cn("inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1", className)}>{children}</span>;
