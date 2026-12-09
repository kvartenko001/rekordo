import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays } from "date-fns";
import { ArrowRightLeft, CalendarClock, Check, Copy, ExternalLink, FileText, Plus, Sparkles, Users, XCircle } from "lucide-react";
import migration from "../../../../supabase/migrations/20261209150000_staff_absences.sql?raw";
import { useMembership, isManager } from "@/shared/api/organization";
import { currentLocaleTag } from "@/shared/lib/money";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Textarea } from "@/shared/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { useToast } from "@/shared/hooks/use-toast";
import { cn } from "@/shared/lib/utils";
import { useStaffList } from "@/modules/appointments/components/TeamPicker";
import { ChannelPicker } from "@/modules/chats/components/ChannelIcon";
import { channelsOf, type Channel } from "@/modules/chats/lib/chat";
import { ABSENCE_SQL_URL, cancelAbsence, daysOf, markAbsences, noteUrl, useAbsences, ymd, type Absence } from "@/modules/payroll/lib/absence";
import { applyTeam, clientText, moveSlots, planCover, tellClient, type CoverItem, type Plan } from "@/modules/payroll/lib/cover";
import { AbsenceDialog } from "@/modules/payroll/components/AbsenceDialog";
import { KIND_TONE, KindIcon, spanText } from "@/modules/payroll/components/AbsenceBadge";

const when = (iso: string) => new Date(iso).toLocaleString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Owner's view: who is out, which bookings that hits, and what the assistant suggests for each. */
export default function AbsencesPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const staff = useStaffList();
  const [addOpen, setAddOpen] = useState(false);
  const from = ymd(addDays(new Date(), -7)), to = ymd(addDays(new Date(), 90));
  const abs = useAbsences(from, to);
  const rows = abs.data?.rows ?? [];
  const today = ymd(new Date());
  const current = rows.filter((a) => a.ends_on >= today);
  const past = rows.filter((a) => a.ends_on < today);
  const name = (id: number) => staff.data?.find((s) => s.id === Number(id))?.name ?? "?";

  const cover = useQuery({
    queryKey: ["cover", current.map((a) => a.id).join(","), (staff.data ?? []).length],
    enabled: !!current.length && !!staff.data,
    queryFn: () => planCover(current, staff.data ?? []),
  });

  // opening the page counts as having seen the alerts
  useEffect(() => {
    const unseen = rows.filter((a) => !a.seen_at).map((a) => a.id);
    if (unseen.length && isManager(me?.role)) markAbsences(unseen, "seen_at").then(() => qc.invalidateQueries({ queryKey: ["absences"] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.map((a) => a.id).join(","), me?.role]);

  const refresh = () => { qc.invalidateQueries({ queryKey: ["cover"] }); qc.invalidateQueries({ queryKey: ["appointments"] }); qc.invalidateQueries({ queryKey: ["absences"] }); };

  if (abs.data && !abs.data.ready) return <Setup />;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t("nav.absences")}</h1>
          <p className="text-muted-foreground">{t("abs.pageSubtitle")}</p>
        </div>
        <Button onClick={() => setAddOpen(true)} className="rk-fab gap-2"><Plus className="h-4 w-4" />{t("abs.add")}</Button>
      </div>

      {abs.isLoading ? <p className="text-muted-foreground">{t("common.loading")}</p>
        : !current.length ? (
          <Card><CardContent className="py-10 text-center text-muted-foreground">{t("abs.noneNow")}</CardContent></Card>
        ) : current.map((a) => (
          <AbsenceCard key={a.id} a={a} items={(cover.data ?? []).filter((i) => i.absence.id === a.id)} loading={cover.isLoading}
            name={name} onChanged={refresh} />
        ))}

      {past.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">{t("abs.recent")}</h2>
          {past.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-sm">
              <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs", KIND_TONE[a.kind])}><KindIcon kind={a.kind} className="h-3.5 w-3.5" />{t(`abs.kind.${a.kind}`)}</span>
              <span className="font-medium">{a.staff?.name}</span><span className="text-muted-foreground">{spanText(a)}</span>
              {a.document_path && <NoteLink path={a.document_path} name={a.document_name} />}
            </div>
          ))}
        </div>
      )}

      <AbsenceDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}

