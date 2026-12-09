import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, Car, Check, ChevronsUpDown, Gauge, ImagePlus, Loader2, Shield, Star, User, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/shared/ui/command";
import { supabase } from "@/shared/api/supabase/client";
import { orgFilePath } from "@/shared/api/org";
import { cn } from "@/shared/lib/utils";

const FUELS = ["Petrol", "Diesel", "Hybrid", "Electric"] as const;
const GEARS = ["Automatic", "Manual"] as const;
const PROTECTION_HINTS = ["PPF full body", "PPF front", "Ceramic coating", "Colour wrap"];

interface Client { id: number; name: string; phone: string | null }
interface FormState {
  owner_id: number | null; brand: string; model: string; year: string; color: string;
  license_plate: string; vin: string; fuel_type: string; transmission: string;
  mileage: string; body_protection: string; notes: string; photos: string[];
}
const EMPTY: FormState = { owner_id: null, brand: "", model: "", year: "", color: "", license_plate: "", vin: "", fuel_type: "", transmission: "", mileage: "", body_protection: "", notes: "", photos: [] };

/** Add or edit a car, in blocks: owner, the car, plate and VIN, mileage and protection, photos. */
export function VehicleFormDialog({ vehicleId, open, onOpenChange, onSaved, defaultOwnerId }: {
  vehicleId?: number | null; open: boolean; onOpenChange: (o: boolean) => void; onSaved?: (id: number) => void; defaultOwnerId?: number | null;
}) {
  const { t } = useTranslation();
  const editing = !!vehicleId;
  const [f, setF] = useState<FormState>(EMPTY);
  const [clients, setClients] = useState<Client[]>([]);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tried, setTried] = useState(false);
  const [custom, setCustom] = useState<Record<string, any>>({});
  const [kmBefore, setKmBefore] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    if (!open) return;
    setTried(false);
    supabase.from("clients").select("id, name, phone").order("name").then(({ data }) => setClients((data ?? []) as Client[]));
    if (!editing) { setF({ ...EMPTY, owner_id: defaultOwnerId ?? null }); setCustom({}); setKmBefore(null); return; }
    setLoading(true);
    supabase.from("vehicles").select("*").eq("id", vehicleId!).maybeSingle().then(({ data }) => {
      const v = (data ?? {}) as Record<string, any>;
      setCustom(v.custom_fields ?? {}); setKmBefore(v.mileage ?? null);
      setF({
        owner_id: v.owner_id ?? null, brand: v.brand ?? "", model: v.model ?? "", year: v.year ? String(v.year) : "", color: v.color ?? "",
        license_plate: v.license_plate ?? "", vin: v.vin ?? "", fuel_type: v.fuel_type ?? "", transmission: v.transmission ?? "",
        mileage: v.mileage ? String(v.mileage) : "", body_protection: v.body_protection ?? "", notes: v.notes ?? "", photos: v.photos ?? [],
      });
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, vehicleId]);

  const owner = clients.find((c) => c.id === f.owner_id);
  const missing = { brand: !f.brand.trim(), model: !f.model.trim(), plate: !f.license_plate.trim() };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    if (f.photos.length + files.length > 8) { toast.error(t("vf.maxPhotos", { n: 8 })); return; }
    setUploading(true);
    const added: string[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue;
      if (file.size > 8 * 1024 * 1024) { toast.error(t("vf.tooBig", { name: file.name })); continue; }
      const path = await orgFilePath(`${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${file.name.split(".").pop()}`);
      const { error } = await supabase.storage.from("vehicle-photos").upload(path, file);
      if (error) { toast.error(t("vf.uploadFailed", { name: file.name })); continue; }
      added.push(supabase.storage.from("vehicle-photos").getPublicUrl(path).data.publicUrl);
    }
    set("photos", [...f.photos, ...added]);
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const save = async () => {
    setTried(true);
    if (missing.brand || missing.model || missing.plate) { toast.error(t("vf.fillRequired")); return; }
    setSaving(true);
    const row = {
      owner_id: f.owner_id, brand: f.brand.trim(), model: f.model.trim(), year: f.year ? Number(f.year) : null, color: f.color.trim() || null,
      license_plate: f.license_plate.trim().toUpperCase(), vin: f.vin.trim().toUpperCase() || null,
      fuel_type: f.fuel_type || null, transmission: f.transmission || null,
      mileage: f.mileage ? Number(f.mileage.replace(/[^\d]/g, "")) || null : null,
      body_protection: f.body_protection.trim() || null, notes: f.notes.trim() || null, photos: f.photos,
    };
    // Every mileage change is logged on the car, so its card can draw how the mileage grows.
    const km = row.mileage;
    const custom_fields = km && km !== kmBefore
      ? { ...custom, mileage_log: [...(custom.mileage_log ?? []), { at: new Date().toISOString(), km }] }
      : custom;
    Object.assign(row, { custom_fields });
    const res = editing
      ? await supabase.from("vehicles").update(row as never).eq("id", vehicleId!).select("id").single()
      : await supabase.from("vehicles").insert(row as never).select("id").single();
    setSaving(false);
    if (res.error) { toast.error(res.error.message || t("pay.saveFailed")); return; }
    toast.success(editing ? t("vf.saved") : t("vf.created"));
    onSaved?.((res.data as { id: number }).id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-5 py-4 text-left">
          <DialogTitle>{editing ? t("vf.editTitle") : t("cars.add")}</DialogTitle>
          <DialogDescription>{editing ? `${f.brand} ${f.model}`.trim() || "…" : t("vf.addText")}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-5">
          {loading ? <p className="py-10 text-center text-muted-foreground">{t("common.loading")}</p> : (
            <>
              {/* owner */}
              <Block icon={User} title={t("cars.owner")}>
                <Popover open={ownerOpen} onOpenChange={setOwnerOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" className="h-11 w-full justify-between font-normal">
                      {owner ? <span className="truncate">{owner.name}<span className="ml-2 text-muted-foreground">{owner.phone}</span></span> : <span className="text-muted-foreground">{t("vf.chooseOwner")}</span>}
                      <ChevronsUpDown className="h-4 w-4 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder={t("vf.searchClient")} />
                      <CommandList>
                        <CommandEmpty>{t("vf.noClient")}</CommandEmpty>
                        <CommandGroup>
                          {clients.map((c) => (
                            <CommandItem key={c.id} value={`${c.name} ${c.phone ?? ""}`} onSelect={() => { set("owner_id", c.id); setOwnerOpen(false); }}>
                              <Check className={cn("mr-2 h-4 w-4", f.owner_id === c.id ? "opacity-100" : "opacity-0")} />
                              <span className="truncate">{c.name}</span><span className="ml-auto text-xs text-muted-foreground">{c.phone}</span>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </Block>

              {/* the car */}
              <Block icon={Car} title={t("vf.car")}>
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label={t("vf.brand")} required bad={tried && missing.brand}><Input value={f.brand} onChange={(e) => set("brand", e.target.value)} placeholder="Porsche" /></Field>
                  <Field label={t("vf.model")} required bad={tried && missing.model}><Input value={f.model} onChange={(e) => set("model", e.target.value)} placeholder="911 GT3" /></Field>
                  <Field label={t("vf.year")}><Input inputMode="numeric" value={f.year} onChange={(e) => set("year", e.target.value.replace(/[^\d]/g, "").slice(0, 4))} placeholder="2024" /></Field>
                  <Field label={t("vf.color")}><Input value={f.color} onChange={(e) => set("color", e.target.value)} placeholder={t("vf.colorPh")} /></Field>
                </div>
                <Chips label={t("cars.fuel")} options={FUELS} value={f.fuel_type} onChange={(v) => set("fuel_type", v)} render={(v) => t(`cars.fuelType.${v.toLowerCase()}`)} />
                <Chips label={t("cars.transmission")} options={GEARS} value={f.transmission} onChange={(v) => set("transmission", v)} render={(v) => t(`cars.gear.${v.toLowerCase()}`)} />
              </Block>

              {/* plate and VIN */}
              <div className="grid-cols-1 grid gap-2.5 sm:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
                <Field label={t("vf.plate")} required bad={tried && missing.plate}>
                  <Input value={f.license_plate} onChange={(e) => set("license_plate", e.target.value.toUpperCase())} placeholder="W-123 AB"
                    className="h-12 border-[#f2c200] bg-[#f2c200] text-center font-mono text-lg font-semibold tracking-wider text-[#111] placeholder:text-[#111]/40" />
                </Field>
                <Field label="VIN"><Input value={f.vin} onChange={(e) => set("vin", e.target.value.toUpperCase().slice(0, 17))} placeholder="WP0ZZZ99ZTS392124" className="h-12 font-mono tracking-wide" /></Field>
              </div>

              {/* mileage and protection */}
              <Block icon={Gauge} title={t("vf.stateNow")}>
                <Field label={t("vf.mileageNow")}>
                  <span className="relative block">
                    <Input inputMode="numeric" value={f.mileage} onChange={(e) => set("mileage", e.target.value.replace(/[^\d ]/g, ""))} placeholder="26 500" className="pr-10 font-mono" />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">km</span>
                  </span>
                </Field>
                <Field label={<span className="flex items-center gap-1.5"><Shield className="h-3.5 w-3.5" />{t("vf.protection")}</span>}>
                  <Input value={f.body_protection} onChange={(e) => set("body_protection", e.target.value)} placeholder="PPF full body · XPEL Ultimate Plus" />
                </Field>
                <div className="flex flex-wrap gap-1.5">
                  {PROTECTION_HINTS.map((h) => (
                    <button key={h} type="button" onClick={() => set("body_protection", f.body_protection ? `${f.body_protection} · ${h}` : h)} className="rounded-full border px-2.5 py-1 text-xs hover:border-foreground/40">+ {h}</button>
                  ))}
                </div>
                <Field label={t("vf.notes")}><Textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder={t("vf.notesPh")} /></Field>
              </Block>

              {/* photos */}
              <Block icon={Camera} title={`${t("vf.photos")} · ${f.photos.length}/8`}>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {f.photos.map((url, i) => (
                    <div key={url} className="group relative aspect-[4/3] overflow-hidden rounded-[10px] border">
                      <img src={url} alt="" className="h-full w-full object-cover" />
                      {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-foreground">{t("vf.cover")}</span>}
                      <div className="absolute right-1.5 top-1.5 hidden gap-1 group-hover:flex">
                        {i > 0 && <button type="button" title={t("vf.makeCover")} onClick={() => set("photos", [url, ...f.photos.filter((p) => p !== url)])} className="grid h-6 w-6 place-items-center rounded-full bg-black/70 text-white"><Star className="h-3.5 w-3.5" /></button>}
                        <button type="button" title={t("docs.delete")} onClick={() => set("photos", f.photos.filter((p) => p !== url))} className="grid h-6 w-6 place-items-center rounded-full bg-black/70 text-white"><X className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  ))}
                  {f.photos.length < 8 && (
                    <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
                      className="grid aspect-[4/3] place-items-center rounded-[10px] border border-dashed text-muted-foreground hover:border-foreground/40 hover:text-foreground">
                      {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <span className="grid place-items-center gap-1 text-xs"><ImagePlus className="h-5 w-5" />{t("vf.addPhotos")}</span>}
                    </button>
                  )}
                </div>
                <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
              </Block>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t px-5 py-3.5">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={save} disabled={saving || loading || uploading}>{saving ? t("sf.saving") : editing ? t("sf.save") : t("cars.add")}</Button>
        </div>
      </DialogContent>
    </Dialog>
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

function Chips({ label, options, value, onChange, render }: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void; render: (v: string) => string }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-xs text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = value.toLowerCase() === o.toLowerCase();
          return (
            <button key={o} type="button" onClick={() => onChange(on ? "" : o)}
              className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", on ? "border-accent bg-accent text-accent-foreground" : "hover:border-foreground/40")}>
              {render(o)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
