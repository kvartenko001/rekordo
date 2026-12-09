import { Gift } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { supabase } from "@/shared/api/supabase/client";
import { useOrgSection } from "@/shared/api/orgSettings";
import { formatMoney, currentLocaleTag } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";

/* ---------------- loyalty cards ---------------- */

export const TIERS = [
  { type: "silver", name: "Silver", discount: 5 },
  { type: "gold", name: "Gold", discount: 10 },
  { type: "black", name: "Black", discount: 10 },
  { type: "superior", name: "Superior", discount: 15 },
] as const;
export const tierOf = (type?: string | null) => TIERS.find((x) => x.type === (type ?? "").toLowerCase());
export const tierName = (type?: string | null) => tierOf(type)?.name ?? (type ? type.charAt(0).toUpperCase() + type.slice(1) : "");

/** A loyalty card as a wallet pass, like on the landing. */
export function LoyaltyPass({ type, member, discount, since, visits, compact, className }: {
  type: string; member: string; discount: number | null; since?: string | null; visits?: number; compact?: boolean; className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn("relative flex flex-col overflow-hidden rounded-[22px] border border-[#2e2e33] bg-[#0b0b0c] p-4 text-white", className)}>
      <div className="flex items-center justify-between text-sm font-bold">Rekordo<span className="h-2 w-2 rounded-full bg-accent shadow-[0_0_10px_hsl(var(--accent))]" /></div>
      <div className={cn("font-extrabold leading-none tracking-tight", compact ? "mt-3 text-2xl" : "mt-5 text-[34px]")}>{tierName(type)}<span className="text-accent">.</span></div>
      <dl className={cn("grid grid-cols-2 gap-3 text-[11px]", compact ? "mt-3" : "mt-5")}>
        <div className="col-span-2"><dt className="text-[9.5px] uppercase tracking-wider text-white/45">{t("loy.member")}</dt><dd className="mt-1 truncate text-[13px] font-semibold">{member}</dd></div>
        <div><dt className="text-[9.5px] uppercase tracking-wider text-white/45">{t("loy.discount")}</dt><dd className="mt-1 text-[13px] font-semibold">{discount ?? 0} %</dd></div>
        {since && <div><dt className="text-[9.5px] uppercase tracking-wider text-white/45">{t("loy.since")}</dt><dd className="mt-1 text-[13px] font-semibold">{new Date(since).getFullYear()}</dd></div>}
        {visits != null && !compact && <div><dt className="text-[9.5px] uppercase tracking-wider text-white/45">{t("cars.visits")}</dt><dd className="mt-1 text-[13px] font-semibold">{visits}</dd></div>}
      </dl>
    </div>
  );
}

/* ---------------- gift certificates ---------------- */

export interface CertRow {
  id: number; client_id: number | null; certificate_number: string | null; amount: number | null; appointments: number | null; created_at: string;
  clients?: { id: number; name: string; phone: string | null } | null;
  /** Visits paid by this certificate, from the payments (method gift / certificate). */
  paid?: CertUse[];
}
export interface CertUse { at: string; amount: number; appointment_id?: number | null; note?: string }
/** What the certificate table has no columns for yet lives in organizations.settings.certificates. */
export interface CertExtra { balance?: number; expires?: string; from?: string; note?: string; used?: CertUse[]; gift?: boolean }

/** A certificate the studio gave away (birthday, apology, promotion) rather than sold to a client. */
export const isStudioGift = (x: CertExtra | undefined) => !!x?.gift;

export function useCertExtras() {
  return useOrgSection<Record<string, CertExtra>>("certificates", {}).data;
}

export function useCertificates(clientId?: number) {
  return useQuery({
    queryKey: ["certificates", clientId ?? "all"],
    queryFn: async () => {
      let q = supabase.from("client_certificates").select("*, clients(id, name, phone)").order("created_at", { ascending: true });
      if (clientId) q = q.eq("client_id", clientId);
      let p = supabase.from("payments")
        .select("amount, payment_method, payment_date, appointment_id, appointments!inner(id, client_id, service_type, start_time, custom_fields)")
        .in("payment_method", ["gift", "certificate", "gift_certificate"]).order("payment_date", { ascending: true });
      if (clientId) p = p.eq("appointments.client_id", clientId);
      const [{ data, error }, pays] = await Promise.all([q, p]);
      if (error) throw error;
      const certs = (data ?? []) as unknown as CertRow[];
      // Each payment by certificate goes to the certificate named on the booking,
      // otherwise to the client's oldest certificate that still has money on it.
      const left = new Map(certs.map((c) => [c.id, Number(c.amount ?? 0)]));
      for (const c of certs) c.paid = [];
      for (const r of (pays.data ?? []) as any[]) {
        const a = r.appointments; if (!a) continue;
        const amount = Number(r.amount ?? 0); if (!amount) continue;
        const named = certs.find((c) => c.id === Number(a.custom_fields?.certificate_id));
        const own = certs.filter((c) => c.client_id === a.client_id && new Date(c.created_at) <= new Date(r.payment_date ?? a.start_time ?? Date.now()));
        const target = named ?? own.find((c) => (left.get(c.id) ?? 0) > 0) ?? own[own.length - 1];
        if (!target) continue;
        target.paid!.push({ at: r.payment_date ?? a.start_time, amount, appointment_id: a.id, note: a.service_type ?? undefined });
        left.set(target.id, (left.get(target.id) ?? 0) - amount);
      }
      return certs.reverse();
    },
  });
}

