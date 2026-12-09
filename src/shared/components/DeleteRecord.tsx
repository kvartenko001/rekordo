import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { db } from "@/shared/api/db";
import { useMembership, isManager } from "@/shared/api/organization";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { toast } from "@/shared/ui/use-toast";
import { cn } from "@/shared/lib/utils";

type Kind = "client" | "vehicle" | "staff";
interface Impact {
  cars: number; visits: number; upcoming: number[]; certificates: number; card: boolean;
  shifts: number; login: boolean;
}
const CLOSED = "(canceled,cancelled,no_show,completed)";

/** What else goes or changes when this record is deleted, so the owner sees it before confirming. */
async function impactOf(kind: Kind, id: number): Promise<Impact> {
  const now = new Date().toISOString();
  const n = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const out: Impact = { cars: 0, visits: 0, upcoming: [], certificates: 0, card: false, shifts: 0, login: false };
  if (kind === "client") {
    const [cars, visits, up, certs, card] = await Promise.all([
      n(db.from("vehicles").select("id", { count: "exact", head: true }).eq("owner_id", id)),
      n(db.from("appointments").select("id", { count: "exact", head: true }).eq("client_id", id)),
      db.from("appointments").select("id").eq("client_id", id).gte("start_time", now).not("status", "in", CLOSED),
      n(db.from("client_certificates").select("id", { count: "exact", head: true }).eq("client_id", id)),
      n(db.from("client_cards").select("id", { count: "exact", head: true }).eq("client_id", id)),
    ]);
    Object.assign(out, { cars, visits, upcoming: (up.data ?? []).map((r: { id: number }) => r.id), certificates: certs, card: card > 0 });
  } else if (kind === "vehicle") {
    const [visits, up] = await Promise.all([
      n(db.from("appointments").select("id", { count: "exact", head: true }).eq("vehicle_id", id)),
      db.from("appointments").select("id").eq("vehicle_id", id).gte("start_time", now).not("status", "in", CLOSED),
    ]);
    Object.assign(out, { visits, upcoming: (up.data ?? []).map((r: { id: number }) => r.id) });
  } else {
    const [shifts, up, login] = await Promise.all([
      n(db.from("shifts").select("id", { count: "exact", head: true }).eq("staff_id", id)),
      db.from("appointment_staff").select("appointment_id, appointments!inner(start_time, status)").eq("staff_id", id).gte("appointments.start_time", now),
      n(db.from("organization_members").select("user_id", { count: "exact", head: true }).eq("staff_id", id)),
    ]);
    const ups = ((up.data ?? []) as unknown as { appointment_id: number; appointments: { status: string | null } }[])
      .filter((r) => !["canceled", "cancelled", "no_show", "completed"].includes(r.appointments?.status ?? "")).map((r) => r.appointment_id);
    Object.assign(out, { shifts, upcoming: ups, login: login > 0 });
  }
  return out;
}

/**
 * Delete button for a client, car or employee card (owners and managers only), with a confirmation that
 * lists what changes: visits stay in reports without the name, upcoming bookings can be cancelled,
 * a client's cars can go too or stay without an owner, an employee's shifts and pay history go.
 */
