import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Car, ChevronLeft, ChevronRight, Edit, Shield, Droplets, Bell, Phone, MessageCircle, CalendarPlus, ExternalLink, ChevronRight as Go, Gauge, Mail, MessageSquare, Smartphone } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/shared/ui/dialog";
import { DeleteRecord } from "@/shared/components/DeleteRecord";
import { Button } from "@/shared/ui/button";
import { supabase } from "@/shared/api/supabase/client";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { RemindButton } from "@/modules/chats/components/RemindButton";
import { cn } from "@/shared/lib/utils";
import { Plate } from "@/modules/appointments/components/BookingCard";
import { CountUp, useAppeared } from "@/shared/ui/count-up";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { BookingSheet } from "@/modules/appointments/components/BookingSheet";
import { protectionOf, type CarRow } from "@/modules/vehicles/components/VehicleCard";

interface Vehicle extends CarRow { vin: string | null; fuel_type: string | null; transmission: string | null; notes: string | null; created_at: string; custom_fields: { mileage_log?: { at: string; km: number }[] } | null }
interface Owner { id: number; name: string; phone: string | null; email: string | null }
export interface Visit {
  id: number; start_time: string | null; service_type: string | null; actual_cost: number | null; price: number | null; estimated_cost: number | null;
  status: string | null; car_protection: string | null; payment_method: string | null; custom_fields: { odometer?: number | null } | null;
  services: { name: string } | null;
  appointment_staff: { staff_id: number; staff: { name: string } | null }[] | null;
  payments: { amount: number | null; payment_method: string | null; payment_date: string | null }[] | null;
}

interface VehicleDetailDialogProps {
  vehicleId: number | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (vehicleId: number) => void;
}

