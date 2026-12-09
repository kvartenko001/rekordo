import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CalendarClock, Car } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Plate } from "@/modules/appointments/components/BookingCard";
import { tierName } from "@/modules/loyalty/lib/loyalty";

export interface ClientInfo {
  visits: number; spent: number; last: string | null; next: string | null;
  cars: { id: number; brand: string; model: string; license_plate: string; photo: string | null }[];
  card: { type: string; discount: number } | null;
}

/** Visits, money, cars and loyalty card for every client, for the client tiles. */
export function useClientIndex(n: number) {
  return useQuery({
    queryKey: ["client-index", n],
    enabled: n > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const [a, v, c] = await Promise.all([
        supabase.from("appointments").select("client_id, start_time, status, price, actual_cost, estimated_cost"),
        supabase.from("vehicles").select("id, owner_id, brand, model, license_plate, photos"),
        supabase.from("client_cards").select("client_id, card_type, discount_percentage"),
      ]);
      const out = new Map<number, ClientInfo>();
      const get = (id: number) => { if (!out.has(id)) out.set(id, { visits: 0, spent: 0, last: null, next: null, cars: [], card: null }); return out.get(id)!; };
      const now = Date.now();
      for (const x of (a.data ?? []) as any[]) {
        if (!x.client_id || !x.start_time) continue;
        const r = get(x.client_id);
        if (x.status === "completed") {
          r.visits++; r.spent += Number(x.actual_cost ?? x.price ?? x.estimated_cost ?? 0);
          if (!r.last || x.start_time > r.last) r.last = x.start_time;
        } else if (new Date(x.start_time).getTime() > now && !["canceled", "cancelled", "no_show"].includes(x.status) && (!r.next || x.start_time < r.next)) r.next = x.start_time;
      }
      for (const x of (v.data ?? []) as any[]) if (x.owner_id) get(x.owner_id).cars.push({ id: x.id, brand: x.brand, model: x.model, license_plate: x.license_plate, photo: x.photos?.[0] ?? null });
      for (const x of (c.data ?? []) as any[]) if (x.client_id && x.card_type) get(x.client_id).card = { type: String(x.card_type).toLowerCase(), discount: x.discount_percentage ?? 0 };
      return out;
    },
  });
}

/** A client as a card: who, their tier, numbers, cars with plates, last and next visit. */
export function ClientTile({ client, info, onClick }: { client: { id: number; name: string; phone: string | null; email: string | null; profile_photo?: string | null }; info?: ClientInfo; onClick: () => void }) {
  const { t } = useTranslation();
  const initials = client.name.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase();
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" });
  const photo = info?.cars.find((c) => c.photo)?.photo;
  return (
    <button type="button" onClick={onClick}
      className="group flex flex-col overflow-hidden rounded-[22px] border bg-card text-left transition-all hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-xl">
      <div className="relative flex items-center gap-3.5 p-4">
        {photo && <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover opacity-[.12] transition-opacity group-hover:opacity-20" loading="lazy" />}
        <span className={cn("relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-sm font-semibold", info?.card && "ring-2 ring-accent/60 ring-offset-2 ring-offset-card")}>
          {client.profile_photo ? <img src={client.profile_photo} alt="" className="h-full w-full object-cover" /> : initials}
        </span>
        <span className="relative min-w-0 flex-1">
          <b className="block truncate text-lg font-bold leading-tight">{client.name}</b>
          <small className="block truncate text-xs text-muted-foreground">{client.phone ?? client.email ?? ""}</small>
        </span>
        {info?.card && <span className="relative rounded-full border border-accent/50 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent">{tierName(info.card.type)}</span>}
      </div>
      <div className="grid grid-cols-3 gap-2 px-4">
        {[[t("cars.visits"), String(info?.visits ?? 0)], [t("cars.spent"), formatMoney(info?.spent ?? 0, undefined, 0)], [t("cl.lastShort"), info?.last ? fmt(info.last) : "—"]].map(([k, v]) => (
          <div key={k} className="min-w-0 rounded-[12px] border bg-muted/30 px-2.5 py-2">
            <p className="truncate text-[10.5px] text-muted-foreground">{k}</p>
            <p className="mt-1 truncate font-mono text-sm font-semibold">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex min-h-[28px] flex-wrap items-center gap-1.5 px-4">
        {(info?.cars ?? []).slice(0, 3).map((c) => (
          <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]"><Car className="h-3 w-3 text-muted-foreground" />{c.model}<Plate className="text-[9.5px]">{c.license_plate}</Plate></span>
        ))}
        {!info?.cars.length && <span className="text-xs text-muted-foreground">{t("cl.noCars")}</span>}
      </div>
      <div className="mt-auto px-4 pb-4 pt-3">
        {info?.next ? (
          <span className="flex items-center gap-2 rounded-[12px] border border-accent/45 bg-gradient-to-r from-[#17200b] to-transparent px-3 py-2 text-xs">
            <CalendarClock className="h-3.5 w-3.5 text-accent" />{t("cl.nextVisit")} · <b>{fmt(info.next)}</b>
          </span>
        ) : <span className="block h-[34px]" />}
      </div>
    </button>
  );
}

/** Phone list row: who, their car, tier and the next (or last) visit — one line to scan, tap to open. */
export function ClientListRow({ client, info, onClick }: { client: { id: number; name: string; phone: string | null; email: string | null; profile_photo?: string | null }; info?: ClientInfo; onClick: () => void }) {
  const { t } = useTranslation();
  const initials = client.name.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase();
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" });
  const car = info?.cars[0];
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-muted/60">
      <span className={cn("grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-sm font-semibold", info?.card && "ring-2 ring-accent/60 ring-offset-2 ring-offset-card")}>
        {client.profile_photo ? <img src={client.profile_photo} alt="" className="h-full w-full object-cover" /> : initials}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <b className="truncate text-[15px] font-semibold">{client.name}</b>
          {info?.card && <span className="shrink-0 rounded-full border border-accent/50 bg-accent/10 px-1.5 py-px text-[10px] font-semibold text-accent">{tierName(info.card.type)}</span>}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {car ? <><span className="truncate">{car.model}</span><Plate className="shrink-0 text-[9px]">{car.license_plate}</Plate>{(info?.cars.length ?? 0) > 1 && <span className="shrink-0">+{info!.cars.length - 1}</span>}</>
            : <span className="truncate">{client.phone ?? client.email ?? t("cl.noCars")}</span>}
        </span>
      </span>
      <span className="shrink-0 text-right">
        {info?.next ? (
          <span className="flex items-center gap-1 rounded-full border border-accent/45 bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent"><CalendarClock className="h-3 w-3" />{fmt(info.next)}</span>
        ) : <span className="font-mono text-[11px] text-muted-foreground">{info?.last ? fmt(info.last) : "—"}</span>}
        <span className="mt-1 block font-mono text-[11px] text-muted-foreground">{formatMoney(info?.spent ?? 0, undefined, 0)}</span>
      </span>
    </button>
  );
}
