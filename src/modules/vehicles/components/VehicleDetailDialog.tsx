import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Car, ChevronLeft, ChevronRight, Edit, Gauge, Shield, Bell, User, Phone, CalendarPlus } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { supabase } from "@/shared/api/supabase/client";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Plate } from "@/modules/appointments/components/BookingCard";
import { protectionOf, type CarRow } from "@/modules/vehicles/components/VehicleCard";

interface Vehicle extends CarRow { vin: string | null; fuel_type: string | null; transmission: string | null; notes: string | null; created_at: string }
interface Owner { id: number; name: string; phone: string | null; email: string | null }
interface Visit {
  id: number; start_time: string | null; service_type: string | null; actual_cost: number | null; price: number | null;
  status: string | null; car_protection: string | null; services: { name: string } | null;
}

interface VehicleDetailDialogProps {
  vehicleId: number | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (vehicleId: number) => void;
}

const fmt = (iso: string, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => new Date(iso).toLocaleDateString(currentLocaleTag(), o);
const SHADES = [1, 0.66, 0.44, 0.28, 0.18];

/** One car, laid out like the car card on the Rekordo website. */
export function VehicleDetailDialog({ vehicleId, isOpen, onClose, onEdit }: VehicleDetailDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [car, setCar] = useState<Vehicle | null>(null);
  const [owner, setOwner] = useState<Owner | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [photo, setPhoto] = useState(0);

  useEffect(() => {
    if (!vehicleId || !isOpen) return;
    setPhoto(0);
    (async () => {
      const { data: v } = await supabase.from("vehicles").select("*").eq("id", vehicleId).maybeSingle();
      setCar(v as unknown as Vehicle);
      const [{ data: o }, { data: a }] = await Promise.all([
        v?.owner_id ? supabase.from("clients").select("id, name, phone, email").eq("id", v.owner_id).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from("appointments").select("id, start_time, service_type, actual_cost, price, status, car_protection, services(name)").eq("vehicle_id", vehicleId).order("start_time", { ascending: false }),
      ]);
      setOwner(o as Owner | null);
      setVisits((a ?? []) as unknown as Visit[]);
    })();
  }, [vehicleId, isOpen]);

  const photos = car?.photos ?? [];
  const done = visits.filter((v) => v.status === "completed");
  const cost = (v: Visit) => Number(v.actual_cost ?? v.price ?? 0);
  const spent = done.reduce((a, v) => a + cost(v), 0);
  const upcoming = visits.filter((v) => v.start_time && new Date(v.start_time).getTime() > Date.now() && !["canceled", "no_show"].includes(v.status ?? "")).reverse();
  const prot = car ? protectionOf(car, visits) : null;

  // What was done, by service, as a donut.
  const by = Object.entries(done.reduce<Record<string, number>>((a, v) => { const k = v.services?.name ?? v.service_type ?? "—"; a[k] = (a[k] ?? 0) + cost(v); return a; }, {}))
    .sort((a, b) => b[1] - a[1]).slice(0, 5);
  const total = Math.max(1, by.reduce((a, x) => a + x[1], 0));
  let acc = 0;
  const conic = by.map(([, v], i) => { const s = acc; acc += v / total; return `hsl(var(--accent) / ${SHADES[i]}) ${s * 360}deg ${acc * 360}deg`; }).join(", ");

  // Reminders that come from the protection on the car.
  const reminders: { label: string; when: Date }[] = [];
  if (prot?.lastCeramic) reminders.push({ label: t("cars.remindCeramic"), when: new Date(new Date(prot.lastCeramic).getTime() + 365 * 864e5) });
  if (prot?.lastPpf) reminders.push({ label: t("cars.remindPpf"), when: new Date(new Date(prot.lastPpf).getTime() + 14 * 864e5) });
  if (done[0]?.start_time) reminders.push({ label: t("cars.remindWash"), when: new Date(new Date(done[0].start_time).getTime() + 30 * 864e5) });
  reminders.sort((a, b) => a.when.getTime() - b.when.getTime());

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-0 gap-0">
        {!car ? <div className="p-10 text-center text-muted-foreground">…</div> : (
          <>
            {/* photo with name and plate */}
            <div className="relative aspect-[16/8] bg-gradient-to-br from-muted to-background overflow-hidden">
              {photos.length ? <img src={photos[photo]} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 grid place-items-center"><Car className="h-20 w-20 text-muted-foreground/25" /></div>}
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
              {photos.length > 1 && (
                <>
                  <button type="button" onClick={() => setPhoto((photo - 1 + photos.length) % photos.length)} className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/50 text-white grid place-items-center" aria-label={t("cars.prevPhoto")}><ChevronLeft className="h-5 w-5" /></button>
                  <button type="button" onClick={() => setPhoto((photo + 1) % photos.length)} className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/50 text-white grid place-items-center" aria-label={t("cars.nextPhoto")}><ChevronRight className="h-5 w-5" /></button>
                </>
              )}
              <div className="absolute inset-x-0 bottom-0 p-5 text-white flex flex-wrap items-end justify-between gap-3">
                <div>
                  <DialogDescription className="text-white/70 text-xs">{[car.year, car.color, car.fuel_type].filter(Boolean).join(" · ")}</DialogDescription>
                  <DialogTitle className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-bold">{car.brand} {car.model}<Plate className="text-xs">{car.license_plate}</Plate></DialogTitle>
                </div>
                {onEdit && <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => onEdit(car.id)}><Edit className="h-4 w-4" />{t("cars.edit")}</Button>}
              </div>
            </div>

            <div className="p-5 space-y-5">
              {/* numbers */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Box label={t("cars.mileage")} icon={Gauge}><span className="tabular-nums">{car.mileage ? car.mileage.toLocaleString(currentLocaleTag()) : "—"}</span>{car.mileage ? <small className="text-xs text-muted-foreground ml-1">km</small> : null}</Box>
                <Box label={t("cars.visits")}>{done.length}</Box>
                <Box label={t("cars.spent")}>{formatMoney(spent, undefined, 0)}</Box>
                <Box label={t("cars.avg")}>{done.length ? formatMoney(spent / done.length, undefined, 0) : "—"}</Box>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {/* protection */}
                <section className="rounded-2xl border p-4 space-y-3">
                  <h4 className="text-sm font-semibold flex items-center gap-2"><Shield className="h-4 w-4" />{t("cars.protection")}</h4>
                  {[["PPF", prot?.ppf, prot?.lastPpf], [t("cars.ceramic"), prot?.ceramic, prot?.lastCeramic]].map(([label, on, when]) => (
                    <div key={label as string} className="flex items-center gap-3">
                      <span className={cn("h-2.5 w-2.5 rounded-full", on ? "bg-accent shadow-[0_0_8px_hsl(var(--accent))]" : "bg-muted")} />
                      <span className="text-sm flex-1">{label as string}</span>
                      <span className="text-xs text-muted-foreground">{on ? (when ? fmt(when as string) : t("cars.onCar")) : t("cars.notYet")}</span>
                    </div>
                  ))}
                  {car.body_protection && <p className="text-xs text-muted-foreground">{car.body_protection}</p>}
                </section>

                {/* what was done */}
                <section className="rounded-2xl border p-4">
                  <h4 className="text-sm font-semibold">{t("cars.whatDone")}</h4>
                  {by.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("cars.neverVisited")}</p> : (
                    <div className="mt-3 flex items-center gap-4">
                      <div className="relative h-24 w-24 shrink-0 rounded-full" style={{ background: `conic-gradient(${conic})` }}>
                        <div className="absolute inset-[16px] rounded-full bg-background grid place-items-center text-center">
                          <div><div className="text-sm font-bold leading-none">{formatMoney(spent, undefined, 0)}</div><div className="text-[10px] text-muted-foreground">{t("cars.jobs", { count: done.length })}</div></div>
                        </div>
                      </div>
                      <ul className="space-y-1.5 text-xs min-w-0 flex-1">
                        {by.map(([k, v], i) => (
                          <li key={k} className="flex items-center gap-2"><i className="h-2 w-2 rounded-sm shrink-0" style={{ background: `hsl(var(--accent) / ${SHADES[i]})` }} /><span className="truncate">{k}</span><span className="ml-auto tabular-nums text-muted-foreground">{formatMoney(v, undefined, 0)}</span></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              </div>

              {/* reminders */}
              {(upcoming.length > 0 || reminders.length > 0) && (
                <section className="rounded-2xl border border-accent/40 bg-accent/5 p-4 space-y-2">
                  <h4 className="text-sm font-semibold flex items-center gap-2"><Bell className="h-4 w-4" />{t("cars.ahead")}</h4>
                  {upcoming.slice(0, 2).map((v) => (
                    <div key={v.id} className="flex items-center gap-3 text-sm"><CalendarPlus className="h-4 w-4 text-accent" /><span className="flex-1 truncate">{v.services?.name ?? v.service_type}</span><span className="text-xs">{fmt(v.start_time!, { weekday: "short", day: "numeric", month: "short" })}</span></div>
                  ))}
                  {reminders.slice(0, 3).map((r) => (
                    <div key={r.label} className="flex items-center gap-3 text-sm text-muted-foreground"><Bell className="h-4 w-4" /><span className="flex-1 truncate">{r.label}</span>
                      <span className={cn("text-xs", r.when.getTime() < Date.now() && "text-amber-500 font-medium")}>{r.when.getTime() < Date.now() ? t("cars.due") : fmt(r.when.toISOString(), { month: "short", year: "numeric" })}</span></div>
                  ))}
                </section>
              )}

              {/* visits */}
              <section>
                <h4 className="text-sm font-semibold mb-2">{t("cars.history")}</h4>
                {visits.length === 0 ? <p className="text-sm text-muted-foreground">{t("cars.neverVisited")}</p> : (
                  <div className="divide-y rounded-2xl border">
                    {visits.slice(0, 8).map((v) => (
                      <div key={v.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <span className="w-24 shrink-0 text-xs text-muted-foreground">{v.start_time ? fmt(v.start_time) : "—"}</span>
                        <span className="flex-1 truncate">{v.services?.name ?? v.service_type}</span>
                        <span className={cn("text-[11px]", v.status === "completed" ? "text-muted-foreground" : "text-accent")}>{t(`status.appointment.${v.status}`, { defaultValue: v.status ?? "" })}</span>
                        <span className="w-20 text-right tabular-nums">{cost(v) ? formatMoney(cost(v), undefined, 0) : ""}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* owner + details */}
              <div className="grid gap-4 md:grid-cols-2">
                <section className="rounded-2xl border p-4">
                  <h4 className="text-sm font-semibold flex items-center gap-2"><User className="h-4 w-4" />{t("cars.owner")}</h4>
                  {owner ? (
                    <div className="mt-2 space-y-2">
                      <button type="button" className="font-medium hover:text-accent" onClick={() => { onClose(); navigate(`/clients?open=${owner.id}`); }}>{owner.name}</button>
                      {owner.phone && <a href={`tel:${owner.phone.replace(/\s/g, "")}`} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><Phone className="h-3.5 w-3.5" />{owner.phone}</a>}
                    </div>
                  ) : <p className="mt-2 text-sm text-muted-foreground">{t("cars.noOwner")}</p>}
                </section>
                <section className="rounded-2xl border p-4 text-sm space-y-1.5">
                  {[["VIN", car.vin], [t("cars.transmission"), car.transmission], [t("cars.addedOn"), fmt(car.created_at)]].map(([k, v]) => (
                    <div key={k as string} className="flex justify-between gap-3"><span className="text-muted-foreground">{k}</span><span className="font-mono text-xs truncate">{v || "—"}</span></div>
                  ))}
                  {car.notes && <p className="pt-2 text-muted-foreground">{car.notes}</p>}
                </section>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Box({ label, icon: Icon, children }: { label: string; icon?: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">{Icon && <Icon className="h-3 w-3" />}{label}</div>
      <div className="mt-1 text-xl font-bold">{children}</div>
    </div>
  );
}
