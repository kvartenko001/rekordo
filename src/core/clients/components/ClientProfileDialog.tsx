import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Car as CarIcon, ChevronRight, Gift, Mail, MessageCircle, Pencil, Phone, Plus, Sparkles, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { DeleteRecord } from "@/shared/components/DeleteRecord";
import { Button } from "@/shared/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { supabase } from "@/shared/api/supabase/client";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { CountUp, useAppeared } from "@/shared/ui/count-up";
import { BookingSheet } from "@/modules/appointments/components/BookingSheet";
import { VehicleCard, type CarRow } from "@/modules/vehicles/components/VehicleCard";
import { VehicleDetailDialog, VisitStrip, type Visit } from "@/modules/vehicles/components/VehicleDetailDialog";
import { RemindButton } from "@/modules/chats/components/RemindButton";
import { VehicleFormDialog } from "@/modules/vehicles/components/VehicleFormDialog";
import { GiftCert, LoyaltyPass, TIERS, tierName, useCertExtras, useCertificates } from "@/modules/loyalty/lib/loyalty";
import { IssueCertificateDialog } from "@/modules/loyalty/pages/CertificatesPage";

interface Client {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  created_at: string;
  [k: string]: unknown;
}
interface ClientVisit extends Visit { vehicle_id: number | null; vehicles: { brand: string; model: string; license_plate: string | null } | null }
interface CardRow { id: number; card_type: string | null; discount_percentage: number | null; created_at: string }

interface ClientProfileDialogProps {
  client: Client;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClientUpdated: () => void;
  onEdit?: () => void;
}