function AbsenceCard({ a, items, loading, name, onChanged }: {
  a: Absence; items: CoverItem[]; loading: boolean; name: (id: number) => string; onChanged: () => void;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [msg, setMsg] = useState<{ item: CoverItem; kind: "move" | "cancel" } | null>(null);
  const auto = items.filter((i) => !i.asked && (i.plans[0].type === "keep" || i.plans[0].type === "reassign"));

  const apply = useMutation({
    mutationFn: async (list: { item: CoverItem; plan: Plan }[]) => {
      for (const { item, plan } of list) if (plan.type === "keep" || plan.type === "reassign") await applyTeam(item, plan.team);
    },
    onSuccess: (_d, list) => {
      toast({ title: t("abs.applied", { count: list.length }) });
      if (list.length === items.length) markAbsences([a.id], "handled_at");
      onChanged();
    },
    onError: (e: Error) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });
  const cancel = useMutation({
    mutationFn: () => cancelAbsence(a.id),
    onSuccess: () => { toast({ title: t("abs.canceled") }); onChanged(); },
  });

  return (
    <Card className={cn(!a.seen_at && "border-rose-400/60")}>
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-wrap items-start gap-3">
          <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl border", KIND_TONE[a.kind])}><KindIcon kind={a.kind} className="h-5 w-5" /></span>
          <div className="min-w-[10rem] flex-1">
            <div className="font-semibold text-lg leading-tight">{a.staff?.name}</div>
            <div className="text-sm text-muted-foreground">
              {t(`abs.kind.${a.kind}`)} · {spanText(a)} · {t("abs.days", { count: daysOf(a) })}
            </div>
            {a.reason && <p className="mt-1.5 text-sm italic">“{a.reason}”</p>}
          </div>
          <div className="flex w-full flex-wrap gap-2 pl-14 sm:w-auto sm:pl-0">
            {a.document_path && <NoteLink path={a.document_path} name={a.document_name} />}
            <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => cancel.mutate()} disabled={cancel.isPending}>{t("abs.cancel")}</Button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{t("abs.affected")}</h3>
            {auto.length > 1 && (
              <Button size="sm" className="w-full gap-1.5 sm:ml-auto sm:w-auto" onClick={() => apply.mutate(auto.map((item) => ({ item, plan: item.plans[0] })))} disabled={apply.isPending}>
                <Sparkles className="h-4 w-4" />{t("abs.applyAll", { count: auto.length })}
              </Button>
            )}
          </div>
          {loading ? <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
            : !items.length ? (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground flex items-center gap-2"><Check className="h-4 w-4 text-accent" />{t("abs.nothingToDo")}</p>
            ) : (
              <div className="rk-swipe rk-swipe-wide space-y-2 sm:space-y-2">
                {items.map((item) => (
                  <CoverRow key={item.b.id} item={item} name={name} busy={apply.isPending}
                    onApply={(plan) => apply.mutate([{ item, plan }])} onMessage={(kind) => setMsg({ item, kind })} />
                ))}
              </div>
            )}
        </div>
      </CardContent>
      {msg && <ClientMessage item={msg.item} kind={msg.kind} onClose={() => setMsg(null)} onDone={() => { setMsg(null); onChanged(); }} />}
    </Card>
  );
}

function CoverRow({ item, name, busy, onApply, onMessage }: {
  item: CoverItem; name: (id: number) => string; busy: boolean; onApply: (p: Plan) => void; onMessage: (k: "move" | "cancel") => void;
}) {
  const { t } = useTranslation();
  const b = item.b;
  const best = item.plans[0];
  const people = item.plans.filter((p): p is Extract<Plan, { type: "reassign" }> => p.type === "reassign");
  const why = (p: Plan) => p.type === "keep"
    ? t("abs.why.keep", { names: p.team.map(name).join(", ") })
    : p.type === "reassign"
      ? (p.done ? t("abs.why.experienced", { name: name(p.to), count: p.done }) : t("abs.why.free", { name: name(p.to) }))
      : t("abs.why.nobody");
  return (
    <div className="rounded-xl border p-3 space-y-2.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-medium">{when(b.start_time)}</span>
        <span className="text-sm">{b.vehicles ? `${b.vehicles.brand} ${b.vehicles.model}` : ""}{b.vehicles?.license_plate ? ` · ${b.vehicles.license_plate}` : ""}</span>
        <span className="text-sm text-muted-foreground">{b.service_type}</span>
        <span className="text-sm text-muted-foreground">{b.clients?.name}</span>
        <span className="ml-auto text-xs text-muted-foreground flex items-center gap-1"><Users className="h-3.5 w-3.5" />
          {item.team.map((id) => <span key={id} className={cn(item.out.includes(id) && "line-through text-rose-500")}>{name(id)}</span>)}
        </span>
      </div>

      {item.asked ? (
        <p className="text-sm text-muted-foreground flex items-center gap-1.5"><CalendarClock className="h-4 w-4" />{t("abs.askedClient", { when: when(item.asked) })}</p>
      ) : (
        <div className={cn("rounded-lg border px-3 py-2 text-sm flex flex-wrap items-center gap-2", best.type === "move" ? "border-amber-500/40 bg-amber-500/10" : "border-accent/40 bg-accent/10")}>
          <Sparkles className="h-4 w-4 shrink-0" />
          <span className="flex-1 min-w-[200px]">{why(best)}</span>
          {best.type === "keep" || best.type === "reassign"
            ? <Button size="sm" onClick={() => onApply(best)} disabled={busy} className="gap-1.5"><Check className="h-4 w-4" />{t("abs.apply")}</Button>
            : <Button size="sm" onClick={() => onMessage("move")} className="gap-1.5"><CalendarClock className="h-4 w-4" />{t("abs.offerMove")}</Button>}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {people.filter((p) => p !== best).map((p) => (
          <Button key={p.to} size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => onApply(p)} disabled={busy}>
            <ArrowRightLeft className="h-3.5 w-3.5" />{t("abs.giveTo", { name: name(p.to) })}{p.done ? ` · ${p.done}×` : ""}
          </Button>
        ))}
        {best.type !== "move" && (
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => onMessage("move")}><CalendarClock className="h-3.5 w-3.5" />{t("abs.offerMove")}</Button>
        )}
        <Button size="sm" variant="outline" className="h-7 gap-1 text-xs text-destructive" onClick={() => onMessage("cancel")}><XCircle className="h-3.5 w-3.5" />{t("abs.cancelBooking")}</Button>
      </div>
    </div>
  );
}

