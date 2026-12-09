import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import i18n from "i18next";
import { Cake, Check, Gift, MapPin, Percent, Settings2, Ticket } from "lucide-react";
import { db } from "@/shared/api/db";
import { useMembership, isManager } from "@/shared/api/organization";
import { useOrgSection, useSaveOrgSection } from "@/shared/api/orgSettings";
import { currentLocaleTag } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { toast } from "@/shared/ui/use-toast";
import { tierName } from "@/modules/loyalty/lib/loyalty";
import { IssueCertificateDialog } from "@/modules/loyalty/pages/CertificatesPage";
import { ChannelPicker } from "@/modules/chats/components/ChannelIcon";
import { appendMessages, channelLink, channelsOf, newMsgId, type Channel } from "@/modules/chats/lib/chat";
import { clientLang } from "@/modules/appointments/lib/requests";

/** What a client gets for their birthday, by loyalty tier ("none" = no card). The owner can change it. */
export type GiftKind = "discount" | "certificate" | "gift" | "message";
export interface GiftRule { kind: GiftKind; value?: number }
export const GIFT_TIERS = ["none", "silver", "gold", "black", "superior"] as const;
export const DEFAULT_GIFTS: Record<string, GiftRule> = {
  none: { kind: "discount", value: 10 },
  silver: { kind: "discount", value: 15 },
  gold: { kind: "certificate", value: 50 },
  black: { kind: "certificate", value: 100 },
  superior: { kind: "gift" },
};
export const useGiftRules = () => useOrgSection<Record<string, GiftRule>>("birthday_gifts", DEFAULT_GIFTS).data;

interface Person {
  id: number; name: string; phone: string | null; email: string | null; messenger_app: string | null; messenger_username: string | null;
  communication_language: string | null; date_of_birth: string | null; custom_fields: Record<string, unknown> | null;
  client_cards: { card_type: string | null } | { card_type: string | null }[] | null;
}
interface Done { kind: GiftKind; value?: number; how?: "delivery" | "visit"; at: string }

const cardOf = (c: Person | undefined) => {
  const cc = Array.isArray(c?.client_cards) ? c?.client_cards[0] : c?.client_cards;
  return (cc?.card_type ?? "").toLowerCase() || "none";
};