export function DeleteRecord({ kind, id, name, onDeleted, className, compact }: {
  kind: Kind; id: number; name: string; onDeleted: () => void; className?: string; compact?: boolean;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const [open, setOpen] = useState(false);
  const [impact, setImpact] = useState<Impact | null>(null);
  const [withCars, setWithCars] = useState(false);
  const [cancelUpcoming, setCancelUpcoming] = useState(true);
  const [busy, setBusy] = useState(false);
  const self = kind === "staff" && me?.staffId != null && Number(me.staffId) === id;

  useEffect(() => {
    if (!open) return;
    setImpact(null); setWithCars(false); setCancelUpcoming(kind !== "staff");
    impactOf(kind, id).then(setImpact).catch(() => setImpact({ cars: 0, visits: 0, upcoming: [], certificates: 0, card: false, shifts: 0, login: false }));
  }, [open, kind, id]);

  if (!isManager(me?.role)) return null;

  const run = async () => {
    setBusy(true);
    try {
      if (cancelUpcoming && impact?.upcoming.length) {
        const { error } = await db.from("appointments").update({ status: "canceled" }).in("id", impact.upcoming);
        if (error) throw error;
      }
      if (kind === "client" && withCars) {
        const { error } = await db.from("vehicles").delete().eq("owner_id", id);
        if (error) throw error;
      }
      const table = kind === "client" ? "clients" : kind === "vehicle" ? "vehicles" : "staff";
      const { error, count } = await db.from(table).delete({ count: "exact" }).eq("id", id);
      if (error) throw error;
      if (count === 0) throw new Error(t("del.notAllowed"));
      toast({ title: t(`del.done.${kind}`, { name }) });
      setOpen(false);
      qc.invalidateQueries();
      onDeleted();
    } catch (e) {
      toast({ title: t("del.failed"), description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const lines: string[] = [];
  if (impact) {
    if (kind === "client") {
      if (impact.visits) lines.push(t("del.visitsStay", { count: impact.visits }));
      if (impact.certificates) lines.push(t("del.certificatesGo", { count: impact.certificates }));
      if (impact.card) lines.push(t("del.cardGoes"));
    }
    if (kind === "vehicle" && impact.visits) lines.push(t("del.carVisitsStay", { count: impact.visits }));
    if (kind === "staff") {
      if (impact.shifts) lines.push(t("del.shiftsGo", { count: impact.shifts }));
      lines.push(t("del.staffJobsStay"));
      if (impact.login) lines.push(t("del.loginStays"));
    }
  }

  return (
    <>
      <Button type="button" size={compact ? "icon" : "sm"} variant="outline" title={t(`del.title.${kind}`, { name })}
        className={cn("gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive", className)} onClick={() => setOpen(true)}>
        <Trash2 className="h-4 w-4" />{!compact && t("common.delete")}
      </Button>
      <AlertDialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(`del.title.${kind}`, { name })}</AlertDialogTitle>
            <AlertDialogDescription>{self ? t("del.self") : t("del.cannotUndo")}</AlertDialogDescription>
          </AlertDialogHeader>
          {!self && (
            !impact ? <p className="text-sm text-muted-foreground">{t("common.loading")}</p> : (
              <div className="space-y-3 text-sm">
                {lines.length > 0 && <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{lines.map((l) => <li key={l}>{l}</li>)}</ul>}
                {kind === "client" && impact.cars > 0 && (
                  <label className="flex cursor-pointer items-start gap-2">
                    <Checkbox checked={withCars} onCheckedChange={(v) => setWithCars(!!v)} className="mt-0.5" />
                    <span>{t("del.withCars", { count: impact.cars })}<span className="block text-xs text-muted-foreground">{t("del.withCarsHint")}</span></span>
                  </label>
                )}
                {impact.upcoming.length > 0 && (
                  <label className="flex cursor-pointer items-start gap-2">
                    <Checkbox checked={cancelUpcoming} onCheckedChange={(v) => setCancelUpcoming(!!v)} className="mt-0.5" />
                    <span>{t("del.cancelUpcoming", { count: impact.upcoming.length })}<span className="block text-xs text-muted-foreground">{t(kind === "staff" ? "del.cancelUpcomingStaffHint" : kind === "vehicle" ? "del.cancelUpcomingCarHint" : "del.cancelUpcomingHint")}</span></span>
                  </label>
                )}
              </div>
            )
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("common.cancel")}</AlertDialogCancel>
            {!self && (
              <Button variant="destructive" onClick={run} disabled={busy || !impact} className="gap-1.5">
                <Trash2 className="h-4 w-4" />{t("del.confirm")}
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
