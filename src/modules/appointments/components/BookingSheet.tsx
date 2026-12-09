import { certState, certUses, useCertExtras, useCertificates } from "@/modules/loyalty/lib/loyalty";
import { IssueCertificateDialog } from "@/modules/loyalty/pages/CertificatesPage";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus, Trash2, ChevronDown, Camera, X, Clock, CalendarDays, Car as CarIcon, User, Wrench, CreditCard, Phone, MessageCircle, MessageSquare, ExternalLink, Gift } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/shared/api/supabase/client";
import { orgFilePath } from "@/shared/api/org";
import { useMembership, isManager } from "@/shared/api/organization";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { RemindButton } from "@/modules/chats/components/RemindButton";
import { cn } from "@/shared/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/shared/ui/sheet";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/shared/ui/command";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { TeamPicker, loadTeam, saveTeam } from "@/modules/appointments/components/TeamPicker";
import { Plate } from "@/modules/appointments/components/BookingCard";
import { toast } from "sonner";

interface ClientLite { id: number; name: string; phone: string | null }
interface VehicleLite { id: number; brand: string; model: string; license_plate: string | null; owner_id: number | null }
interface ServiceLite { id: number; name: string; price: number | null; duration_minutes: number | null; category: string | null; is_active: boolean | null }