/** Birthday of one client: the gift their tier gets (discount, certificate, gift set), sent and remembered for this year. */
export function BirthdayDialog({ clientId, onClose }: { clientId: number; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const rules = useGiftRules();
  const studio = me?.org.name ?? "";
  const year = new Date().getFullYear();
  const q = useQuery({
    queryKey: ["birthday-client", clientId],
    queryFn: async () => {
      const [c, next] = await Promise.all([
        db.from("clients").select("id, name, phone, email, messenger_app, messenger_username, communication_language, date_of_birth, custom_fields, client_cards(card_type)").eq("id", clientId).single(),
        db.from("appointments").select("id, start_time, service_type, special_instructions").eq("client_id", clientId)
          .gte("start_time", new Date().toISOString()).not("status", "in", "(canceled,cancelled,no_show,completed)").order("start_time").limit(1),
      ]);
      if (c.error) throw c.error;
      return { c: c.data as unknown as Person, next: ((next.data ?? [])[0] ?? null) as { id: number; start_time: string; service_type: string | null; special_instructions: string | null } | null };
    },
  });
  const c = q.data?.c;
  const tier = cardOf(c);
  const [kind, setKind] = useState<GiftKind>("discount");
  const [value, setValue] = useState("");
  const [how, setHow] = useState<"delivery" | "visit">("visit");
  const [address, setAddress] = useState("");
  const [ch, setCh] = useState<Channel>("app");
  const [text, setText] = useState("");
  const [edited, setEdited] = useState(false);
  const [cert, setCert] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const options = useMemo(() => (c ? channelsOf(c) : []), [c]);
  const cf = (c?.custom_fields ?? {}) as { address?: string; birthday?: Record<string, Done> };
  const done = cf.birthday?.[String(year)];

  useEffect(() => {
    if (!c) return;
    const r = rules[tier] ?? rules.none ?? DEFAULT_GIFTS.none;
    setKind(r.kind); setValue(r.value != null ? String(r.value) : "");
    setAddress(cf.address ?? ""); setCh(options[0] ?? "app");
    setHow(q.data?.next ? "visit" : "delivery");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, tier]);

  const lang = clientLang(c as never);
  const first = (c?.name ?? "").split(/\s+/)[0];
  const until = new Date(Date.now() + 30 * 864e5).toLocaleDateString(({ ru: "ru-RU", de: "de-AT", en: "en-GB", uk: "uk-UA" } as Record<string, string>)[lang] ?? "en-GB", { day: "numeric", month: "long" });
  const draft = useMemo(() => {
    const T = i18n.getFixedT(lang);
    const nextWhen = q.data?.next ? new Date(q.data.next.start_time).toLocaleDateString(({ ru: "ru-RU", de: "de-AT", en: "en-GB", uk: "uk-UA" } as Record<string, string>)[lang] ?? "en-GB", { day: "numeric", month: "long" }) : "";
    const key = kind === "discount" ? "bday.msg.discount" : kind === "certificate" ? "bday.msg.certificate" : kind === "gift" ? (how === "visit" && nextWhen ? "bday.msg.giftVisit" : "bday.msg.giftDelivery") : "bday.msg.plain";
    return T(key, { name: first, value, until, when: nextWhen, studio });
  }, [lang, kind, value, how, first, until, studio, q.data?.next]);
  useEffect(() => { if (!edited) setText(draft); }, [draft, edited]);

  const mark = async (extra: Partial<Done>) => {
    const fresh = await db.from("clients").select("custom_fields").eq("id", clientId).single();
    const base = ((fresh.data as { custom_fields: Record<string, unknown> | null } | null)?.custom_fields ?? {}) as typeof cf;
    const next = { ...base, ...(address.trim() ? { address: address.trim() } : {}), birthday: { ...(base.birthday ?? {}), [String(year)]: { kind, ...(value ? { value: Number(value) } : {}), ...extra, at: new Date().toISOString() } } };
    const { error } = await db.from("clients").update({ custom_fields: next }).eq("id", clientId);
    if (error) throw error;
  };

  const send = async () => {
    if (!c) return;
    setBusy(true);
    try {
      const link = channelLink(ch, c, text, studio);
      if (link) window.open(link, "_blank", "noopener"); else await navigator.clipboard?.writeText(text).catch(() => undefined);
      await appendMessages(c.id, [{ id: newMsgId(), at: new Date().toISOString(), dir: "out", ch, text }]);
      if (kind === "gift" && how === "visit" && q.data?.next) {
        const n = q.data.next, note = t("bday.visitNote");
        if (!(n.special_instructions ?? "").includes(note)) {
          await db.from("appointments").update({ special_instructions: [n.special_instructions, note].filter(Boolean).join("\n") }).eq("id", n.id);
        }
      }
      await mark(kind === "gift" ? { how } : {});
      toast({ title: t("bday.sent"), description: link ? undefined : t("req.copied") });
      qc.invalidateQueries({ queryKey: ["birthday-client", clientId] });
      qc.invalidateQueries({ queryKey: ["birthdays"] });
      onClose();
    } catch (e) {
      toast({ title: t("common.error"), description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const age = c?.date_of_birth && Number(c.date_of_birth.slice(0, 4)) > 1900 ? year - Number(c.date_of_birth.slice(0, 4)) : null;
  const icon = { discount: Percent, certificate: Ticket, gift: Gift, message: Cake } as const;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Cake className="h-5 w-5 text-accent" />{c?.name ?? "…"}</DialogTitle>
          <DialogDescription>
            {c?.date_of_birth ? new Date(c.date_of_birth + "T12:00:00").toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "long" }) : ""}
            {age ? ` · ${t("bday.turns", { count: age })}` : ""} · {tier === "none" ? t("bday.noCard") : tierName(tier)}
          </DialogDescription>
        </DialogHeader>
        {!c ? <p className="text-sm text-muted-foreground">{t("common.loading")}</p> : (
          <div className="space-y-4">
            {done && (
              <p className="flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm">
                <Check className="h-4 w-4 text-accent" />{t("bday.done", { what: t(`bday.kind.${done.kind}`), when: new Date(done.at).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short" }) })}
              </p>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium">{t("bday.suggest", { tier: tier === "none" ? t("bday.noCard") : tierName(tier) })}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(["discount", "certificate", "gift", "message"] as GiftKind[]).map((k) => {
                  const I = icon[k];
                  return (
                    <button key={k} type="button" onClick={() => { setKind(k); if (k === "discount" && !value) setValue("10"); if (k === "certificate" && !value) setValue("50"); }}
                      className={cn("flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-xs transition-colors", kind === k ? "border-accent bg-accent/10 text-foreground" : "text-muted-foreground hover:border-foreground/40")}>
                      <I className="h-5 w-5" />{t(`bday.kind.${k}`)}
                    </button>
                  );
                })}
              </div>
            </div>

            {(kind === "discount" || kind === "certificate") && (
              <div className="flex items-center gap-2">
                <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ""))} className="w-28 font-mono" />
                <span className="text-sm text-muted-foreground">{kind === "discount" ? t("bday.pctNext") : "€"}</span>
              </div>
            )}

            {kind === "certificate" && (
              <Button variant="outline" className="w-full gap-2" onClick={() => setCert(true)}><Ticket className="h-4 w-4" />{t("bday.issueCert", { value })}</Button>
            )}

            {kind === "gift" && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setHow("visit")} disabled={!q.data?.next}
                    className={cn("rounded-xl border px-3 py-2 text-left text-sm disabled:opacity-40", how === "visit" ? "border-accent bg-accent/10" : "hover:border-foreground/40")}>
                    <span className="font-medium">{t("bday.atVisit")}</span>
                    <span className="block text-xs text-muted-foreground">
                      {q.data?.next ? new Date(q.data.next.start_time).toLocaleString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : t("bday.noVisit")}
                    </span>
                  </button>
                  <button type="button" onClick={() => setHow("delivery")}
                    className={cn("rounded-xl border px-3 py-2 text-left text-sm", how === "delivery" ? "border-accent bg-accent/10" : "hover:border-foreground/40")}>
                    <span className="font-medium">{t("bday.delivery")}</span>
                    <span className="block text-xs text-muted-foreground">{t("bday.deliveryHint")}</span>
                  </button>
                </div>
                {how === "delivery" && (
                  <div className="relative">
                    <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t("bday.address")} className="pl-9" />
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium">{t("bday.message")}</p>
              <Textarea rows={5} value={text} onChange={(e) => { setText(e.target.value); setEdited(true); }} />
              <ChannelPicker options={options} value={ch} onChange={setCh} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isManager(me?.role) && (
                <Button variant="ghost" size="sm" className="mr-auto gap-1.5 text-muted-foreground" onClick={() => setRulesOpen(true)}><Settings2 className="h-4 w-4" />{t("bday.rules")}</Button>
              )}
              <Button onClick={send} disabled={busy || !text.trim() || (kind === "gift" && how === "delivery" && !address.trim())} className="gap-2">
                <Gift className="h-4 w-4" />{t("bday.send")}
              </Button>
            </div>
          </div>
        )}
        {cert && c && (
          <IssueCertificateDialog open={cert} onOpenChange={setCert} clientId={c.id} defaultAmount={Number(value) || 50}
            defaultFrom={studio} defaultNote={t("bday.certNote")} defaultGift onIssued={() => setCert(false)} />
        )}
        {rulesOpen && <GiftRules onClose={() => setRulesOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

/** The owner's rules: which gift each loyalty tier gets on their birthday. */
function GiftRules({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const rules = useGiftRules();
  const save = useSaveOrgSection();
  const [draft, setDraft] = useState<Record<string, GiftRule>>(() => ({ ...DEFAULT_GIFTS, ...rules }));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("bday.rules")}</DialogTitle>
          <DialogDescription>{t("bday.rulesHint")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {GIFT_TIERS.map((tier) => {
            const r = draft[tier] ?? DEFAULT_GIFTS.none;
            return (
              <div key={tier} className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2">
                <span className="w-24 text-sm font-medium">{tier === "none" ? t("bday.noCard") : tierName(tier)}</span>
                <select value={r.kind} onChange={(e) => setDraft({ ...draft, [tier]: { kind: e.target.value as GiftKind, value: r.value } })}
                  className="h-9 rounded-md border bg-background px-2 text-sm">
                  {(["discount", "certificate", "gift", "message"] as GiftKind[]).map((k) => <option key={k} value={k}>{t(`bday.kind.${k}`)}</option>)}
                </select>
                {(r.kind === "discount" || r.kind === "certificate") && (
                  <span className="flex items-center gap-1">
                    <Input inputMode="decimal" value={r.value ?? ""} onChange={(e) => setDraft({ ...draft, [tier]: { ...r, value: Number(e.target.value.replace(",", ".")) || undefined } })} className="h-9 w-20 font-mono" />
                    <span className="text-sm text-muted-foreground">{r.kind === "discount" ? "%" : "€"}</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={save.isPending} onClick={() => save.mutate({ key: "birthday_gifts", value: draft }, {
            onSuccess: () => { toast({ title: t("common.saved") }); onClose(); },
            onError: (e) => toast({ title: t("common.error"), description: (e as Error).message, variant: "destructive" }),
          })}>{t("common.save")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
