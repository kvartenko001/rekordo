import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { db } from "@/shared/api/db";
import { useMembership, isManager } from "@/shared/api/organization";
import { useAbsences, ymd } from "@/modules/payroll/lib/absence";
import { KIND_TONE, KindIcon, spanText } from "@/modules/payroll/components/AbsenceBadge";
import { currentLocaleTag } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { cn } from "@/shared/lib/utils";
import { useToast } from "@/shared/hooks/use-toast";
import { getNoticePrefs, playNoticeSound } from "@/core/notices/noticePrefs";

export interface Notice {
  id: number; kind: string; scheduled_for: string; read_at: string | null;
  appointments: {
    id: number; start_time: string | null; service_type: string | null; status: string | null;
    vehicles: { brand: string; model: string; license_plate: string } | null;
    clients: { name: string } | null;
  } | null;
}

const fmtWhen = (iso: string | null | undefined) => iso
  ? new Date(iso).toLocaleString(currentLocaleTag(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
  : "";
const fmtTime = (iso: string | null | undefined) => iso
  ? new Date(iso).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" }) : "";

/** One line of text for a notice. */
export function useNoticeText() {
  const { t } = useTranslation();
  return (n: Notice) => {
    const a = n.appointments;
    const car = a?.vehicles ? `${a.vehicles.brand} ${a.vehicles.model}${a.vehicles.license_plate ? ` · ${a.vehicles.license_plate}` : ""}` : t("notices.aCar");
    return t(`notices.${n.kind}`, {
      car, service: a?.service_type ?? "", when: fmtWhen(a?.start_time), time: fmtTime(a?.start_time), client: a?.clients?.name ?? "",
    });
  };
}

/** The person's notices, minus the kinds they switched off in Settings → Notifications. */
export function useStaffNotices() {
  const { data: me } = useMembership();
  const [prefs, setPrefs] = useState(getNoticePrefs);
  useEffect(() => {
    const on = () => setPrefs(getNoticePrefs());
    window.addEventListener("rk-notice-prefs", on);
    return () => window.removeEventListener("rk-notice-prefs", on);
  }, []);
  const q = useQuery({
    queryKey: ["staff-notices", me?.staffId],
    enabled: !!me?.staffId,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const since = new Date(Date.now() - 21 * 864e5).toISOString();
      const { data, error } = await db.from("staff_notifications")
        .select("id, kind, scheduled_for, read_at, appointments(id, start_time, service_type, status, vehicles(brand, model, license_plate), clients(name))")
        .eq("staff_id", me!.staffId!)
        .lte("scheduled_for", new Date().toISOString())
        .gte("scheduled_for", since)
        .order("scheduled_for", { ascending: false })
        .limit(40);
      if (error) throw error;
      return (data ?? []) as unknown as Notice[];
    },
  });
  const data = q.data?.filter((n) => !prefs.off.includes(n.kind));
  return { ...q, data } as typeof q;
}

/** Bell with the person's own notices: new jobs, tomorrow's cars, changes. */
export function StaffNoticesBell({ className }: { className?: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: me } = useMembership();
  const notices = useStaffNotices();
  const text = useNoticeText();
  const mgr = isManager(me?.role);
  // owners and managers: who reported sick / out and hasn't been looked at yet
  const absQ = useAbsences(ymd(new Date(Date.now() - 864e5)), ymd(new Date(Date.now() + 90 * 864e5)), mgr);
  const outNew = mgr ? (absQ.data?.rows ?? []).filter((a) => !a.seen_at) : [];
  const unread = (notices.data ?? []).filter((n) => !n.read_at);
  const { toast } = useToast();
  const seenOut = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!absQ.data) return;
    const ids = new Set(outNew.map((a) => a.id));
    if (seenOut.current) {
      const fresh = outNew.filter((a) => !seenOut.current!.has(a.id));
      if (fresh.length) {
        const p = getNoticePrefs();
        if (p.sound) playNoticeSound();
        toast({ title: t("abs.alertTitle"), description: fresh.map((a) => `${a.staff?.name}: ${t(`abs.kind.${a.kind}`)} · ${spanText(a)}`).join("\n") });
      }
    }
    seenOut.current = ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [absQ.data]);
  const seen = useRef<Set<number> | null>(null);
  // Announce notices that arrived since the last check, the way the person chose.
  useEffect(() => {
    if (!notices.data) return;
    const ids = new Set(notices.data.map((n) => n.id));
    if (seen.current) {
      const fresh = notices.data.filter((n) => !n.read_at && !seen.current!.has(n.id));
      if (fresh.length) {
        const p = getNoticePrefs();
        if (p.sound) playNoticeSound();
        if (p.popup) toast({ title: t("notices.title"), description: fresh.length === 1 ? text(fresh[0]) : `${fresh.length} new notices` });
      }
    }
    seen.current = ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notices.data]);

  const markRead = useMutation({
    mutationFn: async () => {
      if (!unread.length) return;
      const { error } = await db.from("staff_notifications").update({ read_at: new Date().toISOString() }).in("id", unread.map((n) => n.id));
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["staff-notices"] }),
  });

  if (!me?.staffId && !mgr) return null;
  const count = unread.length + outNew.length;
  return (
    <Popover onOpenChange={(open) => { if (!open) markRead.mutate(); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className={cn("relative h-8 w-8", className)} aria-label={t("notices.title")}>
          <Bell className="h-5 w-5" />
          {count > 0 && (
            <span className={cn("absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full text-[10px] font-bold grid place-items-center", outNew.length ? "bg-rose-500 text-white" : "bg-accent text-accent-foreground")}>
              {count > 9 ? "9+" : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[330px] p-0">
        <div className="px-4 py-3 border-b font-semibold">{t("notices.title")}</div>
        <div className="max-h-[60vh] overflow-y-auto">
          {outNew.map((a) => (
            <button key={`a${a.id}`} type="button" onClick={() => navigate("/absences")}
              className="w-full text-left px-4 py-3 border-b hover:bg-muted/50 flex gap-3 bg-rose-500/5">
              <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border", KIND_TONE[a.kind])}><KindIcon kind={a.kind} className="h-3.5 w-3.5" /></span>
              <span className="text-sm">
                {t("abs.alertLine", { name: a.staff?.name ?? "", kind: t(`abs.kind.${a.kind}`), when: spanText(a) })}
                <span className="block text-xs text-muted-foreground mt-0.5">{t("abs.alertAction")}</span>
              </span>
            </button>
          ))}
          {(notices.data ?? []).length === 0 && !outNew.length ? (
            <p className="p-6 text-sm text-muted-foreground text-center">{t("notices.empty")}</p>
          ) : (notices.data ?? []).map((n) => (
            <button key={n.id} type="button" onClick={() => navigate(n.kind === "new_request" ? "/calendar" : "/my-shift")}
              className={cn("w-full text-left px-4 py-3 border-b last:border-0 hover:bg-muted/50 flex gap-3", !n.read_at && "bg-accent/5")}>
              <span className={cn("mt-1.5 h-2 w-2 rounded-full shrink-0", n.read_at ? "bg-transparent" : "bg-accent")} />
              <span className="text-sm">
                {text(n)}
                <span className="block text-xs text-muted-foreground mt-0.5">{fmtWhen(n.scheduled_for)}</span>
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