const CLOSED = ["canceled", "cancelled", "no_show"];
const cost = (v: Visit) => Number(v.actual_cost ?? v.price ?? v.estimated_cost ?? 0);
const fmt = (iso: string | Date, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => new Date(iso).toLocaleDateString(currentLocaleTag(), o);

/** A client as on the landing: who they are, what they spend and value, their card, certificates, cars and every visit — all clickable. */
export function ClientProfileDialog({ client: initial, open, onOpenChange, onClientUpdated, onEdit }: ClientProfileDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [c, setC] = useState<Client>(initial);
  const [card, setCard] = useState<CardRow | null>(null);
  const [cars, setCars] = useState<CarRow[]>([]);
  const [visits, setVisits] = useState<ClientVisit[]>([]);
  const [loaded, setLoaded] = useState(0);
  const [archive, setArchive] = useState<{ id: number; visit_date: string | null; service_type: string | null; cost: number | null }[]>([]);
  const [reload, setReload] = useState(0);
  const [openVisit, setOpenVisit] = useState<number | null>(null);
  const [newBooking, setNewBooking] = useState(false);
  const [openCar, setOpenCar] = useState<number | null>(null);
  const [editCar, setEditCar] = useState<number | null>(null);
  const [addCar, setAddCar] = useState(false);
  const [issue, setIssue] = useState(false);
  const certs = useCertificates(open ? initial.id : -1);
  const extras = useCertExtras();
  const shown = useAppeared(`${initial.id}-${visits.length}`);

  useEffect(() => {
    if (!open) return;
    setC(initial);
    (async () => {
      const [full, cardRes, carRes, visitRes, archRes] = await Promise.all([
        supabase.from("clients").select("*").eq("id", initial.id).maybeSingle(),
        supabase.from("client_cards").select("id, card_type, discount_percentage, created_at").eq("client_id", initial.id).maybeSingle(),
        supabase.from("vehicles").select("*").eq("owner_id", initial.id),
        supabase.from("appointments")
          .select("id, vehicle_id, start_time, service_type, actual_cost, price, estimated_cost, status, car_protection, payment_method, custom_fields, services(name), vehicles(brand, model, license_plate), appointment_staff(staff_id, staff(name)), payments(amount, payment_method, payment_date)")
          .eq("client_id", initial.id).order("start_time", { ascending: false }),
        supabase.from("client_visits_archive").select("id, visit_date, service_type, cost").eq("client_id", initial.id).order("visit_date", { ascending: false }),
      ]);
      if (full.data) setC(full.data as unknown as Client);
      setCard((cardRes.data as CardRow | null) ?? null);
      setCars((carRes.data ?? []) as unknown as CarRow[]);
      setVisits((visitRes.data ?? []) as unknown as ClientVisit[]);
      setLoaded((n) => n + 1);
      setArchive((archRes.data ?? []) as typeof archive);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial.id, reload]);

  const now = Date.now();
  const done = visits.filter((v) => v.status === "completed");
  const spent = done.reduce((a, v) => a + cost(v), 0) + archive.reduce((a, v) => a + Number(v.cost ?? 0), 0);
  const count = done.length + archive.length;
  const lastAt = [done[0]?.start_time, archive[0]?.visit_date].filter(Boolean).sort().pop() as string | undefined;
  const upcoming = visits.filter((v) => v.start_time && new Date(v.start_time).getTime() > now && !CLOSED.includes(v.status ?? "")).reverse();

  // Visits by month for the last 12 months.
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const n = [...done.map((v) => v.start_time!), ...archive.map((a) => a.visit_date!).filter(Boolean)]
      .filter((x) => { const y = new Date(x); return `${y.getFullYear()}-${y.getMonth()}` === key; }).length;
    return { d, n };
  }), [done, archive]);
  const maxM = Math.max(1, ...months.map((m) => m.n));

  // What matters to the client, from their profile.
  const str = (k: string) => (typeof c[k] === "string" && (c[k] as string).trim() ? (c[k] as string).trim() : null);
  const arr = (k: string) => (Array.isArray(c[k]) ? (c[k] as string[]).filter(Boolean) : []);
  const prefs: [string, string][] = ([
    ["favorite_coffee", "☕"], ["favorite_tea", "🍵"], ["favorite_water", "💧"], ["preferred_music", "🎵"], ["preferred_temperature", "🌡"],
    ["preferred_time", "🕘"], ["car_delivery_time", "🔑"], ["communication_language", "🗣"], ["payment_preferences", "💳"],
  ] as const).map(([k, icon]) => [icon, str(k)] as [string, string | null]).filter((x): x is [string, string] => !!x[1]);
  const pills = [...prefs.map(([i, v]) => `${i} ${v}`), ...arr("hobbies"), ...arr("interests"), ...arr("tags")];
  const notes = str("special_notes") ?? str("work_preferences");

  const digits = (c.phone ?? "").replace(/[^\d]/g, "");
  const initials = c.name.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase();
  const photo = str("profile_photo");
  const since = (card?.created_at ?? c.created_at) as string;

  const setTier = async (type: string | null) => {
    const { error: delErr } = await supabase.from("client_cards").delete().eq("client_id", c.id);
    if (delErr) { toast.error(delErr.message); return; }
    if (type) {
      const tier = TIERS.find((x) => x.type === type)!;
      const { error } = await supabase.from("client_cards").insert({ client_id: c.id, card_type: type, discount_percentage: tier.discount } as never);
      if (error) { toast.error(error.message); return; }
      toast.success(card ? t("cl.cardChanged", { tier: tier.name }) : t("cl.cardGiven", { tier: tier.name }));
    } else toast.success(t("cl.cardRemoved"));
    qc.invalidateQueries({ queryKey: ["loyalty-members"] });
    setReload((x) => x + 1); onClientUpdated();
  };
  const go = (to: string) => { onOpenChange(false); navigate(to); };
  const carVisits = (id: number) => visits.filter((v) => v.vehicle_id === id).map((v) => ({ vehicle_id: v.vehicle_id, start_time: v.start_time, status: v.status, price: cost(v), service_type: v.services?.name ?? v.service_type, car_protection: v.car_protection }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[94vh] max-w-4xl flex-col gap-0 overflow-hidden p-0">
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* header */}
          <div className="grid-cols-1 grid gap-4 border-b bg-gradient-to-br from-accent/[.07] to-transparent p-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
            <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-full bg-muted text-lg font-semibold ring-2 ring-accent/40 ring-offset-2 ring-offset-background">
              {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : initials}
            </div>
            <div className="min-w-0">
              <DialogTitle className="flex flex-wrap items-center gap-2 text-2xl font-bold">{c.name}
                {card && <span className="rounded-full border border-accent/50 bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent">{tierName(card.card_type)} · {card.discount_percentage ?? 0}%</span>}
              </DialogTitle>
              <DialogDescription className="mt-1">
                {[str("occupation"), str("city"), c.created_at && !isNaN(new Date(c.created_at).getTime()) ? t("cl.since", { date: fmt(c.created_at, { month: "long", year: "numeric" }) }) : null].filter(Boolean).join(" · ")}
              </DialogDescription>
              <p className="mt-1 text-sm text-muted-foreground">{[c.phone, c.email].filter(Boolean).join(" · ")}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {digits && <Button asChild size="icon" variant="outline" title={t("cars.call")}><a href={`tel:+${digits}`}><Phone className="h-4 w-4" /></a></Button>}
              {digits && <Button asChild size="icon" variant="outline" title="WhatsApp"><a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" /></a></Button>}
              {c.email && <Button asChild size="icon" variant="outline" title="Email"><a href={`mailto:${c.email}`}><Mail className="h-4 w-4" /></a></Button>}
              {onEdit && <Button size="icon" variant="outline" title={t("common.edit")} onClick={onEdit}><Pencil className="h-4 w-4" /></Button>}
              <DeleteRecord kind="client" id={c.id} name={c.name} compact onDeleted={() => { onOpenChange(false); onClientUpdated?.(); }} />
              <Button className="gap-1.5" onClick={() => setNewBooking(true)}><CalendarPlus className="h-4 w-4" />{t("cars.newBooking")}</Button>
            </div>
          </div>

          <div className="grid gap-4 p-5">
            {/* numbers */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <Kpi label={t("cars.visits")} value={<CountUp value={count} />} />
              <Kpi label={t("cars.spent")} value={<CountUp value={spent} format={(n) => formatMoney(n, undefined, 0)} />} />
              <Kpi label={t("cars.avg")} value={count ? <CountUp value={spent / count} format={(n) => formatMoney(n, undefined, 0)} /> : "—"} />
              <Kpi label={t("cl.lastVisit")} value={lastAt ? fmt(lastAt, { day: "numeric", month: "short" }) : "—"} />
            </div>

            {/* next booking */}
            {upcoming.slice(0, 1).map((v) => (
              <div key={v.id} role="button" tabIndex={0} onClick={() => setOpenVisit(v.id)}
                className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-[14px] border border-accent/45 bg-gradient-to-r from-[#17200b] to-transparent px-3.5 py-3 text-left hover:border-accent">
                <i className="grid h-9 w-9 place-items-center rounded-[10px] bg-accent text-accent-foreground"><CalendarPlus className="h-4 w-4" /></i>
                <span className="min-w-0"><b className="block truncate text-[13.5px]">{v.services?.name ?? v.service_type}{v.vehicles ? ` · ${v.vehicles.brand} ${v.vehicles.model}` : ""}</b>
                  <small className="block text-xs text-muted-foreground">{t("cl.nextVisit")} · {fmt(v.start_time!, { weekday: "short", day: "numeric", month: "short" })}, {new Date(v.start_time!).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</small></span>
                {v.status !== "requested" ? <RemindButton apptId={v.id} /> : <span />}
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            ))}

            <div className="grid-cols-1 grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]">
              {/* visits by month */}
              <section className="rounded-2xl border bg-card p-4">
                <h4 className="text-sm font-semibold">{t("cl.byMonth")}</h4>
                <div key={`bars-${loaded}`} className="mt-3 grid h-28 grid-cols-12 items-end gap-1.5">
                  {months.map((m, i) => (
                    <div key={i} className="flex h-full flex-col items-center justify-end gap-1.5">
                      {m.n > 0 && <span className="rk-fade-up font-mono text-[10px] font-semibold tabular-nums text-accent" style={{ animationDelay: `${450 + i * 70}ms` }}>{m.n}</span>}
                      <i className="rk-bar-grow block w-full rounded-t-[5px] rounded-b-[2px] bg-gradient-to-t from-accent/30 to-accent"
                        style={{ height: `${m.n ? Math.max(8, (m.n / maxM) * 78) : 3}%`, animationDelay: `${250 + i * 70}ms`, opacity: m.n ? 1 : 0.25 }} title={String(m.n)} />
                      <span className="font-mono text-[9px] uppercase text-muted-foreground">{m.d.toLocaleDateString(currentLocaleTag(), { month: "narrow" })}</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* what matters to them */}
              <section className="rounded-2xl border bg-card p-4">
                <h4 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-accent" />{t("cl.matters")}</h4>
                {pills.length ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {pills.map((p, i) => (
                      <span key={p} className={cn("rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-500", shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0")} style={{ transitionDelay: `${i * 60}ms` }}>{p}</span>
                    ))}
                  </div>
                ) : <p className="mt-3 text-sm text-muted-foreground">{t("cl.mattersEmpty")}</p>}
                {notes && <p className="mt-3 border-t pt-3 text-xs italic text-muted-foreground">{notes}</p>}
              </section>
            </div>

            <div className="grid-cols-1 grid gap-4 md:grid-cols-2">
              {/* loyalty card */}
              <section className="rounded-2xl border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-semibold"><Wallet className="h-4 w-4" />{t("nav.loyalty")}</h4>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button size="sm" variant="outline" className="h-8">{card ? t("cl.changeCard") : t("cl.giveCard")}</Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t("cl.pickTier")}</DropdownMenuLabel>
                      {TIERS.map((x) => (
                        <DropdownMenuItem key={x.type} disabled={card?.card_type === x.type} onClick={() => setTier(x.type)}>
                          <span className="flex-1">{x.name}</span><span className="text-xs text-muted-foreground">{x.discount}%</span>
                        </DropdownMenuItem>
                      ))}
                      {card && <><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setTier(null)}>{t("cl.removeCard")}</DropdownMenuItem></>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {card ? (
                  <button type="button" onClick={() => go("/membership-cards")} className="mt-3 block w-full text-left transition-transform hover:-translate-y-0.5">
                    <LoyaltyPass type={card.card_type ?? ""} member={c.name} discount={card.discount_percentage} since={since} visits={count} compact />
                  </button>
                ) : <p className="mt-3 rounded-[14px] border border-dashed p-6 text-center text-sm text-muted-foreground">{t("cl.noCard")}</p>}
              </section>

              {/* certificates */}
              <section className="rounded-2xl border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-semibold"><Gift className="h-4 w-4" />{t("nav.certificates")}</h4>
                  <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => setIssue(true)}><Plus className="h-3.5 w-3.5" />{t("cl.issueCert")}</Button>
                </div>
                {(certs.data ?? []).length ? (
                  <div className="mt-3 grid gap-2.5">
                    {(certs.data ?? []).map((x) => <GiftCert key={x.id} c={x} x={extras[String(x.id)]} compact onClick={() => go(`/certificates?open=${x.id}`)} />)}
                  </div>
                ) : <p className="mt-3 rounded-[14px] border border-dashed p-6 text-center text-sm text-muted-foreground">{t("cl.noCerts")}</p>}
              </section>
            </div>

            {/* cars, the same cards as under Cars */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="flex items-center gap-2 text-sm font-semibold"><CarIcon className="h-4 w-4" />{t("cl.cars")} · {cars.length}</h4>
                <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setAddCar(true)}><Plus className="h-4 w-4" />{t("cars.add")}</Button>
              </div>
              {cars.length ? (
                <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
                  {cars.map((v) => <VehicleCard key={v.id} car={v} owner={c.name} visits={carVisits(v.id)} onClick={() => setOpenCar(v.id)} />)}
                </div>
              ) : <p className="rounded-[14px] border border-dashed p-4 text-center text-sm text-muted-foreground">{t("cl.noCars")}</p>}
            </section>

            {/* visits */}
            <section>
              <h4 className="mb-2 text-sm font-semibold">{t("cars.history")} · {visits.length + archive.length}</h4>
              {visits.length + archive.length === 0 ? <p className="rounded-[14px] border border-dashed p-4 text-center text-sm text-muted-foreground">{t("cars.neverVisited")}</p> : (
                <div className="grid gap-2">
                  {visits.map((v) => <VisitStrip key={v.id} v={v} car={v.vehicles ? `${v.vehicles.brand} ${v.vehicles.model}` : null} onOpen={() => setOpenVisit(v.id)} />)}
                  {archive.map((a) => (
                    <div key={`a${a.id}`} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] border border-dashed bg-card/50 px-3.5 py-3">
                      <span className="rounded-[10px] bg-muted/60 py-1.5 text-center leading-none">
                        <b className="block font-mono text-lg">{a.visit_date ? new Date(a.visit_date).getDate() : "—"}</b>
                        <small className="mt-0.5 block text-[10px] uppercase text-muted-foreground">{a.visit_date ? fmt(a.visit_date, { month: "short", year: "2-digit" }) : ""}</small>
                      </span>
                      <span className="min-w-0"><b className="block truncate text-[13.5px]">{a.service_type ?? "—"}</b><small className="text-xs text-muted-foreground">{t("cl.archive")}</small></span>
                      <b className="font-mono text-sm">{formatMoney(Number(a.cost ?? 0), undefined, 0)}</b>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        <BookingSheet open={openVisit != null} appointmentId={openVisit} onOpenChange={(o) => !o && setOpenVisit(null)} onSaved={() => setReload((x) => x + 1)} />
        <BookingSheet open={newBooking} onOpenChange={setNewBooking} onSaved={() => setReload((x) => x + 1)} defaults={{ clientId: c.id }} />
        <VehicleDetailDialog vehicleId={openCar} isOpen={openCar != null} onClose={() => setOpenCar(null)} onEdit={(id) => { setOpenCar(null); setEditCar(id); }} />
        <VehicleFormDialog vehicleId={editCar} open={editCar != null} onOpenChange={(o) => { if (!o) { const id = editCar; setEditCar(null); setOpenCar(id); setReload((x) => x + 1); } }} />
        <VehicleFormDialog open={addCar} onOpenChange={setAddCar} defaultOwnerId={c.id} onSaved={() => setReload((x) => x + 1)} />
        <IssueCertificateDialog open={issue} onOpenChange={setIssue} clientId={c.id} onIssued={(id) => go(`/certificates?open=${id}`)} />
      </DialogContent>
    </Dialog>
  );
}

function Kpi({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[14px] border bg-card px-3.5 py-3">
      <p className="truncate text-[11.5px] text-muted-foreground">{label}</p>
      <p className="mt-1.5 whitespace-nowrap font-mono text-lg font-semibold leading-none tabular-nums">{value}</p>
    </div>
  );
}