const STATUSES = ["scheduled", "confirmed", "in_progress", "completed", "canceled", "no_show"] as const;
const READINESS = ["not_started", "in_progress", "ready_for_pickup", "completed"] as const;
const METHODS = ["none", "card", "cash", "gift", "online"] as const;
const PROTECTION = ["none", "ppf_film", "ceramic_coating", "both"] as const;
const DURATIONS = [30, 60, 90, 120, 180, 240, 360, 480];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fmtDur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ""}` : `${m} min`);

/** Opened from a car or a client card, the booking already knows whose car it is. */
export interface BookingDefaults { date?: Date; time?: string; staffId?: number | null; clientId?: number | null; vehicleId?: number | null; serviceId?: number | null }

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointmentId?: number | null;
  defaults?: BookingDefaults;
  onSaved: () => void;
}

/**
 * One sheet to create or edit a booking, in four short blocks instead of a long column of fields:
 * client and car, service and time, progress (when editing), price and payment. Extras fold away.
 */
export function BookingSheet({ open, onOpenChange, appointmentId, defaults, onSaved }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const editing = !!appointmentId;

  const base = useQuery({
    queryKey: ["booking-base"],
    enabled: open,
    staleTime: 30_000,
    queryFn: async () => {
      const [c, v, s] = await Promise.all([
        supabase.from("clients").select("id, name, phone").order("name"),
        supabase.from("vehicles").select("id, brand, model, license_plate, owner_id").order("brand"),
        supabase.from("services").select("id, name, price, duration_minutes, category, is_active").order("name"),
      ]);
      if (c.error) throw c.error;
      return {
        clients: (c.data ?? []) as ClientLite[],
        vehicles: (v.data ?? []) as VehicleLite[],
        services: (s.data ?? []) as unknown as ServiceLite[],
      };
    },
  });

  // form state
  const [clientId, setClientId] = useState<number | null>(null);
  const [vehicleId, setVehicleId] = useState<number | null>(null);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [date, setDate] = useState(ymd(new Date()));
  const [time, setTime] = useState("09:00");
  const [duration, setDuration] = useState(60);
  const [team, setTeam] = useState<number[]>([]);
  const [status, setStatus] = useState<string>("scheduled");
  const [readiness, setReadiness] = useState<string>("not_started");
  const [price, setPrice] = useState("");
  const [method, setMethod] = useState<string>("none");
  const [protection, setProtection] = useState<string>("none");
  const [notes, setNotes] = useState("");
  const [odometer, setOdometer] = useState("");
  const [custom, setCustom] = useState<Record<string, unknown>>({});
  const [certId, setCertId] = useState<number | null>(null);
  const [issueCert, setIssueCert] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [discount, setDiscount] = useState<{ pct: number; card: string | null }>({ pct: 0, card: null });
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Fill the form when it opens.
  useEffect(() => {
    if (!open) return;
    setFiles([]); setMore(false);
    if (!editing) {
      setClientId(defaults?.clientId ?? null); setVehicleId(defaults?.vehicleId ?? null); setServiceId(null);
      setDate(ymd(defaults?.date ?? new Date())); setTime(defaults?.time ?? "09:00"); setDuration(60);
      setTeam(defaults?.staffId ? [defaults.staffId] : []);
      setStatus("scheduled"); setReadiness("not_started"); setPrice(""); setMethod("none"); setProtection("none");
      setNotes(""); setPhotos([]); setDiscount({ pct: 0, card: null }); setOdometer(""); setCustom({});
      setCertId(null);
      if (defaults?.clientId) loadDiscount(defaults.clientId);
      return;
    }
    (async () => {
      const { data, error } = await supabase.from("appointments").select("*").eq("id", appointmentId!).single();
      if (error || !data) { toast.error(t("bk.loadError")); onOpenChange(false); return; }
      const a = data as Record<string, any>;
      const start = a.start_time ? new Date(a.start_time) : new Date();
      const end = a.end_time ? new Date(a.end_time) : new Date(start.getTime() + 3600e3);
      setClientId(a.client_id); setVehicleId(a.vehicle_id); setServiceId(a.service_id);
      setDate(ymd(start)); setTime(hm(start)); setDuration(Math.max(15, Math.round((end.getTime() - start.getTime()) / 60000)));
      setStatus(a.status ?? "scheduled"); setReadiness(a.readiness_status ?? "not_started");
      setPrice(a.estimated_cost != null ? String(a.estimated_cost) : a.price != null ? String(a.price) : "");
      setMethod(a.payment_method ?? "none"); setProtection(a.car_protection ?? "none");
      setNotes(a.special_instructions ?? ""); setPhotos(a.service_photos ?? []);
      setCustom(a.custom_fields ?? {}); setCertId(a.custom_fields?.certificate_id ?? null); setOdometer(a.custom_fields?.odometer != null ? String(a.custom_fields.odometer) : "");
      setMore(!!(a.special_instructions || (a.service_photos ?? []).length || (a.car_protection && a.car_protection !== "none")));
      loadTeam(a.id).then(setTeam).catch(() => setTeam(a.staff_id ? [a.staff_id] : []));
      if (a.client_id) loadDiscount(a.client_id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, appointmentId]);

  const loadDiscount = async (id: number) => {
    const { data } = await supabase.from("client_cards").select("card_type, discount_percentage").eq("client_id", id).maybeSingle();
    setDiscount({ pct: data?.discount_percentage ?? 0, card: data?.card_type ?? null });
    return data?.discount_percentage ?? 0;
  };

  const clients = base.data?.clients ?? [];
  const vehicles = base.data?.vehicles ?? [];
  const services = (base.data?.services ?? []).filter((s) => s.is_active !== false || s.id === serviceId);
  const client = clients.find((c) => c.id === clientId);
  const cars = vehicles.filter((v) => v.owner_id === clientId);
  const car = vehicles.find((v) => v.id === vehicleId);
  const service = services.find((s) => s.id === serviceId);

  // Paying by gift certificate: the client's certificates, what is left on each and after this job.
  const certs = useCertificates(clientId ?? -1);
  const certExtras = useCertExtras();
  const certOptions = (certs.data ?? []).map((c) => {
    const x = certExtras[String(c.id)] ?? {};
    const st = certState(c, x);
    // On an existing booking, what it already took from the certificate counts as still there.
    const mine = certUses(c, x).filter((u) => appointmentId != null && u.appointment_id === appointmentId).reduce((a, u) => a + Number(u.amount || 0), 0);
    const available = Math.round((st.balance + mine) * 100) / 100;
    return { c, x, st, available };
  }).filter((o) => o.available > 0 && o.st.status !== "expired");
  useEffect(() => {
    if (method === "gift" && !certId && certOptions.length === 1) setCertId(certOptions[0].c.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, certOptions.length]);
  const chosenCert = certOptions.find((o) => o.c.id === certId) ?? null;

  // From a client card with one car, that car is picked too; with several, the person picks.
  useEffect(() => {
    if (!open || editing || !defaults?.clientId || defaults.vehicleId || vehicleId) return;
    if (cars.length === 1) setVehicleId(cars[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cars.length]);

  const pickClient = async (c: ClientLite) => {
    setClientId(c.id);
    const own = vehicles.filter((v) => v.owner_id === c.id);
    setVehicleId(own.length === 1 ? own[0].id : null);
    const pct = await loadDiscount(c.id);
    if (service?.price != null && !editing) setPrice(String(Math.round(service.price * (1 - pct / 100) * 100) / 100));
  };
  const pickService = (s: ServiceLite) => {
    setServiceId(s.id);
    if (s.duration_minutes) setDuration(s.duration_minutes);
    if (s.price != null) setPrice(String(Math.round(s.price * (1 - discount.pct / 100) * 100) / 100));
  };

  // opened from a service card: that service is already chosen, with its time and price
  useEffect(() => {
    if (!open || editing || !defaults?.serviceId || serviceId) return;
    const s = services.find((x) => x.id === defaults.serviceId);
    if (s) pickService(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, defaults?.serviceId, services.length]);

  // quick add client / car
  const [newClient, setNewClient] = useState<{ name: string; phone: string } | null>(null);
  const [newCar, setNewCar] = useState<{ brand: string; model: string; plate: string } | null>(null);
  const addClient = async () => {
    if (!newClient?.name.trim()) return;
    const { count } = await supabase.from("clients").select("*", { count: "exact", head: true });
    const { data, error } = await supabase.from("clients")
      .insert({ name: newClient.name.trim(), phone: newClient.phone.trim() || null, customer_id: `CUST${String((count || 0) + 1).padStart(4, "0")}` } as never)
      .select("id, name, phone").single();
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["booking-base"] });
    setNewClient(null);
    setClientId((data as ClientLite).id); setVehicleId(null); setDiscount({ pct: 0, card: null });
    setNewCar({ brand: "", model: "", plate: "" });
  };
  const addCar = async () => {
    if (!clientId || !newCar?.brand.trim() || !newCar.model.trim()) return;
    const { data, error } = await supabase.from("vehicles")
      .insert({ brand: newCar.brand.trim(), model: newCar.model.trim(), license_plate: newCar.plate.trim(), owner_id: clientId } as never)
      .select("id").single();
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["booking-base"] });
    setNewCar(null);
    setVehicleId((data as { id: number }).id);
  };

  const start = useMemo(() => {
    const [y, m, d] = date.split("-").map(Number);
    const [h, mi] = time.split(":").map(Number);
    return new Date(y, m - 1, d, h || 0, mi || 0);
  }, [date, time]);
  const end = new Date(start.getTime() + duration * 60000);
  const priceNum = parseFloat(price.replace(",", ".")) || 0;
  const ready = !!clientId && !!vehicleId && !!serviceId && !!date && !!time;

  const uploadFiles = async () => {
    const urls: string[] = [];
    for (const f of files) {
      const path = await orgFilePath(`bookings/${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`);
      const up = await supabase.storage.from("service-photos").upload(path, f, { contentType: f.type });
      if (up.error) throw up.error;
      urls.push(supabase.storage.from("service-photos").getPublicUrl(path).data.publicUrl);
    }
    return urls;
  };

  const save = async () => {
    if (!ready) { toast.error(t("bk.missing")); return; }
    setSaving(true);
    try {
      const allPhotos = [...photos, ...(await uploadFiles())];
      const odoNum = odometer.trim() ? Math.round(Number(odometer.replace(/[^\d]/g, ""))) || null : null;
      const row = {
        client_id: clientId, vehicle_id: vehicleId, service_id: serviceId,
        service_type: service?.name ?? null,
        staff_id: team[0] ?? null,
        scheduled_date: start.toISOString(), start_time: start.toISOString(), end_time: end.toISOString(),
        estimated_cost: priceNum, price: priceNum,
        status, readiness_status: readiness,
        payment_method: method === "none" ? null : method,
        car_protection: protection, special_instructions: notes.trim() || null,
        service_photos: allPhotos,
        custom_fields: { ...custom, odometer: odoNum, certificate_id: method === "gift" ? certId : null },
      };
      let id = appointmentId ?? null;
      if (editing) {
        const { error } = await supabase.from("appointments").update(row as never).eq("id", id!);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("appointments").insert(row as never).select("id").single();
        if (error) throw error;
        id = (data as { id: number }).id;
      }
      if (isManager(me?.role) || !editing) await saveTeam(id!, team);
      // The odometer at check-in also moves the car's current mileage forward.
      if (odoNum && vehicleId) {
        const { data: v } = await supabase.from("vehicles").select("mileage").eq("id", vehicleId).maybeSingle();
        const cur = Number((v as { mileage?: number | null } | null)?.mileage ?? 0);
        if (odoNum > cur) await supabase.from("vehicles").update({ mileage: odoNum } as never).eq("id", vehicleId);
      }

      // Paid by certificate: take this job off the certificate once (re-saving replaces the earlier amount).
      let payAmount = priceNum;
      if (status === "completed" && method === "gift" && chosenCert && priceNum > 0) {
        const take = Math.min(priceNum, chosenCert.available);
        // The payment (method gift, certificate named on the booking) is what lowers the balance.
        payAmount = take;
      }
      // A finished, paid job records its payment once (updated if the amount changes).
      if (status === "completed" && method !== "none" && payAmount > 0) {
        const { data: existing } = await supabase.from("payments").select("id").eq("appointment_id", id!).maybeSingle();
        if (existing) await supabase.from("payments").update({ amount: payAmount, payment_method: method } as never).eq("id", (existing as { id: number }).id);
        else await supabase.from("payments").insert({ appointment_id: id, amount: payAmount, payment_method: method, payment_date: new Date().toISOString() } as never);
      }
      qc.invalidateQueries({ queryKey: ["certificates"] });
      toast.success(editing ? t("bk.saved") : t("bk.created"));
      onSaved();
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message || t("bk.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    const { error } = await supabase.from("appointments").delete().eq("id", appointmentId!);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(t("bk.deleted"));
    onSaved();
    onOpenChange(false);
  };

  const navigate = useNavigate();
  const go = (to: string) => { onOpenChange(false); navigate(to); };
  const people = useQuery({
    queryKey: ["staff-contacts"],
    enabled: open,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("staff").select("id, name, phone, position");
      return (data ?? []) as { id: number; name: string; phone: string | null; position: string | null }[];
    },
  });
  const [clientOpen, setClientOpen] = useState(false);
  const [serviceOpen, setServiceOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-xl p-0 flex flex-col gap-0">
        <SheetHeader className="px-5 pt-5 pb-4 border-b text-left space-y-1">
          <SheetDescription className="text-xs uppercase tracking-wider">{editing ? t("bk.editTitle") : t("bk.newTitle")}</SheetDescription>
          <SheetTitle className="text-xl flex flex-wrap items-center gap-2 pr-8">
            {car ? <>{car.brand} {car.model}{car.license_plate && <Plate>{car.license_plate}</Plate>}</> : client?.name ?? t("bk.newTitle")}
          </SheetTitle>
          {service && (
            <p className="text-sm text-muted-foreground">
              {service.name} · {start.toLocaleDateString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short" })} · {hm(start)}–{hm(end)}
            </p>
          )}
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* 1 · client and car */}
          <Block icon={User} title={t("bk.clientCar")}>
            {newClient ? (
              <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <Input autoFocus placeholder={t("bk.name")} value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} />
                <Input placeholder={t("bk.phone")} type="tel" value={newClient.phone} onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })} />
                <div className="flex gap-1">
                  <Button size="icon" onClick={addClient} disabled={!newClient.name.trim()} aria-label={t("bk.add")}><Check className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => setNewClient(null)} aria-label={t("bk.cancel")}><X className="h-4 w-4" /></Button>
                </div>
              </div>
            ) : (
              <div className="flex gap-1.5">
              <div className="min-w-0 flex-1">
              <Popover open={clientOpen} onOpenChange={setClientOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" className={cn("w-full justify-between h-11", !client && "text-muted-foreground")}>
                    {client ? <span className="truncate">{client.name}{client.phone ? <span className="text-muted-foreground"> · {client.phone}</span> : null}</span> : t("bk.pickClient")}
                    <ChevronsUpDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
                  <Command>
                    <CommandInput placeholder={t("bk.searchClient")} />
                    <CommandList>
                      <CommandEmpty>{t("bk.noClient")}</CommandEmpty>
                      <CommandGroup>
                        <CommandItem onSelect={() => { setClientOpen(false); setNewClient({ name: "", phone: "" }); }} className="text-primary font-medium">
                          <Plus className="mr-2 h-4 w-4" />{t("bk.newClient")}
                        </CommandItem>
                        {clients.map((c) => (
                          <CommandItem key={c.id} value={`${c.name} ${c.phone ?? ""}`} onSelect={() => { setClientOpen(false); pickClient(c); }}>
                            <Check className={cn("mr-2 h-4 w-4", c.id === clientId ? "opacity-100" : "opacity-0")} />
                            <span className="truncate">{c.name}</span>
                            {c.phone && <span className="ml-auto text-xs text-muted-foreground">{c.phone}</span>}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              </div>
              {client && <QuickLinks phone={client.phone} openLabel={t("bk.openClient")} onOpen={() => go(`/clients?open=${client.id}`)} />}
              {client && editing && appointmentId && new Date(`${date}T${time}`).getTime() > Date.now() && !["canceled", "cancelled", "no_show", "completed", "requested"].includes(status) && (
                <div className="flex justify-end pt-1"><RemindButton apptId={appointmentId} /></div>
              )}
              </div>
            )}

            {clientId && (
              <div className="flex flex-wrap gap-2 pt-1">
                {cars.map((v) => (
                  <Chip key={v.id} on={v.id === vehicleId} onClick={() => setVehicleId(v.id)}>
                    <CarIcon className="h-3.5 w-3.5" />{v.brand} {v.model}{v.license_plate && <span className="opacity-70">· {v.license_plate}</span>}
                  </Chip>
                ))}
                {!newCar && <Chip onClick={() => setNewCar({ brand: "", model: "", plate: "" })}><Plus className="h-3.5 w-3.5" />{t("bk.addCar")}</Chip>}
                {car && (
                  <button type="button" onClick={() => go(`/vehicles?open=${car.id}`)} className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                    <ExternalLink className="h-3.5 w-3.5" />{t("bk.openCar")}
                  </button>
                )}
              </div>
            )}
            {newCar && clientId && (
              <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
                <Input autoFocus placeholder={t("bk.brand")} value={newCar.brand} onChange={(e) => setNewCar({ ...newCar, brand: e.target.value })} />
                <Input placeholder={t("bk.model")} value={newCar.model} onChange={(e) => setNewCar({ ...newCar, model: e.target.value })} />
                <Input placeholder={t("bk.plate")} value={newCar.plate} onChange={(e) => setNewCar({ ...newCar, plate: e.target.value.toUpperCase() })} />
                <div className="flex gap-1">
                  <Button size="icon" onClick={addCar} disabled={!newCar.brand.trim() || !newCar.model.trim()} aria-label={t("bk.add")}><Check className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => setNewCar(null)} aria-label={t("bk.cancel")}><X className="h-4 w-4" /></Button>
                </div>
              </div>
            )}
          </Block>

          {/* 2 · service and time */}
          <Block icon={Wrench} title={t("bk.serviceTime")}>
            <Popover open={serviceOpen} onOpenChange={setServiceOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-11", !service && "text-muted-foreground")}>
                  {service ? <span className="truncate">{service.name}</span> : t("bk.pickService")}
                  <span className="flex items-center gap-2">
                    {service && <span className="text-xs text-muted-foreground">{fmtDur(service.duration_minutes ?? 0)} · {formatMoney(service.price ?? 0, undefined, 0)}</span>}
                    <ChevronsUpDown className="h-4 w-4 opacity-50" />
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
                <Command>
                  <CommandInput placeholder={t("bk.searchService")} />
                  <CommandList>
                    <CommandEmpty>{t("bk.noService")}</CommandEmpty>
                    <CommandGroup>
                      {services.map((s) => (
                        <CommandItem key={s.id} value={`${s.name} ${s.category ?? ""}`} onSelect={() => { setServiceOpen(false); pickService(s); }}>
                          <Check className={cn("mr-2 h-4 w-4", s.id === serviceId ? "opacity-100" : "opacity-0")} />
                          <span className="truncate">{s.name}</span>
                          <span className="ml-auto text-xs text-muted-foreground whitespace-nowrap">{fmtDur(s.duration_minutes ?? 0)} · {formatMoney(s.price ?? 0, undefined, 0)}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            <div className="grid grid-cols-2 gap-2">
              <label className="relative">
                <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="pl-9 h-11" aria-label={t("bk.date")} />
              </label>
              <label className="relative">
                <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} className="pl-9 h-11" aria-label={t("bk.time")} />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {DURATIONS.map((m) => <Chip key={m} small on={m === duration} onClick={() => setDuration(m)}>{fmtDur(m)}</Chip>)}
              <span className="ml-auto text-sm text-muted-foreground">{t("bk.until", { time: hm(end) })}{end.toDateString() !== start.toDateString() ? ` · ${end.toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" })}` : ""}</span>
            </div>
            <div className="space-y-1.5 pt-1">
              <p className="text-sm font-medium">{t("team.label")}</p>
              {isManager(me?.role) || !editing
                ? <TeamPicker value={team} onChange={setTeam} />
                : <p className="text-sm text-muted-foreground">{t("team.managersOnly")}</p>}
              {editing && team.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs text-muted-foreground">{t("bk.contactTeam")}</span>
                  {team.map((id) => {
                    const p = people.data?.find((x) => x.id === id);
                    return p ? <LinkChip key={id} initials={p.name} label={p.name.split(" ")[0]} sub={p.position} phone={p.phone} onOpen={() => go(`/staff?open=${id}`)} openLabel={t("bk.openStaff")} /> : null;
                  })}
                </div>
              )}
            </div>
          </Block>

          {/* 3 · progress (only once the booking exists) */}
          {editing && (
            <Block icon={Check} title={t("bk.progress")}>
              <div className="flex flex-wrap gap-1.5">
                {STATUSES.map((s) => <Chip key={s} on={status === s} tone={s} onClick={() => setStatus(s)}>{t(`status.appointment.${s}`)}</Chip>)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {READINESS.map((r) => <Chip key={r} small on={readiness === r} onClick={() => setReadiness(r)}>{t(`status.readiness.${r}`)}</Chip>)}
              </div>
              <label className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-muted-foreground">{t("bk.odometer")}</span>
                <span className="relative">
                  <Input inputMode="numeric" value={odometer} onChange={(e) => setOdometer(e.target.value)} className="h-9 w-36 pr-10 font-mono" placeholder="26 500" />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">km</span>
                </span>
              </label>
            </Block>
          )}

          {/* 4 · price and payment */}
          <Block icon={CreditCard} title={t("bk.pricePay")}>
            <div className="flex flex-wrap items-center gap-3">
              <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="h-11 w-36 text-lg font-semibold" placeholder="0" aria-label={t("bk.price")} />
              {discount.pct > 0 && (
                <span className="text-xs rounded-full bg-accent/15 text-foreground px-2.5 py-1">
                  {t("bk.cardDiscount", { card: discount.card ?? "", pct: discount.pct })}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {METHODS.map((m) => <Chip key={m} small on={method === m} onClick={() => setMethod(m)}>{m === "none" ? t("bk.notPaid") : t(`payments.method.${m}`)}</Chip>)}
            </div>
            {method === "gift" && (
              !clientId ? <p className="text-xs text-muted-foreground">{t("bk.certPickClient")}</p>
              : certOptions.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-dashed px-3.5 py-3 text-sm">
                  <span className="text-muted-foreground">{certs.isLoading ? t("common.loading") : t("bk.certNone")}</span>
                  <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => setIssueCert(true)}><Plus className="h-3.5 w-3.5" />{t("cert.issue")}</Button>
                </div>
              ) : (
                <div className="grid gap-1.5">
                  {certOptions.map((o) => {
                    const on = o.c.id === certId;
                    const covers = Math.min(priceNum, o.available);
                    const left = Math.round((o.available - covers) * 100) / 100;
                    const extra = Math.round((priceNum - covers) * 100) / 100;
                    return (
                      <button key={o.c.id} type="button" onClick={() => setCertId(on ? null : o.c.id)}
                        className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[12px] border px-3.5 py-2.5 text-left transition-colors",
                          on ? "border-accent bg-accent/10" : "hover:border-foreground/40")}>
                        <span className={cn("grid h-8 w-8 place-items-center rounded-[9px]", on ? "bg-accent text-accent-foreground" : "bg-muted")}><Gift className="h-4 w-4" /></span>
                        <span className="min-w-0">
                          <b className="block font-mono text-sm">№ {o.c.certificate_number ?? o.c.id}</b>
                          <small className="block text-xs text-muted-foreground">
                            {priceNum > 0
                              ? extra > 0 ? t("bk.certShort", { extra: formatMoney(extra, undefined, 0) }) : t("bk.certLeft", { left: formatMoney(left, undefined, 0) })
                              : t("bk.certEnterPrice")}
                          </small>
                        </span>
                        <span className="text-right">
                          <b className="block font-mono text-sm text-accent">{formatMoney(o.available, undefined, 0)}</b>
                          {priceNum > 0 && <small className="block font-mono text-[11px] text-muted-foreground">→ {formatMoney(left, undefined, 0)}</small>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            )}
            {status === "completed" && method !== "none" && priceNum > 0 && (
              <p className="text-xs text-muted-foreground">{method === "gift" && chosenCert
                ? t("bk.certWillTake", { amount: formatMoney(Math.min(priceNum, chosenCert.available)), n: chosenCert.c.certificate_number ?? chosenCert.c.id })
                : t("bk.willRecord", { amount: formatMoney(priceNum) })}</p>
            )}
          </Block>

          {/* extras */}
          <div className="rounded-xl border">
            <button type="button" onClick={() => setMore(!more)} className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium">
              {t("bk.more")}
              <ChevronDown className={cn("h-4 w-4 transition-transform", more && "rotate-180")} />
            </button>
            {more && (
              <div className="px-4 pb-4 space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">{t("bk.protection")}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {PROTECTION.map((p) => <Chip key={p} small on={protection === p} onClick={() => setProtection(p)}>{t(`bk.prot.${p}`)}</Chip>)}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">{t("bk.notes")}</p>
                  <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("bk.notesHint")} />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">{t("bk.photos")}</p>
                  <div className="flex flex-wrap gap-2">
                    {photos.map((u) => (
                      <span key={u} className="relative h-16 w-16 rounded-lg overflow-hidden border">
                        <img src={u} alt="" className="h-full w-full object-cover" />
                        <button type="button" onClick={() => setPhotos(photos.filter((x) => x !== u))} className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-background/90 grid place-items-center" aria-label={t("bk.removePhoto")}><X className="h-3 w-3" /></button>
                      </span>
                    ))}
                    {files.map((f, i) => (
                      <span key={i} className="relative h-16 w-16 rounded-lg overflow-hidden border bg-muted text-[10px] p-1 break-all">
                        {f.name}
                        <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-background/90 grid place-items-center" aria-label={t("bk.removePhoto")}><X className="h-3 w-3" /></button>
                      </span>
                    ))}
                    <button type="button" onClick={() => fileInput.current?.click()} className="h-16 w-16 rounded-lg border border-dashed grid place-items-center text-muted-foreground hover:text-foreground" aria-label={t("bk.addPhotos")}>
                      <Camera className="h-5 w-5" />
                    </button>
                    <input ref={fileInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])])} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 border-t bg-background px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5">
          {editing && (
            <Button variant="ghost" className="shrink-0 gap-2 px-3 text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)} disabled={saving} title={t("bk.delete")}>
              <Trash2 className="h-4 w-4" /><span className="hidden sm:inline">{t("bk.delete")}</span>
            </Button>
          )}
          <div className="ml-auto flex min-w-0 flex-1 gap-2 sm:flex-none">
            <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => onOpenChange(false)}>{t("bk.cancel")}</Button>
            <Button className="flex-1 sm:flex-none" onClick={save} disabled={!ready || saving}>{saving ? t("bk.saving") : editing ? t("bk.save") : t("bk.create")}</Button>
          </div>
        </div>
        <IssueCertificateDialog open={issueCert} onOpenChange={setIssueCert} clientId={clientId ?? undefined} onIssued={(id) => setCertId(id)} />
      </SheetContent>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("bk.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("bk.deleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("bk.keep")}</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{t("bk.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}

/** Call, WhatsApp and "open card" next to the picked client. */
function QuickLinks({ phone, onOpen, openLabel }: { phone?: string | null; onOpen: () => void; openLabel: string }) {
  const digits = (phone ?? "").replace(/[^\d]/g, "");
  const cls = "h-11 w-11 shrink-0";
  return (
    <>
      {digits && <Button asChild size="icon" variant="outline" className={cls} title="Call"><a href={`tel:+${digits}`}><Phone className="h-4 w-4" /></a></Button>}
      {digits && <Button asChild size="icon" variant="outline" className={cls} title="WhatsApp"><a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" /></a></Button>}
      <Button size="icon" variant="outline" className={cls} title={openLabel} aria-label={openLabel} onClick={onOpen}><ExternalLink className="h-4 w-4" /></Button>
    </>
  );
}

/** A person, car or client on the booking: tap for quick contact and a link to their card. */
function LinkChip({ icon: Icon, initials, label, sub, phone, onOpen, openLabel }: {
  icon?: React.ElementType; initials?: string; label: string; sub?: string | null; phone?: string | null; onOpen: () => void; openLabel: string;
}) {
  const digits = (phone ?? "").replace(/[^\d]/g, "");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1.5 rounded-full border bg-card pl-1 pr-3 h-8 text-xs font-medium hover:border-foreground/40">
          <span className="h-6 w-6 rounded-full bg-muted grid place-items-center text-[10px] font-semibold">
            {Icon ? <Icon className="h-3.5 w-3.5" /> : initials?.split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase()}
          </span>
          <span className="max-w-[140px] truncate">{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-3 space-y-3">
        <div>
          <p className="font-semibold leading-tight">{label}</p>
          {(sub || phone) && <p className="text-xs text-muted-foreground mt-0.5">{[sub, phone].filter(Boolean).join(" · ")}</p>}
        </div>
        {digits && (
          <div className="grid grid-cols-3 gap-1.5">
            <Button size="sm" variant="outline" className="gap-1 px-2" asChild><a href={`tel:+${digits}`}><Phone className="h-3.5 w-3.5" />Call</a></Button>
            <Button size="sm" variant="outline" className="gap-1 px-2" asChild><a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-3.5 w-3.5" />WA</a></Button>
            <Button size="sm" variant="outline" className="gap-1 px-2" asChild><a href={`sms:+${digits}`}><MessageSquare className="h-3.5 w-3.5" />SMS</a></Button>
          </div>
        )}
        <Button size="sm" className="w-full gap-1.5" onClick={onOpen}><ExternalLink className="h-3.5 w-3.5" />{openLabel}</Button>
      </PopoverContent>
    </Popover>
  );
}

function Block({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><span className="h-6 w-6 rounded-md bg-accent/15 grid place-items-center"><Icon className="h-3.5 w-3.5" /></span>{title}</h3>
      {children}
    </section>
  );
}

const TONE: Record<string, string> = {
  completed: "data-[on=true]:bg-emerald-500 data-[on=true]:border-emerald-500 data-[on=true]:text-white",
  canceled: "data-[on=true]:bg-destructive data-[on=true]:border-destructive data-[on=true]:text-destructive-foreground",
  no_show: "data-[on=true]:bg-destructive data-[on=true]:border-destructive data-[on=true]:text-destructive-foreground",
};
function Chip({ on, onClick, children, small, tone }: { on?: boolean; onClick: () => void; children: React.ReactNode; small?: boolean; tone?: string }) {
  return (
    <button type="button" data-on={!!on} onClick={onClick}
      className={cn("inline-flex items-center gap-1.5 rounded-full border transition-colors",
        small ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-sm",
        "data-[on=true]:bg-accent data-[on=true]:border-accent data-[on=true]:text-accent-foreground hover:border-foreground/40",
        tone && TONE[tone])}>
      {children}
    </button>
  );
}