/** Message to the client about a move or a cancellation, with free times already picked. */
function ClientMessage({ item, kind, onClose, onDone }: { item: CoverItem; kind: "move" | "cancel"; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { data: me } = useMembership();
  const studio = me?.org.name ?? "";
  const options = useMemo(() => (item.b.clients ? channelsOf(item.b.clients) : []), [item]);
  const [ch, setCh] = useState<Channel>(options[0] ?? "app");
  const slots = useQuery({ queryKey: ["cover-slots", item.b.id], enabled: kind === "move", queryFn: () => moveSlots(item) });
  const [text, setText] = useState("");
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    if (edited) return;
    if (kind === "move" && !slots.data) return;
    setText(clientText(item, kind, slots.data ?? [], studio));
  }, [slots.data, kind, item, studio, edited]);

  const send = useMutation({
    mutationFn: () => tellClient(item, kind, ch, text, studio),
    onSuccess: (opened) => {
      toast({ title: kind === "move" ? t("abs.moveSent") : t("abs.cancelSent"), description: opened ? undefined : t("req.copied") });
      onDone();
    },
    onError: (e: Error) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{kind === "move" ? t("abs.offerMove") : t("abs.cancelBooking")}</DialogTitle>
          <DialogDescription>{item.b.clients?.name} · {when(item.b.start_time)}</DialogDescription>
        </DialogHeader>
        {kind === "move" && slots.isLoading && <p className="text-sm text-muted-foreground">{t("abs.findingSlots")}</p>}
        {kind === "move" && slots.data && !slots.data.length && <p className="text-sm text-amber-600">{t("abs.noSlots")}</p>}
        <Textarea rows={6} value={text} onChange={(e) => { setText(e.target.value); setEdited(true); }} />
        <ChannelPicker options={options} value={ch} onChange={setCh} />
        {kind === "cancel" && <p className="text-xs text-muted-foreground">{t("abs.cancelHint")}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button onClick={() => send.mutate()} disabled={!text.trim() || send.isPending} variant={kind === "cancel" ? "destructive" : "default"}>
            {kind === "cancel" ? t("abs.cancelAndSend") : t("abs.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NoteLink({ path, name }: { path: string; name: string | null }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  return (
    <Button size="sm" variant="outline" className="gap-1.5" title={name ?? undefined}
      onClick={async () => {
        const w = window.open("", "_blank");
        try { const url = await noteUrl(path); if (w) w.location.href = url; else window.open(url, "_blank"); }
        catch (e) { w?.close(); toast({ title: t("common.error"), description: (e as Error).message, variant: "destructive" }); }
      }}>
      <FileText className="h-4 w-4" />{t("abs.openNote")}
    </Button>
  );
}

/** Until the database update has run: what it is and the two ways to do it. */
function Setup() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { data: me } = useMembership();
  return (
    <div className="space-y-6 p-4 md:p-6">
      <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t("nav.absences")}</h1>
      <Card className="max-w-2xl">
        <CardContent className="p-5 space-y-4">
          <h2 className="text-lg font-semibold">{t("abs.notReadyTitle")}</h2>
          <p className="text-sm text-muted-foreground">{me?.role === "owner" ? t("abs.notReadyOwner") : t("abs.notReadyStaff")}</p>
          {me?.role === "owner" && (
            <>
              <ol className="list-decimal pl-5 space-y-1.5 text-sm">
                <li>{t("abs.setup1")}</li>
                <li>{t("abs.setup2")}</li>
                <li>{t("abs.setup3")}</li>
              </ol>
              <div className="flex flex-wrap gap-2">
                <Button className="gap-2" onClick={() => navigator.clipboard.writeText(migration).then(() => toast({ title: t("abs.sqlCopied") }))}>
                  <Copy className="h-4 w-4" />{t("abs.copySql")}
                </Button>
                <Button variant="outline" className="gap-2" asChild><a href={ABSENCE_SQL_URL} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />{t("abs.openSql")}</a></Button>
              </div>
              <p className="text-xs text-muted-foreground">{t("abs.setupAuto")}</p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