const fmt = (iso: string | Date, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => new Date(iso).toLocaleDateString(currentLocaleTag(), o);
const cost = (v: Visit) => Number(v.actual_cost ?? v.price ?? v.estimated_cost ?? 0);
const CLOSED = ["canceled", "cancelled", "no_show"];
const SHADES = [1, 0.66, 0.44, 0.28, 0.18];

/** One car, laid out like the car card on the Rekordo website. Every visit opens the booking with everything on it. */
export function VehicleDetailDialog({ vehicleId, isOpen, onClose, onEdit }: VehicleDetailDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [car, setCar] = useState<Vehicle | null>(null);
  const [owner, setOwner] = useState<Owner | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [photo, setPhoto] = useState(0);
  const [openVisit, setOpenVisit] = useState<number | null>(null);
  const [newBooking, setNewBooking] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!vehicleId || !isOpen) return;
    setPhoto(0);
    (async () => {
      const { data: v } = await supabase.from("vehicles").select("*").eq("id", vehicleId).maybeSingle();
      setCar(v as unknown as Vehicle);
      const [{ data: o }, { data: a }] = await Promise.all([
        v?.owner_id ? supabase.from("clients").select("id, name, phone, email").eq("id", v.owner_id).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from("appointments")
          .select("id, start_time, service_type, actual_cost, price, estimated_cost, status, car_protection, payment_method, custom_fields, services(name), appointment_staff(staff_id, staff(name)), payments(amount, payment_method, payment_date)")
          .eq("vehicle_id", vehicleId).order("start_time", { ascending: false }),
      ]);
      setOwner(o as Owner | null);
      setVisits((a ?? []) as unknown as Visit[]);
    })();
  }, [vehicleId, isOpen, reload]);

  const now = Date.now();
  const shown = useAppeared(`${car?.id}-${visits.length}`);
  const photos = car?.photos ?? [];
  const done = visits.filter((v) => v.status === "completed");
  const spent = done.reduce((a, v) => a + cost(v), 0);
  const upcoming = visits.filter((v) => v.start_time && new Date(v.start_time).getTime() > now && !CLOSED.includes(v.status ?? "")).reverse();
  const prot = car ? protectionOf(car, visits) : null;

  // Mileage: odometer readings from check-ins, oldest first, plus the car's current figure.
  const odo = useMemo(() => {
    const pts = [
      ...visits.filter((v) => v.start_time && v.custom_fields?.odometer).map((v) => ({ at: new Date(v.start_time!), km: Number(v.custom_fields!.odometer) })),
      ...(car?.custom_fields?.mileage_log ?? []).filter((x) => x.km).map((x) => ({ at: new Date(x.at), km: Number(x.km) })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime() || a.km - b.km)
      .filter((p, i, a) => i === 0 || p.km >= a[i - 1].km);
    if (car?.mileage && (!pts.length || car.mileage > pts[pts.length - 1].km)) pts.push({ at: new Date(), km: car.mileage });
    return pts;
  }, [visits, car]);
  const kmNow = odo.length ? odo[odo.length - 1].km : car?.mileage ?? null;

  // What was done, by service.
  const by = Object.entries(done.reduce<Record<string, number>>((a, v) => { const k = v.services?.name ?? v.service_type ?? "—"; a[k] = (a[k] ?? 0) + cost(v); return a; }, {}))
    .sort((a, b) => b[1] - a[1]).slice(0, 5);
  const total = Math.max(1, by.reduce((a, x) => a + x[1], 0));
  let acc = 0;
  const segs = by.map(([k, v], i) => { const pct = (v / total) * 100; const sg = { k, pct, start: acc, i }; acc += pct; return sg; });

  // Reminders that follow from the protection and the last wash.
  const reminders: { label: string; when: Date }[] = [];
  if (prot?.lastCeramic) reminders.push({ label: t("cars.remindCeramic"), when: new Date(new Date(prot.lastCeramic).getTime() + 365 * 864e5) });
  if (prot?.lastPpf) reminders.push({ label: t("cars.remindPpf"), when: new Date(new Date(prot.lastPpf).getTime() + 14 * 864e5) });
  if (done[0]?.start_time) reminders.push({ label: t("cars.remindWash"), when: new Date(new Date(done[0].start_time).getTime() + 30 * 864e5) });
  reminders.sort((a, b) => a.when.getTime() - b.when.getTime());

  const digits = (owner?.phone ?? "").replace(/[^\d]/g, "");
  const go = (to: string) => { onClose(); navigate(to); };
  const remindText = (label: string) => encodeURIComponent(t("cars.remindMsg", { name: owner?.name?.split(" ")[0] ?? "", car: `${car?.brand} ${car?.model}`, what: label.toLowerCase() }));

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92vh] max-w-3xl flex-col gap-0 overflow-hidden p-0">
        {!car ? <div className="p-10 text-center text-muted-foreground">…</div> : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {/* photo with name and plate */}
            <div className="relative h-[clamp(220px,38vw,340px)] shrink-0 overflow-hidden bg-gradient-to-br from-muted to-background">
              {photos.length ? <img src={photos[photo]} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 grid place-items-center"><Car className="h-20 w-20 text-muted-foreground/25" /></div>}
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
              {photos.length > 1 && (
                <>
                  <button type="button" onClick={() => setPhoto((photo - 1 + photos.length) % photos.length)} className="absolute left-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white" aria-label={t("cars.prevPhoto")}><ChevronLeft className="h-5 w-5" /></button>
                  <button type="button" onClick={() => setPhoto((photo + 1) % photos.length)} className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white" aria-label={t("cars.nextPhoto")}><ChevronRight className="h-5 w-5" /></button>
                </>
              )}
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-5 text-white">
                <div className="min-w-0">
                  <DialogDescription className="text-xs text-white/70">{[car.year, car.color, car.fuel_type].filter(Boolean).join(" · ")}</DialogDescription>
                  <DialogTitle className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-bold">{car.brand} {car.model}<Plate className="text-xs">{car.license_plate}</Plate></DialogTitle>
                </div>
                <div className="flex gap-1.5">
                  {onEdit && <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => onEdit(car.id)}><Edit className="h-4 w-4" />{t("cars.edit")}</Button>}
                  <DeleteRecord kind="vehicle" id={car.id} name={`${car.brand} ${car.model}${car.license_plate ? ` · ${car.license_plate}` : ""}`} className="border-transparent bg-secondary" onDeleted={onClose} />
                </div>
              </div>
            </div>

            <div className="grid gap-3.5 p-4 sm:p-5">
              {/* mileage */}
              <section className="grid-cols-1 grid items-center gap-4 rounded-2xl border bg-card p-4 sm:grid-cols-[auto_minmax(0,1fr)]">
                <div>
                  <p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground"><Gauge className="h-3.5 w-3.5" />{t("cars.mileage")}</p>
                  <p className="mt-1.5 whitespace-nowrap font-mono text-4xl font-semibold leading-none tracking-tight">
                    {kmNow ? <CountUp value={kmNow} format={(n) => Math.round(n).toLocaleString(currentLocaleTag())} ms={1400} /> : "—"}<span className="ml-1.5 text-base text-muted-foreground">km</span>
                  </p>
                  {odo.length > 0 && (
                    <p className="mt-2 text-xs text-muted-foreground">{t("cars.takenAt", { km: odo[0].km.toLocaleString(currentLocaleTag()), date: fmt(odo[0].at, { day: "numeric", month: "short", year: "numeric" }) })}</p>
                  )}
                  {odo.length > 1 && (
                    <p className="mt-1 text-xs text-accent">{t("cars.kmSinceShort", { km: (odo[odo.length - 1].km - odo[0].km).toLocaleString(currentLocaleTag()) })}</p>
                  )}
                </div>
                {odo.length > 1 && <OdoLine points={odo} shown={shown} />}
              </section>

              {/* numbers */}
              <div className="grid grid-cols-3 gap-2.5">
                <Kpi label={t("cars.visits")} value={<CountUp value={done.length} />} />
                <Kpi label={t("cars.spent")} value={<CountUp value={spent} format={(n) => formatMoney(n, undefined, 0)} />} />
                <Kpi label={t("cars.avg")} value={done.length ? <CountUp value={spent / done.length} format={(n) => formatMoney(n, undefined, 0)} /> : "—"} />
              </div>

              <div className="grid-cols-1 grid gap-3.5 md:grid-cols-2">
                {/* protection */}
                <section className="space-y-3 rounded-2xl border bg-card p-4">
                  <h4 className="text-sm font-semibold">{t("cars.protection")}</h4>
                  <ProtRow icon={Shield} on={!!prot?.ppf} title={prot?.ppf && car.body_protection && /ppf|film|xpel|folie/i.test(car.body_protection) ? niceProtection(car.body_protection) : "PPF"}
                    sub={prot?.ppf ? (prot.lastPpf ? t("cars.applied", { date: fmt(prot.lastPpf) }) : t("cars.onCar")) : t("cars.notYet")}
                    life={prot?.lastPpf ? (shown ? lifeLeft(prot.lastPpf, 10 * 365) : 0) : null} />
                  <ProtRow icon={Droplets} on={!!prot?.ceramic} title={t("cars.ceramic")}
                    sub={prot?.ceramic ? (prot.lastCeramic ? t("cars.applied", { date: fmt(prot.lastCeramic) }) : t("cars.onCar")) : t("cars.notYet")}
                    life={prot?.lastCeramic ? (shown ? lifeLeft(prot.lastCeramic, 365) : 0) : null} />
                </section>

                {/* what was done */}
                <section className="rounded-2xl border bg-card p-4">
                  <h4 className="text-sm font-semibold">{t("cars.whatDone")}</h4>
                  {by.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("cars.neverVisited")}</p> : (
                    <div className="mt-3 flex items-center gap-4">
                      <div className="relative h-28 w-28 shrink-0">
                        <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
                          <circle cx="21" cy="21" r="15.915" fill="none" stroke="hsl(var(--muted))" strokeWidth="6" />
                          {segs.map((sg) => (
                            <circle key={sg.k} cx="21" cy="21" r="15.915" fill="none" pathLength={100} stroke={`hsl(var(--accent) / ${SHADES[sg.i]})`} strokeWidth="6"
                              strokeDasharray={`${shown ? Math.max(0, sg.pct - (segs.length > 1 ? 1 : 0)) : 0} 100`} strokeDashoffset={-sg.start}
                              style={{ transition: `stroke-dasharray .9s cubic-bezier(.2,.8,.2,1) ${0.2 + sg.i * 0.15}s` }} />
                          ))}
                        </svg>
                        <div className="absolute inset-0 grid place-items-center text-center">
                          <div><div className="font-mono text-xs font-semibold leading-none"><CountUp value={spent} format={(n) => formatMoney(n, undefined, 0)} /></div><div className="mt-0.5 text-[10px] text-muted-foreground">{t("cars.jobs", { count: done.length })}</div></div>
                        </div>
                      </div>
                      <ul className="min-w-0 flex-1 space-y-1.5 text-xs">
                        {by.map(([k, v], i) => (
                          <li key={k} className={cn("flex items-center gap-2 transition-all duration-500", shown ? "translate-x-0 opacity-100" : "translate-x-2 opacity-0")} style={{ transitionDelay: `${0.3 + i * 0.1}s` }}><i className="h-2 w-2 shrink-0 rounded-sm" style={{ background: `hsl(var(--accent) / ${SHADES[i]})` }} /><span className="truncate">{k}</span><span className="ml-auto font-mono tabular-nums text-muted-foreground">{formatMoney(v, undefined, 0)}</span></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              </div>

              {/* coming up: bookings and reminders, each its own strip */}
              {upcoming.slice(0, 2).map((v) => (
                <div key={v.id} role="button" tabIndex={0} onClick={() => setOpenVisit(v.id)}
                  className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-[14px] border border-accent/45 bg-gradient-to-r from-[#17200b] to-transparent px-3.5 py-3 text-left hover:border-accent">
                  <i className="grid h-9 w-9 place-items-center rounded-[10px] bg-accent text-accent-foreground"><CalendarPlus className="h-4 w-4" /></i>
                  <span className="min-w-0"><b className="block truncate text-[13.5px]">{v.services?.name ?? v.service_type}</b>
                    <small className="block text-xs text-muted-foreground">{t("cars.booked")} · {fmt(v.start_time!, { weekday: "short", day: "numeric", month: "short" })}, {new Date(v.start_time!).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</small></span>
                  {v.status !== "requested" ? <RemindButton apptId={v.id} /> : <span />}
                  <Go className="h-4 w-4 text-muted-foreground" />
                </div>
              ))}
              {reminders.slice(0, 3).map((r) => {
                const due = r.when.getTime() < now;
                return (
                  <div key={r.label} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] border bg-card px-3.5 py-3">
                    <i className={cn("grid h-9 w-9 place-items-center rounded-[10px]", due ? "bg-amber-400/15 text-amber-300" : "bg-muted text-muted-foreground")}><Bell className="h-4 w-4" /></i>
                    <span className="min-w-0"><b className="block truncate text-[13.5px]">{r.label}</b>
                      <small className={cn("block text-xs", due ? "text-amber-300" : "text-muted-foreground")}>{due ? t("cars.dueNow") : t("cars.dueOn", { date: fmt(r.when, { month: "long", year: "numeric" }) })}</small></span>
                    {owner && (digits || owner.email) ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="sm" variant={due ? "default" : "outline"} className="h-8 rounded-full">{t("cars.remind")}</Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-60">
                          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t("cars.remindVia", { name: owner.name.split(" ")[0] })}</DropdownMenuLabel>
                          {digits && <DropdownMenuItem asChild><a href={`https://wa.me/${digits}?text=${remindText(r.label)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-2 h-4 w-4" />WhatsApp</a></DropdownMenuItem>}
                          {digits && <DropdownMenuItem asChild><a href={`sms:+${digits}?&body=${remindText(r.label)}`}><MessageSquare className="mr-2 h-4 w-4" />SMS</a></DropdownMenuItem>}
                          {owner.email && <DropdownMenuItem asChild><a href={`mailto:${owner.email}?subject=${encodeURIComponent(`${car.brand} ${car.model}`)}&body=${remindText(r.label)}`}><Mail className="mr-2 h-4 w-4" />Email</a></DropdownMenuItem>}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem disabled className="flex-col items-start gap-0.5">
                            <span className="flex items-center"><Smartphone className="mr-2 h-4 w-4" />{t("cars.viaApp")}</span>
                            <span className="pl-6 text-[11px] text-muted-foreground">{t("cars.viaAppSoon")}</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : <span />}
                  </div>
                );
              })}

              {/* visits: one strip each, open the booking */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-sm font-semibold">{t("cars.history")} · {visits.length}</h4>
                  <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setNewBooking(true)}><CalendarPlus className="h-4 w-4" />{t("cars.newBooking")}</Button>
                </div>
                {visits.length === 0 ? <p className="rounded-[14px] border border-dashed p-4 text-center text-sm text-muted-foreground">{t("cars.neverVisited")}</p> : (
                  <div className="grid gap-2">
                    {visits.map((v) => <VisitStrip key={v.id} v={v} onOpen={() => setOpenVisit(v.id)} />)}
                  </div>
                )}
              </section>

              <div className="grid-cols-1 grid gap-3.5 md:grid-cols-2">
                {/* owner */}
                <section className="rounded-2xl border bg-card p-4">
                  <h4 className="text-[11.5px] uppercase tracking-wide text-muted-foreground">{t("cars.owner")}</h4>
                  {owner ? (
                    <>
                      <button type="button" onClick={() => go(`/clients?open=${owner.id}`)} className="mt-2 flex w-full items-center gap-3 text-left">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">{owner.name.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase()}</span>
                        <span className="min-w-0 flex-1"><b className="block truncate">{owner.name}</b><small className="block truncate text-xs text-muted-foreground">{owner.phone ?? owner.email ?? ""}</small></span>
                        <ExternalLink className="h-4 w-4 text-muted-foreground" />
                      </button>
                      {digits && (
                        <div className="mt-3 flex gap-1.5">
                          <Button asChild size="sm" variant="outline" className="flex-1 gap-1.5"><a href={`tel:+${digits}`}><Phone className="h-3.5 w-3.5" />{t("cars.call")}</a></Button>
                          <Button asChild size="sm" variant="outline" className="flex-1 gap-1.5"><a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a></Button>
                        </div>
                      )}
                    </>
                  ) : <p className="mt-2 text-sm text-muted-foreground">{t("cars.noOwner")}</p>}
                </section>

                {/* the car itself */}
                <section className="rounded-2xl border bg-card p-4">
                  <h4 className="text-[11.5px] uppercase tracking-wide text-muted-foreground">{t("cars.details")}</h4>
                  <dl className="mt-2 space-y-2 text-sm">
                    {([["VIN", car.vin], [t("cars.fuel"), car.fuel_type ? t(`cars.fuelType.${car.fuel_type.toLowerCase()}`, { defaultValue: car.fuel_type }) : null], [t("cars.transmission"), car.transmission ? t(`cars.gear.${car.transmission.toLowerCase()}`, { defaultValue: car.transmission }) : null], [t("cars.addedOn"), fmt(car.created_at)]] as [string, string | null][]).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className={cn("truncate text-right", k === "VIN" && "font-mono text-xs leading-5")}>{v || "—"}</dd></div>
                    ))}
                  </dl>
                  {car.notes && <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">{car.notes}</p>}
                </section>
              </div>
            </div>
          </div>
        )}

        <BookingSheet open={openVisit != null} appointmentId={openVisit} onOpenChange={(o) => !o && setOpenVisit(null)} onSaved={() => setReload((x) => x + 1)} />
        <BookingSheet open={newBooking} onOpenChange={setNewBooking} onSaved={() => setReload((x) => x + 1)} defaults={car ? { clientId: car.owner_id, vehicleId: car.id } : undefined} />
      </DialogContent>
    </Dialog>
  );
}

/** "ppf_film" and other stored codes read as words: PPF film, Ceramic coating… */
const niceProtection = (v: string) => /^[a-z0-9_]+$/.test(v)
  ? v.split("_").map((w) => (["ppf", "pdr"].includes(w) ? w.toUpperCase() : w)).join(" ").replace(/^./, (c) => c.toUpperCase())
  : v;
const lifeLeft = (iso: string, days: number) => Math.max(0, Math.min(100, 100 - ((Date.now() - new Date(iso).getTime()) / 864e5 / days) * 100));

function Kpi({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[14px] border bg-card px-3.5 py-3">
      <p className="truncate text-[11.5px] text-muted-foreground">{label}</p>
      <p className="mt-1.5 whitespace-nowrap font-mono text-lg font-semibold leading-none tabular-nums">{value}</p>
    </div>
  );
}

function ProtRow({ icon: Icon, on, title, sub, life }: { icon: React.ElementType; on: boolean; title: string; sub: string; life: number | null }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
      <i className={cn("grid h-9 w-9 place-items-center rounded-[10px]", on ? "bg-accent/15 text-accent" : "bg-muted text-muted-foreground")}><Icon className="h-4 w-4" /></i>
      <span className="min-w-0">
        <b className="block truncate text-[13px]">{title}</b>
        <small className="block text-xs text-muted-foreground">{sub}</small>
        {life != null && <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted"><i className="block h-full rounded-full bg-accent transition-[width] duration-1000 ease-out" style={{ width: `${life}%` }} /></span>}
      </span>
    </div>
  );
}

/** Odometer readings as a line, like the mileage chart on the website. */
function OdoLine({ points, shown }: { points: { at: Date; km: number }[]; shown: boolean }) {
  const W = 300, H = 100, P = 10;
  const min = points[0].km, max = points[points.length - 1].km, span = Math.max(1, max - min);
  const t0 = points[0].at.getTime(), tSpan = Math.max(1, points[points.length - 1].at.getTime() - t0);
  const xy = points.map((p) => [P + ((p.at.getTime() - t0) / tSpan) * (W - 2 * P), H - P - ((p.km - min) / span) * (H - 2 * P - 6)] as const);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-24 w-full overflow-visible">
        <defs><linearGradient id="odoG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="hsl(var(--accent))" stopOpacity=".35" /><stop offset="1" stopColor="hsl(var(--accent))" stopOpacity="0" /></linearGradient></defs>
        <path d={`M${xy[0][0]},${H - P} L${line.replace(/ /g, " L")} L${xy[xy.length - 1][0]},${H - P} Z`} fill="url(#odoG)"
          style={{ opacity: shown ? 1 : 0, transition: "opacity 1s ease .8s" }} />
        <polyline points={line} fill="none" stroke="hsl(var(--accent))" strokeWidth="2.4" strokeLinejoin="round" pathLength={1}
          strokeDasharray="1" strokeDashoffset={shown ? 0 : 1} style={{ transition: "stroke-dashoffset 1.6s linear", filter: "drop-shadow(0 0 5px hsl(var(--accent) / .6))" }} />
        {xy.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="3" fill="hsl(var(--card))" stroke="hsl(var(--accent))" strokeWidth="2" vectorEffect="non-scaling-stroke"
            style={{ opacity: shown ? 1 : 0, transition: `opacity .3s ease ${(1.6 * i) / Math.max(1, xy.length - 1)}s` }}><title>{`${fmt(points[i].at)} · ${points[i].km.toLocaleString(currentLocaleTag())} km`}</title></circle>
        ))}
      </svg>
      <div className="mt-1 flex justify-between font-mono text-[9.5px] uppercase text-muted-foreground">
        <span>{fmt(points[0].at, { month: "short", year: "2-digit" })}</span><span>{fmt(points[points.length - 1].at, { month: "short", year: "2-digit" })}</span>
      </div>
    </div>
  );
}

/** One visit as its own strip: date, what, who, odometer, price, paid or not. Opens the booking. */
export function VisitStrip({ v, onOpen, car }: { v: Visit; onOpen: () => void; car?: string | null }) {
  const { t } = useTranslation();
  const d = v.start_time ? new Date(v.start_time) : null;
  const closed = CLOSED.includes(v.status ?? "");
  const paid = (v.payments ?? []).reduce((a, p) => a + Number(p.amount ?? 0), 0);
  const method = v.payments?.[0]?.payment_method ?? v.payment_method;
  const team = (v.appointment_staff ?? []).map((s) => s.staff?.name?.split(" ")[0]).filter(Boolean).join(", ");
  const future = d ? d.getTime() > Date.now() : false;
  const payState = closed ? null : paid > 0 ? "paid" : v.status === "completed" ? "unpaid" : null;
  return (
    <div role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === "Enter") onOpen(); }}
      className={cn("grid w-full cursor-pointer grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] border bg-card px-3.5 py-3 text-left transition-colors hover:border-foreground/35",
        future && !closed && "border-accent/35", closed && "opacity-60")}>
      <span className="rounded-[10px] bg-muted/60 py-1.5 text-center leading-none">
        <b className="block font-mono text-lg">{d ? d.getDate() : "—"}</b>
        <small className="mt-0.5 block text-[10px] uppercase text-muted-foreground">{d ? d.toLocaleDateString(currentLocaleTag(), { month: "short" }).replace(".", "") : ""}{d && d.getFullYear() !== new Date().getFullYear() ? ` ${String(d.getFullYear()).slice(2)}` : ""}</small>
      </span>
      <span className="min-w-0">
        <b className={cn("block truncate text-[13.5px]", closed && "line-through")}>{v.services?.name ?? v.service_type ?? "—"}</b>
        {car && <small className="block truncate text-xs">{car}</small>}
        <small className="block truncate text-xs text-muted-foreground">
          {[team || null, v.custom_fields?.odometer ? `${Number(v.custom_fields.odometer).toLocaleString(currentLocaleTag())} km` : null, t(`status.appointment.${v.status ?? "scheduled"}`, { defaultValue: v.status ?? "" })].filter(Boolean).join(" · ")}
        </small>
      </span>
      <span className="flex flex-col items-end gap-1">
        <b className="font-mono text-sm tabular-nums">{formatMoney(cost(v), undefined, 0)}</b>
        {payState && (
          <span className={cn("rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
            payState === "paid" ? "border-accent/50 bg-accent/10 text-accent" : "border-amber-400/50 bg-amber-400/10 text-amber-300")}>
            {payState === "paid" ? `${t("cars.paid")}${method ? ` · ${t(`payments.method.${method}`, { defaultValue: method })}` : ""}` : t("cars.unpaid")}
          </span>
        )}
        {future && !closed && v.status !== "requested" && <RemindButton apptId={v.id} size="xs" />}
      </span>
    </div>
  );
}
