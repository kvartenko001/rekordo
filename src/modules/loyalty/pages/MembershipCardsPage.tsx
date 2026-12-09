import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Search } from "lucide-react";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag } from "@/shared/lib/money";
import { supabase } from "@/shared/api/supabase/client";
import { CountUp } from "@/shared/ui/count-up";
import { TIERS, tierName } from "@/modules/loyalty/lib/loyalty";

interface Member { card_id: number; id: number; name: string; phone: string | null; email: string | null; card_type: string; discount: number; since: string }

/** Loyalty cards: one dark pass per tier with its members; every member opens their client card. */
export default function MembershipCardsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [tier, setTier] = useState<string>("all");
  const [q, setQ] = useState("");
  const cards = useQuery({
    queryKey: ["loyalty-members"],
    queryFn: async () => {
      const { data, error } = await supabase.from("client_cards")
        .select("id, card_type, discount_percentage, created_at, clients(id, name, phone, email)").order("created_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as any[]).filter((c) => c.clients && c.card_type).map((c): Member => ({
        card_id: c.id, id: c.clients.id, name: c.clients.name, phone: c.clients.phone, email: c.clients.email,
        card_type: String(c.card_type).toLowerCase(), discount: c.discount_percentage ?? 0, since: c.created_at,
      }));
    },
  });
  const members = cards.data ?? [];
  const types = useMemo(() => {
    const present = Array.from(new Set(members.map((m) => m.card_type)));
    const known = TIERS.map((x) => x.type as string).filter((x) => present.includes(x) || ["silver", "black", "superior"].includes(x));
    return [...known, ...present.filter((x) => !known.includes(x))];
  }, [members]);
  const list = members.filter((m) => (tier === "all" || m.card_type === tier) && (!q || `${m.name} ${m.phone ?? ""}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <div className="container mx-auto space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{t("nav.loyalty")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("pages.loyalty.members", { count: members.length })}</p>
      </div>

      <div className="rk-swipe grid-cols-1 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {types.map((type) => {
          const n = members.filter((m) => m.card_type === type).length;
          const disc = members.find((m) => m.card_type === type)?.discount ?? TIERS.find((x) => x.type === type)?.discount ?? 0;
          const on = tier === type;
          return (
            <button key={type} type="button" onClick={() => setTier(on ? "all" : type)}
              className={cn("relative flex aspect-[1.55] flex-col overflow-hidden rounded-[22px] border bg-[#0b0b0c] p-5 text-left text-white transition-all hover:-translate-y-0.5",
                on ? "border-accent shadow-[0_0_0_1px_hsl(var(--accent)/.5),0_0_36px_-12px_hsl(var(--accent))]" : "border-[#2e2e33]")}>
              <div className="flex items-center justify-between text-sm font-bold">Rekordo<span className="h-2 w-2 rounded-full bg-accent shadow-[0_0_10px_hsl(var(--accent))]" /></div>
              <div className="mt-4 text-[32px] font-extrabold leading-none tracking-tight">{tierName(type)}<span className="text-accent">.</span></div>
              <dl className="mt-auto grid grid-cols-2 gap-3">
                <div><dt className="text-[9.5px] uppercase tracking-wider text-white/45">{t("loy.members")}</dt><dd className="mt-1 font-mono text-2xl font-semibold"><CountUp value={n} /></dd></div>
                <div><dt className="text-[9.5px] uppercase tracking-wider text-white/45">{t("loy.discount")}</dt><dd className="mt-1 font-mono text-2xl font-semibold text-accent">{disc} %</dd></div>
              </dl>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-auto sm:min-w-[220px] sm:flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("vf.searchClient")} className="pl-9" />
        </div>
        <div className="rk-chips flex w-full gap-2 sm:w-auto">
          {["all", ...types].map((x) => (
            <button key={x} type="button" onClick={() => setTier(x)}
              className={cn("rounded-full border px-3 py-1.5 text-sm", tier === x ? "border-accent bg-accent text-accent-foreground" : "hover:border-foreground/40")}>
              {x === "all" ? t("cert.all") : tierName(x)}
            </button>
          ))}
        </div>
      </div>

      {cards.isLoading ? <p className="py-10 text-center text-muted-foreground">{t("common.loading")}</p>
        : list.length === 0 ? <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">{t("loy.none")}</p> : (
          <div className="grid-cols-1 grid gap-2 md:grid-cols-2">
            {list.map((m) => (
              <button key={m.card_id} type="button" onClick={() => navigate(`/clients?open=${m.id}`)}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-[14px] border bg-card px-3.5 py-3 text-left hover:border-foreground/35">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-muted text-xs font-semibold">{m.name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase()}</span>
                <span className="min-w-0"><b className="block truncate text-sm">{m.name}</b>
                  <small className="block truncate text-xs text-muted-foreground">{m.phone ?? m.email ?? ""} · {t("loy.memberSince", { date: new Date(m.since).toLocaleDateString(currentLocaleTag(), { month: "short", year: "numeric" }) })}</small></span>
                <span className="rounded-full border border-accent/50 bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent">{tierName(m.card_type)} · {m.discount}%</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
    </div>
  );
}
