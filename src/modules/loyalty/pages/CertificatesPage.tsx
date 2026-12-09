import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, ExternalLink, Gift, Minus, Plus, Search, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Card } from "@/shared/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/shared/ui/command";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/shared/ui/alert-dialog";
import { supabase } from "@/shared/api/supabase/client";
import { useSaveOrgSection } from "@/shared/api/orgSettings";
import { cn } from "@/shared/lib/utils";
import { formatMoney, currentLocaleTag } from "@/shared/lib/money";
import { CountUp } from "@/shared/ui/count-up";
import { CERT_PILL, GiftCert, certState, certUses, isStudioGift, useCertExtras, useCertificates, type CertExtra } from "@/modules/loyalty/lib/loyalty";
import { useMembership } from "@/shared/api/organization";
import { BookingSheet } from "@/modules/appointments/components/BookingSheet";

const FILTERS = ["all", "active", "partly", "redeemed", "expired"] as const;

/** Gift certificates on their own: sold, still to spend, every certificate as a card; ?open=<id> opens one. */
export default function CertificatesPage() {
  const { t } = useTranslation();
  const certs = useCertificates();
  const extras = useCertExtras();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [kind, setKind] = useState<"all" | "sold" | "gift">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const id = Number(params.get("open"));
    if (id) { setOpen(id); setParams({}, { replace: true }); }
    if (params.get("new")) { setCreating(true); setParams({}, { replace: true }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const rows = (certs.data ?? []).map((c) => ({ c, s: certState(c, extras[String(c.id)]), gift: isStudioGift(extras[String(c.id)]) }));
  const sold = rows.filter((r) => !r.gift).reduce((a, r) => a + r.s.amount, 0);
  const gifted = rows.filter((r) => r.gift).reduce((a, r) => a + r.s.amount, 0);
  const giftCount = rows.filter((r) => r.gift).length;
  const left = rows.filter((r) => r.s.status !== "expired").reduce((a, r) => a + r.s.balance, 0);
  const shown = rows.filter((r) => (filter === "all" || r.s.status === filter)
    && (kind === "all" || (kind === "gift") === r.gift)
    && (!q || `${r.c.certificate_number ?? ""} ${r.c.clients?.name ?? ""}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <div className="container mx-auto space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{t("nav.certificates")}</h1>
          <p className="text-sm text-muted-foreground sm:text-base">{t("cert.subtitle")}</p>
        </div>
        <Button onClick={() => setCreating(true)} className="rk-fab w-full gap-2 sm:w-auto"><Plus className="h-4 w-4" />{t("cert.issue")}</Button>
      </div>

      <div className="rk-kpis grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={t("cert.sold")} value={<CountUp value={sold} format={(n) => formatMoney(n, undefined, 0)} />} sub={t("rep.certCount", { count: rows.length - giftCount })} />
        <Stat label={t("cert.gifted")} value={<CountUp value={gifted} format={(n) => formatMoney(n, undefined, 0)} />} sub={`${t("cert.fromStudio")} · ${t("rep.certCount", { count: giftCount })}`} />
        <Stat label={t("cert.left")} value={<CountUp value={left} format={(n) => formatMoney(n, undefined, 0)} />} accent />
        <Stat label={t("cert.count")} value={<CountUp value={rows.length} />} />
        <Stat label={t("cert.activeCount")} value={<CountUp value={rows.filter((r) => r.s.status === "active" || r.s.status === "partly").length} />} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-auto sm:min-w-[220px] sm:flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("cert.search")} className="pl-9" />
        </div>
        <div className="rk-chips flex w-full gap-2 sm:w-auto">
          {FILTERS.map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)}
              className={cn("rounded-full border px-3 py-1.5 text-sm", filter === f ? "border-accent bg-accent text-accent-foreground" : "hover:border-foreground/40")}>
              {f === "all" ? t("cert.all") : t(`cert.st.${f}`)}
            </button>
          ))}
        </div>
        <div className="grid w-full grid-cols-3 rounded-full border p-0.5 sm:ml-auto sm:inline-flex sm:w-auto">
          {(["all", "sold", "gift"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)}
              className={cn("truncate rounded-full px-3 py-1 text-sm", kind === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
              {k === "all" ? t("cert.kindAll") : k === "sold" ? t("cert.kindSold") : <><span className="sm:hidden">{t("cert.kindGiftShort")}</span><span className="hidden sm:inline">{t("cert.kindGift")}</span></>}
            </button>
          ))}
        </div>
      </div>

      {certs.isLoading ? <p className="py-10 text-center text-muted-foreground">{t("common.loading")}</p>
        : shown.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">
            <Gift className="mx-auto mb-3 h-8 w-8" />{rows.length ? t("cert.noMatch") : t("cert.none")}
          </div>
        ) : (
          <div className="rk-swipe grid-cols-1 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map(({ c }) => <GiftCert key={c.id} c={c} x={extras[String(c.id)]} onClick={() => setOpen(c.id)} />)}
          </div>
        )}

      <CertificateDialog id={open} onClose={() => setOpen(null)} />
      <IssueCertificateDialog open={creating} onOpenChange={setCreating} onIssued={(id) => setOpen(id)} />
    </div>
  );
}

function Stat({ label, value, accent, sub, className }: { label: string; value: React.ReactNode; accent?: boolean; sub?: string; className?: string }) {
  return (
    <Card className={cn("p-4", className)}>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-2 font-mono text-2xl font-semibold tabular-nums", accent && "text-accent")}>{value}</p>
      {sub && <p className="mt-1 text-[11px] text-muted-foreground">{sub}</p>}
    </Card>
  );
}

/** One certificate: the card, who it belongs to, balance, validity, history of use; spend from it, change it or delete it. */
export function CertificateDialog({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const certs = useCertificates();
  const extras = useCertExtras();
  const save = useSaveOrgSection();
  const c = certs.data?.find((x) => x.id === id) ?? null;
  const x = c ? extras[String(c.id)] ?? {} : {};
  const s = c ? certState(c, x) : null;
  const [spend, setSpend] = useState("");
  const [edit, setEdit] = useState<CertExtra | null>(null);
  const [del, setDel] = useState(false);
  const [visit, setVisit] = useState<number | null>(null);
  const uses = c ? certUses(c, x) : [];
  useEffect(() => { setSpend(""); setEdit(null); }, [id]);

  const put = (value: CertExtra, ok: string) => c && save.mutate({ key: "certificates", value: { [String(c.id)]: value } }, {
    onSuccess: () => toast.success(ok), onError: (e) => toast.error((e as Error).message || t("pay.saveFailed")),
  });
  const doSpend = () => {
    if (!c || !s) return;
    const n = Math.min(s.balance, Math.max(0, Number(spend.replace(",", ".")) || 0));
    if (!n) return;
    put({ ...x, used: [...(x.used ?? []), { at: new Date().toISOString(), amount: n }] }, t("cert.spent", { amount: formatMoney(n, undefined, 0) }));
    setSpend("");
  };
  const remove = async () => {
    if (!c) return;
    const { error } = await supabase.from("client_certificates").delete().eq("id", c.id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["certificates"] });
    toast.success(t("cert.deleted")); setDel(false); onClose();
  };

  return (
    <Dialog open={id != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        {!c || !s ? <p className="py-10 text-center text-muted-foreground">{t("common.loading")}</p> : (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="flex items-center gap-2">№ {c.certificate_number ?? c.id}
                <span className={cn("rounded-full border px-2 py-0.5 text-xs font-semibold", CERT_PILL[s.status])}>{t(`cert.st.${s.status}`)}</span>
              </DialogTitle>
              <DialogDescription>{t("cert.issuedOn", { date: new Date(c.created_at).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "long", year: "numeric" }) })}</DialogDescription>
            </DialogHeader>
            <div className="grid-cols-1 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,.9fr)]">
              <GiftCert c={c} x={x} />
              <div className="space-y-3">
                {c.clients && (
                  <button type="button" onClick={() => { onClose(); navigate(`/clients?open=${c.clients!.id}`); }}
                    className="flex w-full items-center gap-3 rounded-[14px] border bg-card px-3.5 py-3 text-left hover:border-foreground/35">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-muted text-xs font-semibold">{c.clients.name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase()}</span>
                    <span className="min-w-0 flex-1"><b className="block truncate text-sm">{c.clients.name}</b><small className="text-xs text-muted-foreground">{c.clients.phone}</small></span>
                    <ExternalLink className="h-4 w-4 text-muted-foreground" />
                  </button>
                )}
                <div className="rounded-[14px] border bg-card p-3.5">
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{t("cert.balance")}</p>
                  <p className="mt-1 font-mono text-2xl font-semibold">{formatMoney(s.balance, undefined, 0)} <span className="text-sm text-muted-foreground">/ {formatMoney(s.amount, undefined, 0)}</span></p>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"><i className="block h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${s.amount ? (s.balance / s.amount) * 100 : 0}%` }} /></span>
                  {s.balance > 0 && (
                    <div className="mt-3 flex gap-1.5">
                      <Input inputMode="decimal" value={spend} onChange={(e) => setSpend(e.target.value)} onKeyDown={(e) => e.key === "Enter" && doSpend()} placeholder={t("cert.spendPh")} className="h-9 font-mono" />
                      <Button size="sm" className="h-9 gap-1" onClick={doSpend} disabled={!spend || save.isPending}><Minus className="h-3.5 w-3.5" />{t("cert.spend")}</Button>
                    </div>
                  )}
                </div>
                {edit ? (
                  <div className="space-y-2 rounded-[14px] border bg-card p-3.5">
                    <KindSwitch gift={!!edit.gift} onChange={(g) => setEdit({ ...edit, gift: g })} />
                    <label className="block space-y-1"><span className="text-xs text-muted-foreground">{t("cert.validTo")}</span><Input type="date" value={edit.expires ?? s.expires} onChange={(e) => setEdit({ ...edit, expires: e.target.value })} /></label>
                    <label className="block space-y-1"><span className="text-xs text-muted-foreground">{t("cert.from")}</span><Input value={edit.from ?? ""} onChange={(e) => setEdit({ ...edit, from: e.target.value })} placeholder="Lucas" /></label>
                    <label className="block space-y-1"><span className="text-xs text-muted-foreground">{t("cert.note")}</span><Input value={edit.note ?? ""} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder={t("cert.notePh")} /></label>
                    <div className="flex justify-end gap-1.5 pt-1">
                      <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>{t("common.cancel")}</Button>
                      <Button size="sm" onClick={() => { put({ ...x, ...edit }, t("sf.saved")); setEdit(null); }}>{t("sf.save")}</Button>
                    </div>
                  </div>
                ) : (
                  <dl className="space-y-1.5 rounded-[14px] border bg-card p-3.5 text-sm">
                    <Row k={t("cert.kind")} v={x.gift ? t("cert.studioGift") : t("cert.kindSoldOne")} />
                    <Row k={t("cert.validTo")} v={new Date(`${s.expires}T12:00:00`).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "long", year: "numeric" })} />
                    <Row k={t("cert.from")} v={x.from || "—"} />
                    <Row k={t("cert.note")} v={x.note || "—"} />
                    <div className="flex justify-between pt-1.5">
                      <button type="button" onClick={() => setDel(true)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"><Trash2 className="h-3.5 w-3.5" />{t("docs.delete")}</button>
                      <button type="button" onClick={() => setEdit({ expires: s.expires, from: x.from, note: x.note, gift: x.gift })} className="text-xs font-medium text-accent hover:underline">{t("common.edit")}</button>
                    </div>
                  </dl>
                )}
              </div>
            </div>
            <section>
              <h4 className="mb-2 text-sm font-semibold">{t("cert.history")}</h4>
              {uses.length === 0 ? <p className="rounded-[14px] border border-dashed p-4 text-center text-sm text-muted-foreground">{t("cert.notUsed")}</p> : (
                <div className="grid gap-1.5">
                  {[...uses].reverse().map((u, i) => (
                    <button key={i} type="button" disabled={!u.appointment_id} onClick={() => setVisit(u.appointment_id ?? null)}
                      className="flex items-center justify-between rounded-[12px] border bg-card px-3.5 py-2.5 text-left text-sm enabled:hover:border-foreground/35">
                      <span>{new Date(u.at).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short", year: "numeric" })}{u.note ? ` · ${u.note}` : ""}{!u.appointment_id ? ` · ${t("cert.byHand")}` : ""}</span>
                      <b className="font-mono">−{formatMoney(u.amount, undefined, 0)}</b>
                    </button>
                  ))}
                </div>
              )}
              <BookingSheet open={visit != null} appointmentId={visit} onOpenChange={(o) => !o && setVisit(null)} onSaved={() => qc.invalidateQueries({ queryKey: ["certificates"] })} />
            </section>
            <AlertDialog open={del} onOpenChange={setDel}>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>{t("cert.deleteTitle", { n: c.certificate_number ?? c.id })}</AlertDialogTitle><AlertDialogDescription>{t("cert.deleteText")}</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel><AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{t("docs.delete")}</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Sold to a client or given by the studio. */
function KindSwitch({ gift, onChange }: { gift: boolean; onChange: (gift: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1.5">
      <span className="block text-xs text-muted-foreground">{t("cert.kind")}</span>
      <div className="grid grid-cols-2 gap-1 rounded-[12px] border p-1">
        {[false, true].map((g) => (
          <button key={String(g)} type="button" onClick={() => onChange(g)}
            className={cn("flex items-center justify-center gap-1.5 rounded-[9px] px-2 py-2 text-sm", gift === g ? "bg-accent font-semibold text-accent-foreground" : "text-muted-foreground hover:text-foreground")}>
            {g ? <Gift className="h-3.5 w-3.5" /> : <Wallet className="h-3.5 w-3.5" />}{g ? t("cert.studioGift") : t("cert.kindSoldOne")}
          </button>
        ))}
      </div>
      {gift && <p className="text-[11px] text-muted-foreground">{t("cert.giftHint")}</p>}
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="truncate text-right">{v}</dd></div>;

/** Issue a certificate: who it's for, the amount, how long it's valid, from whom and a wish. */
export function IssueCertificateDialog({ open, onOpenChange, onIssued, clientId, defaultAmount, defaultFrom, defaultNote, defaultGift }: {
  open: boolean; onOpenChange: (o: boolean) => void; onIssued?: (id: number) => void; clientId?: number;
  defaultAmount?: number; defaultFrom?: string; defaultNote?: string; defaultGift?: boolean;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const save = useSaveOrgSection();
  const certs = useCertificates();
  const [clients, setClients] = useState<{ id: number; name: string; phone: string | null }[]>([]);
  const [who, setWho] = useState<number | null>(clientId ?? null);
  const [pick, setPick] = useState(false);
  const [amount, setAmount] = useState("");
  const [expires, setExpires] = useState("");
  const [from, setFrom] = useState("");
  const [note, setNote] = useState("");
  const [gift, setGift] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: me } = useMembership();
  const studio = me?.org.name ?? "";
  const pickGift = (g: boolean) => {
    setGift(g);
    if (g && !from.trim()) setFrom(studio);
    if (!g && from === studio) setFrom("");
  };
  const nextNo = useMemo(() => {
    const max = Math.max(0, ...(certs.data ?? []).map((c) => Number((c.certificate_number ?? "").replace(/[^\d]/g, "")) || 0));
    return `GC-${String(max + 1).padStart(4, "0")}`;
  }, [certs.data]);

  useEffect(() => {
    if (!open) return;
    setWho(clientId ?? null); setAmount(defaultAmount ? String(defaultAmount) : ""); setFrom(defaultFrom ?? ""); setNote(defaultNote ?? ""); setGift(!!defaultGift);
    setExpires(new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10));
    supabase.from("clients").select("id, name, phone").order("name").then(({ data }) => setClients((data ?? []) as typeof clients));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clientId]);

  const issue = async () => {
    const n = Number(amount.replace(",", "."));
    if (!who || !n) { toast.error(t("cert.fill")); return; }
    setBusy(true);
    const { data, error } = await supabase.from("client_certificates").insert({ client_id: who, certificate_number: nextNo, amount: n } as never).select("id").single();
    if (error) { setBusy(false); toast.error(error.message); return; }
    const id = (data as { id: number }).id;
    await save.mutateAsync({ key: "certificates", value: { [String(id)]: { expires, from: from.trim() || undefined, note: note.trim() || undefined, gift: gift || undefined } } }).catch(() => undefined);
    qc.invalidateQueries({ queryKey: ["certificates"] });
    setBusy(false);
    toast.success(t("cert.issued", { n: nextNo }));
    onOpenChange(false);
    onIssued?.(id);
  };
  const person = clients.find((c) => c.id === who);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>{t("cert.issue")}</DialogTitle>
          <DialogDescription>№ {nextNo}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <KindSwitch gift={gift} onChange={pickGift} />
          <label className="block space-y-1.5"><span className="text-xs text-muted-foreground">{t("cert.forWhom")}</span>
            <Popover open={pick} onOpenChange={setPick}>
              <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" className="h-11 w-full justify-between font-normal">
                  {person ? person.name : <span className="text-muted-foreground">{t("vf.chooseOwner")}</span>}<ChevronsUpDown className="h-4 w-4 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command><CommandInput placeholder={t("vf.searchClient")} /><CommandList><CommandEmpty>{t("vf.noClient")}</CommandEmpty><CommandGroup>
                  {clients.map((c) => (
                    <CommandItem key={c.id} value={`${c.name} ${c.phone ?? ""}`} onSelect={() => { setWho(c.id); setPick(false); }}>
                      <Check className={cn("mr-2 h-4 w-4", who === c.id ? "opacity-100" : "opacity-0")} />{c.name}<span className="ml-auto text-xs text-muted-foreground">{c.phone}</span>
                    </CommandItem>
                  ))}
                </CommandGroup></CommandList></Command>
              </PopoverContent>
            </Popover>
          </label>
          <label className="block space-y-1.5"><span className="text-xs text-muted-foreground">{t("cert.amount")}</span>
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="500" className="h-11 font-mono text-lg" />
          </label>
          <div className="flex flex-wrap gap-1.5">{[100, 250, 500, 1000].map((v) => <button key={v} type="button" onClick={() => setAmount(String(v))} className={cn("rounded-full border px-3 py-1 text-sm", amount === String(v) && "border-accent bg-accent text-accent-foreground")}>{formatMoney(v, undefined, 0)}</button>)}</div>
          <label className="block space-y-1.5"><span className="text-xs text-muted-foreground">{t("cert.validTo")}</span><Input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} /></label>
          <label className="block space-y-1.5"><span className="text-xs text-muted-foreground">{t("cert.from")}</span><Input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Lucas" /></label>
          <label className="block space-y-1.5"><span className="text-xs text-muted-foreground">{t("cert.note")}</span><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("cert.notePh")} /></label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={issue} disabled={busy}>{t("cert.issue")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
