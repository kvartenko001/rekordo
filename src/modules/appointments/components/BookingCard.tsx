import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag, formatMoney } from "@/shared/lib/money";

/** A yellow number plate, the way the cars look on the Rekordo website. */
export function Plate({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-block rounded-[5px] bg-[#f2c200] px-1.5 py-[3px] font-mono text-[11px] font-semibold leading-none tracking-wide text-[#111] align-middle whitespace-nowrap", className)}>
      {children}
    </span>
  );
}

export interface CardBooking {
  id: number;
  start_time: string | null;
  end_time: string | null;
  status: string | null;
  readiness_status?: string | null;
  service_type: string | null;
  price: number | null;
  clients: { name: string } | null;
  vehicles: { brand: string; model: string; license_plate: string | null } | null;
  services: { name: string; duration_minutes: number | null } | null;
}

const CLOSED = ["canceled", "cancelled", "no_show"];
const hm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "--:--");

/** Where the job stands right now: arrived, in progress (with how far along), ready, done. */
export function bookingState(b: CardBooking, now = Date.now()) {
  const s = b.start_time ? new Date(b.start_time).getTime() : 0;
  const e = b.end_time ? new Date(b.end_time).getTime() : s + 3600e3;
  const progress = b.status === "completed" || b.readiness_status === "ready_for_pickup" || b.readiness_status === "completed"
    ? 1 : now <= s ? 0 : Math.min(1, (now - s) / Math.max(1, e - s));
  const key = CLOSED.includes(b.status ?? "") ? b.status!
    : b.status === "requested" ? "requested"
    : b.status === "completed" || b.readiness_status === "completed" ? "done"
    : b.readiness_status === "ready_for_pickup" ? "ready"
    : b.status === "in_progress" || b.readiness_status === "in_progress" || (now > s && now < e) ? "work"
    : "planned";
  return { key, progress };
}

export const STATE_PILL: Record<string, string> = {
  work: "text-accent border-accent/50",
  ready: "bg-accent text-accent-foreground border-accent",
  done: "bg-muted text-muted-foreground border-transparent",
  requested: "border-dashed border-violet-400 text-violet-500",
  planned: "text-muted-foreground border-border",
  canceled: "text-destructive border-destructive/40",
  cancelled: "text-destructive border-destructive/40",
  no_show: "text-destructive border-destructive/40",
};

/**
 * A booking as a "bay" card: time, the car with its plate, the job and who's on it,
 * a status pill and a progress bar while the car is in the studio.
 */
export function BookingCard({ b, team, onClick, compact, className }: {
  b: CardBooking; team?: string[]; onClick?: () => void; compact?: boolean; className?: string;
}) {
  const { t } = useTranslation();
  const st = bookingState(b);
  const car = b.vehicles ? `${b.vehicles.brand} ${b.vehicles.model}` : b.clients?.name ?? "—";
  const job = b.services?.name ?? b.service_type ?? "—";
  const closed = CLOSED.includes(b.status ?? "");
  return (
    <button type="button" onClick={onClick}
      className={cn("group w-full text-left rounded-2xl border bg-card p-3 transition-colors hover:border-foreground/30",
        st.key === "requested" && "border-dashed border-violet-400/70", closed && "opacity-55", className)}>
      <div className="flex items-start gap-3">
        <div className="shrink-0 w-[52px] rounded-xl bg-muted/70 py-1.5 text-center">
          <div className="font-mono text-[13px] font-semibold leading-tight">{hm(b.start_time)}</div>
          {!compact && <div className="font-mono text-[10px] text-muted-foreground leading-tight">{hm(b.end_time)}</div>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("font-semibold leading-tight truncate", closed && "line-through")}>{car}</span>
            {b.vehicles?.license_plate && <Plate>{b.vehicles.license_plate}</Plate>}
          </div>
          <div className="mt-1 text-xs text-muted-foreground truncate">
            {job}{b.clients?.name && b.vehicles ? ` · ${b.clients.name}` : ""}
          </div>
          {!compact && (team?.length || b.price) ? (
            <div className="mt-2 flex items-center gap-1.5">
              {team?.slice(0, 4).map((n) => (
                <span key={n} title={n} className="h-5 min-w-5 px-1 rounded-full bg-muted text-[10px] font-semibold grid place-items-center">
                  {n.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()}
                </span>
              ))}
              {b.price ? <span className="ml-auto text-xs font-medium tabular-nums">{formatMoney(Number(b.price), undefined, 0)}</span> : null}
            </div>
          ) : null}
        </div>
        <span className={cn("shrink-0 rounded-full border px-2 py-1 text-[11px] font-semibold leading-none whitespace-nowrap", STATE_PILL[st.key])}>
          {t(`cal.state.${st.key}`)}
        </span>
      </div>
      {(st.key === "work" || st.key === "ready") && (
        <div className="mt-2.5 h-1 rounded-full bg-muted overflow-hidden">
          <div className="h-full rounded-full bg-accent transition-[width] duration-1000" style={{ width: `${Math.round(st.progress * 100)}%` }} />
        </div>
      )}
    </button>
  );
}
