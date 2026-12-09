import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen, CalendarPlus, Clock, Copy, Languages, Download, Eye, EyeOff, FileDown, Film, ListOrdered, Loader2, MoreHorizontal, Package, Pencil, Play, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { Button } from "@/shared/ui/button";
import { supabase } from "@/shared/api/supabase/client";
import { useMembership } from "@/shared/api/organization";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { CountUp } from "@/shared/ui/count-up";
import { BookingSheet } from "@/modules/appointments/components/BookingSheet";
import { Plate } from "@/modules/appointments/components/BookingCard";
import { costOf, coverOf, isVideo, type Media, type Service } from "../lib/service";
import { applyLibrary, localized, translateService } from "../lib/i18nService";
import { libraryFor } from "../lib/library";
import { servicePdf, serviceVideo, videoSupported, type ExportLabels } from "../lib/serviceExport";

interface UseRow { id: number; start_time: string; status: string; price: number | null; clients: { name: string } | null; vehicles: { brand: string; model: string; license_plate: string | null } | null }
interface Props { service: Service | null; open: boolean; onOpenChange: (o: boolean) => void; onEdit: () => void; onChanged: () => void; onDuplicated: (id: number) => void }

/** One service as a card: price, time, cost and margin, every step with its photos and videos, materials, upcoming bookings; PDF and video for the team. */
export function ServiceView({ service, open, onOpenChange, onEdit, onChanged, onDuplicated }: Props) {
  const { t, i18n } = useTranslation();
  const { data: me } = useMembership();
  const [translating, setTranslating] = useState<"idle" | "busy" | "failed">("idle");
  const [libBusy, setLibBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [viewer, setViewer] = useState<Media | null>(null);
  const [booking, setBooking] = useState<{ id?: number | null } | null>(null);

  const id = service?.id;
  const { data: use } = useQuery({
    queryKey: ["service-use", id], enabled: open && !!id,
    queryFn: async () => {
      const { data } = await supabase.from("appointments")
        .select("id, start_time, status, price, clients(name), vehicles(brand, model, license_plate)")
        .eq("service_id", id!).order("start_time", { ascending: false }).limit(400);
      const rows = (data ?? []) as unknown as UseRow[];
      const now = Date.now(), since = now - 90 * 864e5;
      const done = rows.filter((r) => r.status === "completed");
      return {
        upcoming: rows.filter((r) => r.start_time && new Date(r.start_time).getTime() > now && !["canceled", "cancelled", "no_show"].includes(r.status)).reverse().slice(0, 4),
        done90: done.filter((r) => new Date(r.start_time).getTime() > since).length,
        total: done.length,
        revenue: done.reduce((a, r) => a + Number(r.price ?? 0), 0),
      };
    },
  });

  // shown in another language than it was written in and not translated yet: ask the assistant once
  useEffect(() => {
    if (!open || !service || translating !== "idle") return;
    if (!localized(service, i18n.language).missing) return;
    setTranslating("busy");
    translateService(service, i18n.language).then((ok) => { setTranslating(ok ? "idle" : "failed"); if (ok) onChanged(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, service?.id, i18n.language]);
  useEffect(() => { setTranslating("idle"); }, [service?.id, i18n.language]);

  if (!service) return null;
  const lo = localized(service, i18n.language);
  const steps = lo.steps;
  const lib = libraryFor(service.name);
  const libTodo = lib && (service.cost_breakdown as { library?: string } | null)?.library !== lib.key;
  const c = costOf(service);
  const cover = coverOf(service);
  const active = service.is_active !== false;
  const fmt = (iso: string) => new Date(iso).toLocaleString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const labels = (): ExportLabels => ({
    instruction: t("svc.x.instruction"), steps: t("svc.x.steps"), minutes: t("svc.min"), materials: t("svc.materials"), done: t("svc.x.done"),
    video: t("svc.x.video"), scan: t("svc.x.scan"), doneBy: t("svc.x.doneBy"), date: t("svc.x.date"), checkedBy: t("svc.x.checkedBy"),
    page: t("svc.x.page"), stepOf: t("svc.x.stepOf"), noSteps: t("svc.noSteps"),
  });
  const input = () => ({ name: lo.name, category: service.category ? t(`svc.cat.${service.category}`, { defaultValue: service.category }) : null, minutes: service.duration_minutes, description: lo.description, steps, materials: service.materials ?? [], studio: me?.org.name ?? "" });

  const pdf = async () => {
    setPdfBusy(true);
    try { await servicePdf(input(), labels()); toast.success(t("svc.pdfDone")); }
    catch (e) { console.error(e); toast.error(t("svc.pdfFailed")); }
    finally { setPdfBusy(false); }
  };

  const run = async (q: PromiseLike<{ error: unknown }>, ok: string, close = false) => {
    const { error } = await q;
    if (error) { toast.error((error as { message?: string }).message ?? "Error"); return; }
    toast.success(ok); onChanged(); if (close) onOpenChange(false);
  };
  const duplicate = async () => {
    const { id: _id, created_at: _c, ...rest } = service;
    const { data, error } = await supabase.from("services").insert({ ...rest, name: `${service.name} (${t("svc.copy")})` } as never).select("id").single();
    if (error) { toast.error(error.message); return; }
    toast.success(t("svc.duplicated")); onChanged(); onDuplicated((data as { id: number }).id);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[94vh] max-w-3xl flex-col gap-0 overflow-hidden p-0 [&>button.absolute]:z-20 [&>button.absolute]:rounded-full [&>button.absolute]:bg-background/80 [&>button.absolute]:p-1">
          <div className="min-h-0 flex-1 overflow-y-auto">
            {/* header */}
            <div className={cn("relative flex min-h-[170px] flex-col justify-end overflow-hidden p-5 pt-10", cover ? "min-h-[240px] text-white" : "border-b bg-muted/40")}>
              {cover && <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              {cover && <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />}
              <DialogHeader className="relative space-y-2 text-left">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {service.category && <span className={cn("rounded-full px-2.5 py-1 font-medium", cover ? "bg-white/15 backdrop-blur" : "bg-background border")}>{t(`svc.cat.${service.category}`, { defaultValue: service.category })}</span>}
                  {!active && <span className="rounded-full bg-amber-500/90 px-2.5 py-1 font-medium text-black">{t("svc.hiddenBadge")}</span>}
                </div>
                <DialogTitle className="text-2xl font-bold leading-tight sm:text-3xl">{lo.name}</DialogTitle>
                <DialogDescription className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-sm", cover && "text-white/80")}>
                  <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" />{service.duration_minutes ?? 0} {t("svc.min")}</span>
                  <span className="inline-flex items-center gap-1.5"><ListOrdered className="h-4 w-4" />{t("svc.stepsCount", { count: steps.length })}</span>
                </DialogDescription>
              </DialogHeader>
            </div>

            {/* actions */}
            <div className="sticky top-0 z-10 flex flex-wrap gap-2 border-b bg-background/95 py-3 pl-5 pr-14 backdrop-blur">
              <Button size="sm" className="gap-1.5" onClick={onEdit}><Pencil className="h-4 w-4" />{t("svc.edit")}</Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={pdf} disabled={pdfBusy}>{pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}{t("svc.pdf")}</Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setVideoOpen(true)}><Film className="h-4 w-4" />{t("svc.video")}</Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setBooking({})}><CalendarPlus className="h-4 w-4" />{t("svc.book")}</Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="ml-auto h-9 w-9 p-0"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => run(supabase.from("services").update({ is_active: !active } as never).eq("id", service.id), active ? t("svc.hiddenDone") : t("svc.shownDone"))}>
                    {active ? <EyeOff className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}{active ? t("svc.hide") : t("svc.show")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={duplicate}><Copy className="mr-2 h-4 w-4" />{t("svc.duplicate")}</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setConfirm(true)}><Trash2 className="mr-2 h-4 w-4" />{t("svc.delete")}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="space-y-5 p-5">
              {/* numbers */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <Kpi label={t("svc.price")} value={<CountUp value={Number(service.price ?? 0)} format={(n) => formatMoney(n, undefined, 0)} />} strong />
                <Kpi label={t("svc.cost")} value={<CountUp value={c.total} format={(n) => formatMoney(n, undefined, 0)} />} />
                <Kpi label={t("svc.margin")} value={service.price && c.total > 0 ? <CountUp value={c.margin} format={(n) => `${Math.round(n)}%`} /> : "—"} tone={c.margin >= 50 ? "good" : c.margin < 0 ? "bad" : undefined} />
                <Kpi label={t("svc.done90")} value={<CountUp value={use?.done90 ?? 0} />} sub={use ? t("svc.totalDone", { count: use.total, money: formatMoney(use.revenue, undefined, 0) }) : undefined} />
              </div>

              {libTodo && (
                <div className="space-y-3 rounded-2xl border border-accent/45 bg-accent/[.07] p-3.5">
                  <div className="flex items-start gap-2.5">
                    <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                    <p className="min-w-0 flex-1 text-sm leading-snug">{t("svc.lib.one", { count: lib!.steps.length })}</p>
                  </div>
                  <Button size="sm" className="w-full gap-1.5" disabled={libBusy} onClick={async () => { setLibBusy(true); try { await applyLibrary(service, lib!); toast.success(t("svc.lib.done", { count: 1 })); onChanged(); } catch (e) { toast.error((e as Error).message); } finally { setLibBusy(false); } }}>
                    {libBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}{t("svc.lib.applyOne")}
                  </Button>
                </div>
              )}
              {lo.missing && (
                <p className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  {translating === "busy" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
                  {translating === "busy" ? t("svc.tr.busy") : t("svc.tr.off")}
                </p>
              )}
              {lo.description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{lo.description}</p>}

              {/* steps */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t("svc.steps")}</h3>
                {steps.length === 0 && (
                  <button type="button" onClick={onEdit} className="w-full rounded-2xl border border-dashed p-6 text-sm text-muted-foreground hover:border-foreground/40">{t("svc.noStepsAdd")}</button>
                )}
                <ol className="space-y-0">
                  {steps.map((s, i) => (
                    <li key={s.id} className="relative pb-5 pl-12 last:pb-0">
                      <span className="absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full bg-foreground text-sm font-bold text-background">{i + 1}</span>
                      {i < steps.length - 1 && <span className="absolute bottom-0 left-4 top-9 w-px bg-border" />}
                      <p className="pt-1 font-semibold leading-snug">{s.title || "—"}</p>
                      {s.text && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{s.text}</p>}
                      {s.media.length > 0 && (
                        <div className={cn("mt-2.5 grid gap-2", s.media.length === 1 ? "grid-cols-1 sm:max-w-md" : "grid-cols-2 sm:grid-cols-3")}>
                          {s.media.map((m) => (
                            <button key={m.url} type="button" onClick={() => setViewer(m)} className="group relative aspect-video overflow-hidden rounded-xl border bg-muted">
                              {isVideo(m) ? <video src={m.url} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={m.url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]" />}
                              {isVideo(m) && <span className="absolute inset-0 grid place-items-center"><span className="grid h-10 w-10 place-items-center rounded-full bg-black/60 text-white"><Play className="h-4 w-4 fill-current" /></span></span>}
                              {m.name.startsWith("Photo:") && <span className="absolute bottom-1 right-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[9px] text-white/80">{m.name.replace(/^Photo:\s*/, "")}</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              </section>

              {/* materials */}
              {(service.materials?.length ?? 0) > 0 && (
                <section className="space-y-2 rounded-2xl border p-4">
                  <h3 className="flex items-center gap-2 text-sm font-semibold"><Package className="h-4 w-4" />{t("svc.materials")}</h3>
                  <div className="divide-y text-sm">
                    {service.materials!.map((m, i) => (
                      <div key={i} className="flex items-center gap-3 py-2">
                        <span className="min-w-0 flex-1 truncate">{m.name}</span>
                        <span className="text-muted-foreground">{m.quantity}</span>
                        <span className="w-20 text-right font-mono">{formatMoney(Number(m.total_cost ?? 0))}</span>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-t pt-3 text-center text-xs">
                    <span><span className="block text-muted-foreground">{t("svc.matShort")}</span><b className="font-mono">{formatMoney(c.materials, undefined, 0)}</b></span>
                    <span><span className="block text-muted-foreground">{t("svc.labor")}</span><b className="font-mono">{formatMoney(c.labor, undefined, 0)}</b></span>
                    <span><span className="block text-muted-foreground">{t("svc.overhead")}</span><b className="font-mono">{formatMoney(c.overhead, undefined, 0)}</b></span>
                  </div>
                </section>
              )}

              {/* upcoming bookings */}
              {(use?.upcoming.length ?? 0) > 0 && (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t("svc.upcoming")}</h3>
                  {use!.upcoming.map((a) => (
                    <button key={a.id} type="button" onClick={() => setBooking({ id: a.id })}
                      className="flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors hover:border-foreground/30 hover:bg-muted/40">
                      <span className="w-36 shrink-0 font-medium">{fmt(a.start_time)}</span>
                      <span className="min-w-0 flex-1 truncate">{a.clients?.name ?? "—"} · {a.vehicles ? `${a.vehicles.brand} ${a.vehicles.model}` : ""}</span>
                      {a.vehicles?.license_plate && <Plate>{a.vehicles.license_plate}</Plate>}
                    </button>
                  ))}
                </section>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* photo / video viewer */}
      <Dialog open={!!viewer} onOpenChange={(o) => !o && setViewer(null)}>
        <DialogContent className="max-w-4xl border-0 bg-black p-0">
          <DialogTitle className="sr-only">{lo.name}</DialogTitle>
          {viewer && (isVideo(viewer)
            ? <video src={viewer.url} controls autoPlay playsInline className="max-h-[85vh] w-full" />
            : <img src={viewer.url} alt="" className="max-h-[85vh] w-full object-contain" />)}
        </DialogContent>
      </Dialog>

      <VideoExport open={videoOpen} onOpenChange={setVideoOpen} input={input} labels={labels} name={lo.name} />

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("svc.deleteQ", { name: service.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t("svc.deleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => run(supabase.from("services").delete().eq("id", service.id), t("svc.deleted"), true)}>{t("svc.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {booking && <BookingSheet open onOpenChange={(o) => !o && setBooking(null)} appointmentId={booking.id ?? null} defaults={booking.id ? undefined : { serviceId: service.id }} onSaved={() => { setBooking(null); onChanged(); }} />}
    </>
  );
}

function Kpi({ label, value, sub, strong, tone }: { label: string; value: React.ReactNode; sub?: string; strong?: boolean; tone?: "good" | "bad" }) {
  return (
    <div className={cn("rounded-2xl border p-3.5", strong && "border-accent/50 bg-accent/[.06]")}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 font-mono text-xl font-bold", tone === "good" && "text-emerald-500", tone === "bad" && "text-destructive")}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Records the steps as a video in the browser and offers it to download. */
function VideoExport({ open, onOpenChange, input, labels, name }: { open: boolean; onOpenChange: (o: boolean) => void; input: () => Parameters<typeof serviceVideo>[0]; labels: () => ExportLabels; name: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [file, setFile] = useState<{ url: string; ext: string } | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) return;
    abort.current?.abort(); setState("idle"); setProgress(0);
    setFile((f) => { if (f) URL.revokeObjectURL(f.url); return null; });
  }, [open]);

  const start = async () => {
    const ctl = new AbortController(); abort.current = ctl;
    setState("busy"); setProgress(0);
    try {
      const r = await serviceVideo(input(), labels(), setProgress, ctl.signal);
      setFile({ url: URL.createObjectURL(r.blob), ext: r.ext }); setState("done");
    } catch (e) {
      if ((e as Error).name !== "AbortError") { console.error(e); setState("error"); } else setState("idle");
    }
  };
  const fileName = `${name.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "") || "service"}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Film className="h-5 w-5" />{t("svc.videoTitle")}</DialogTitle>
          <DialogDescription>{t("svc.videoText")}</DialogDescription>
        </DialogHeader>
        {!videoSupported() ? <p className="rounded-xl bg-muted p-3 text-sm">{t("svc.videoNo")}</p> : (
          <div className="space-y-4">
            {state === "done" && file ? (
              <>
                <video src={file.url} controls playsInline className="aspect-video w-full rounded-xl bg-black" />
                <div className="flex flex-wrap gap-2">
                  <Button asChild className="gap-1.5"><a href={file.url} download={`${fileName}.${file.ext}`}><Download className="h-4 w-4" />{t("svc.videoDownload", { ext: file.ext.toUpperCase() })}</a></Button>
                  <Button variant="outline" onClick={start}>{t("svc.videoAgain")}</Button>
                </div>
              </>
            ) : state === "busy" ? (
              <div className="space-y-3">
                <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
                <p className="text-sm text-muted-foreground">{t("svc.videoBusy", { p: Math.round(progress * 100) })}</p>
                <Button variant="outline" className="gap-1.5" onClick={() => abort.current?.abort()}><X className="h-4 w-4" />{t("common.cancel")}</Button>
              </div>
            ) : (
              <div className="space-y-3">
                {state === "error" && <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{t("svc.videoFailed")}</p>}
                <Button className="gap-1.5" onClick={start}><Film className="h-4 w-4" />{t("svc.videoStart")}</Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