/** Everything spent from a certificate: payments by certificate plus spending entered by hand, each booking once. */
export function certUses(c: CertRow, x: CertExtra | undefined): CertUse[] {
  const manual = x?.used ?? [];
  const fromPayments = (c.paid ?? []).filter((p) => !manual.some((m) => m.appointment_id != null && m.appointment_id === p.appointment_id));
  return [...fromPayments, ...manual].sort((a, b) => a.at.localeCompare(b.at));
}

export function certState(c: CertRow, x: CertExtra | undefined) {
  const amount = Number(c.amount ?? 0);
  const used = certUses(c, x).reduce((a, u) => a + Number(u.amount || 0), 0);
  const balance = Math.max(0, Math.round((amount - used) * 100) / 100);
  const expires = x?.expires ?? new Date(new Date(c.created_at).getTime() + 365 * 864e5).toISOString().slice(0, 10);
  const expired = new Date(`${expires}T23:59:59`).getTime() < Date.now();
  const status: "active" | "partly" | "redeemed" | "expired" = balance <= 0 ? "redeemed" : expired ? "expired" : balance < amount ? "partly" : "active";
  return { amount, balance, expires, status };
}

export const CERT_PILL: Record<string, string> = {
  active: "border-accent/50 bg-accent/10 text-accent",
  partly: "border-amber-400/50 bg-amber-400/10 text-amber-300",
  redeemed: "border-border text-muted-foreground",
  expired: "border-destructive/40 text-destructive",
};

/** A gift certificate as on the landing: amount, for whom, the wish, number and validity. */
export function GiftCert({ c, x, compact, className, onClick }: { c: CertRow; x?: CertExtra; compact?: boolean; className?: string; onClick?: () => void }) {
  const { t } = useTranslation();
  const s = certState(c, x);
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick}
      className={cn("relative flex w-full flex-col justify-between overflow-hidden rounded-[22px] border border-[#3c4a22] p-5 text-left transition-transform",
        "bg-[radial-gradient(120%_140%_at_100%_0,#2c3a12_0,#121410_55%)]", onClick && "hover:-translate-y-0.5 hover:border-accent/60",
        compact ? "aspect-[1.75]" : "aspect-[1.6]", s.status === "redeemed" || s.status === "expired" ? "opacity-60" : "", className)}>
      <div className="flex items-start justify-between text-[10.5px] font-semibold uppercase leading-snug tracking-[.14em] text-[#a8b88a]">
        <span>{t("cert.title")}</span>
        <span className="flex shrink-0 items-center gap-1">
          {x?.gift && <span title={t("cert.studioGift")} className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] normal-case tracking-normal text-accent"><Gift className="h-3 w-3" />{!compact && <span className="hidden min-[420px]:inline md:hidden xl:inline">{t("cert.giftShort")}</span>}</span>}
          <span className={cn("rounded-full border px-2 py-0.5 text-[10px] normal-case tracking-normal", CERT_PILL[s.status])}>{t(`cert.st.${s.status}`)}</span>
        </span>
      </div>
      <div>
        <div className={cn("font-mono font-semibold leading-none tracking-tight text-accent", compact ? "text-3xl" : "text-5xl")}>{formatMoney(s.balance, undefined, 0)}</div>
        {s.balance !== s.amount && <div className="mt-1 font-mono text-[11px] text-[#8b9870]">{t("cert.ofAmount", { amount: formatMoney(s.amount, undefined, 0) })}</div>}
        <div className="mt-2 text-sm text-[#d9e3c6]">{t("cert.for")}<b className="block truncate text-base text-white">{c.clients?.name ?? "—"}</b></div>
        {x?.note && !compact && <q className="mt-2 block truncate text-xs italic text-[#a8b88a]">{x.note}</q>}
      </div>
      <div className="flex justify-between gap-2 font-mono text-[10.5px] text-[#8b9870]">
        <span>№ {c.certificate_number ?? c.id}</span>
        <span>{t("cert.validUntil", { date: new Date(`${s.expires}T12:00:00`).toLocaleDateString(currentLocaleTag(), { day: "2-digit", month: "2-digit", year: "numeric" }) })}</span>
      </div>
    </Tag>
  );
}
