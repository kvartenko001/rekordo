import { useTranslation } from "react-i18next";
import { Car, Gauge, CalendarClock, Shield } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { Plate } from "@/modules/appointments/components/BookingCard";

export interface CarVisit { vehicle_id: number | null; start_time: string | null; status: string | null; price: number | null; service_type: string | null; car_protection: string | null }
export interface CarRow {
  id: number; brand: string; model: string; year: number | null; license_plate: string; color: string | null;
  owner_id: number | null; photos: string[] | null; mileage: number | null; body_protection: string | null;
}

/** Protection on the car: from the car record and from finished PPF / ceramic jobs. */
export function protectionOf(car: CarRow, visits: Pick<CarVisit, "status" | "start_time" | "service_type" | "car_protection">[]) {
  const done = visits.filter((v) => v.status === "completed");
  const has = (re: RegExp) => re.test(car.body_protection ?? "") || done.some((v) => re.test(v.car_protection ?? "") || re.test(v.service_type ?? ""));
  const last = (re: RegExp) => done.filter((v) => re.test(v.service_type ?? "") || re.test(v.car_protection ?? "")).map((v) => v.start_time!).sort().pop() ?? null;
  return {
    ppf: has(/ppf|film|folie|плён/i), ceramic: has(/ceramic|keramik|керам|coating/i),
    lastPpf: last(/ppf|film/i), lastCeramic: last(/ceramic|coating|керам/i),
  };
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short", year: "numeric" });

/**
 * A car as on the Rekordo website: photo with the name and plate over it,
 * mileage, visits and money spent, protection, the last visit and the next booking.
 */
export function VehicleCard({ car, owner, visits, onClick }: { car: CarRow; owner?: string | null; visits: CarVisit[]; onClick: () => void }) {
  const { t } = useTranslation();
  const now = Date.now();
  const done = visits.filter((v) => v.status === "completed").sort((a, b) => (b.start_time ?? "").localeCompare(a.start_time ?? ""));
  const spent = done.reduce((a, v) => a + Number(v.price ?? 0), 0);
  const next = visits.filter((v) => v.start_time && new Date(v.start_time).getTime() > now && !["canceled", "no_show"].includes(v.status ?? ""))
    .sort((a, b) => a.start_time!.localeCompare(b.start_time!))[0];
  const prot = protectionOf(car, visits);
  const photo = car.photos?.[0];

  return (
    <button type="button" onClick={onClick}
      className="group text-left rounded-2xl border bg-card overflow-hidden transition-all hover:border-foreground/30 hover:-translate-y-0.5 hover:shadow-xl">
      <div className="relative aspect-[16/10] bg-gradient-to-br from-muted to-background overflow-hidden">
        {photo
          ? <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" />
          : <div className="absolute inset-0 grid place-items-center"><Car className="h-16 w-16 text-muted-foreground/30" /><span className="absolute right-4 top-2 text-7xl font-black text-foreground/5">{car.brand.slice(0, 1)}</span></div>}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        {next && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-foreground">
            <CalendarClock className="h-3 w-3" />{new Date(next.start_time!).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" })}
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          <div className="text-xs opacity-75">{[car.year, car.color].filter(Boolean).join(" · ")}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="text-xl font-bold leading-tight">{car.brand} {car.model}</span>
            <Plate>{car.license_plate}</Plate>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-3">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat icon={Gauge} label={t("cars.mileage")} value={car.mileage ? `${car.mileage.toLocaleString(currentLocaleTag())}` : "—"} unit={car.mileage ? "km" : ""} />
          <Stat label={t("cars.visits")} value={String(done.length)} />
          <Stat label={t("cars.spent")} value={formatMoney(spent, undefined, 0)} />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Prot on={prot.ppf} label="PPF" />
          <Prot on={prot.ceramic} label={t("cars.ceramic")} />
          {!prot.ppf && !prot.ceramic && <span className="text-xs text-muted-foreground inline-flex items-center gap-1"><Shield className="h-3 w-3" />{t("cars.noProtection")}</span>}
        </div>

        <div className="flex items-center justify-between gap-3 border-t pt-3 text-xs">
          <span className="text-muted-foreground truncate">{owner ?? t("cars.noOwner")}</span>
          <span className="text-right truncate">
            {done[0] ? <><span className="text-muted-foreground">{t("cars.last")} </span>{fmtDate(done[0].start_time!)}</> : <span className="text-muted-foreground">{t("cars.neverVisited")}</span>}
          </span>
        </div>
      </div>
    </button>
  );
}

function Stat({ icon: Icon, label, value, unit }: { icon?: React.ElementType; label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-xl bg-muted/50 px-2 py-2">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground flex items-center justify-center gap-1">{Icon && <Icon className="h-3 w-3" />}{label}</div>
      <div className="mt-0.5 font-semibold tabular-nums text-sm truncate">{value}{unit && <span className="text-[10px] text-muted-foreground ml-0.5">{unit}</span>}</div>
    </div>
  );
}
function Prot({ on, label }: { on: boolean; label: string }) {
  if (!on) return null;
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold", "border-accent/50 text-accent")}><Shield className="h-3 w-3" />{label}</span>;
}

/** Phone list row: photo, car and plate, owner, protection and the next booking. */
export function VehicleListRow({ car, owner, visits, onClick }: { car: CarRow; owner?: string | null; visits: CarVisit[]; onClick: () => void }) {
  const { t } = useTranslation();
  const now = Date.now();
  const next = visits.filter((v) => v.start_time && new Date(v.start_time).getTime() > now && !["canceled", "no_show"].includes(v.status ?? ""))
    .sort((a, b) => a.start_time!.localeCompare(b.start_time!))[0];
  const prot = protectionOf(car, visits);
  const photo = car.photos?.[0];
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-muted/60">
      <span className="relative grid h-12 w-[72px] shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-muted to-background">
        {photo ? <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" /> : <Car className="h-6 w-6 text-muted-foreground/40" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5"><b className="truncate text-[15px] font-semibold">{car.brand} {car.model}</b></span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Plate className="shrink-0 text-[9px]">{car.license_plate}</Plate>
          <span className="truncate">{owner ?? t("cars.noOwner")}</span>
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {next && <span className="flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground"><CalendarClock className="h-3 w-3" />{new Date(next.start_time!).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" })}</span>}
        <span className="flex gap-1">
          {prot.ppf && <span className="rounded-full border border-accent/50 px-1.5 text-[10px] text-accent">PPF</span>}
          {prot.ceramic && <span className="rounded-full border border-accent/50 px-1.5 text-[10px] text-accent">{t("cars.ceramic")}</span>}
        </span>
      </span>
    </button>
  );
}
