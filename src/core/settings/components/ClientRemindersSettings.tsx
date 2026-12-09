import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw } from "lucide-react";
import { db } from "@/shared/api/db";
import { useMembership, isManager } from "@/shared/api/organization";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { useToast } from "@/shared/hooks/use-toast";

export const KINDS = ["day_before", "ready", "request_received", "booking_confirmed", "booking_declined"] as const;
export type Kind = (typeof KINDS)[number];

/** Same texts as public.notification_default_template in the database. */
export const DEFAULT_TEXT: Record<Kind, string> = {
  request_received: "Hi {name}, thank you for booking {service} at {studio} on {date} at {time}. We will confirm shortly.",
  booking_confirmed: "Hi {name}, your booking at {studio} is confirmed: {service} on {date} at {time} for your {car}. See you then!",
  booking_declined: "Hi {name}, unfortunately we can't take your {car} on {date} at {time}. Please choose another time or reply to this message. {studio}",
  day_before: "Hi {name}, a reminder from {studio}: we expect your {car} tomorrow, {date} at {time}, for {service}. {address}",
  ready: "Hi {name}, your {car} is ready for pickup at {studio}. {address}",
};

interface Settings {
  day_before: boolean; day_before_hour: number; ready: boolean; request_received: boolean;
  booking_confirmed: boolean; booking_declined: boolean; email_auto: boolean;
  studio_address: string | null; studio_phone: string | null; templates: Partial<Record<Kind, string>>;
}
const DEFAULTS: Settings = {
  day_before: true, day_before_hour: 17, ready: true, request_received: true, booking_confirmed: true,
  booking_declined: true, email_auto: true, studio_address: "", studio_phone: "", templates: {},
};

export default function ClientRemindersSettings() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const canEdit = isManager(me?.role);
  const [s, setS] = useState<Settings | null>(null);

  const saved = useQuery({
    queryKey: ["notification-settings", me?.orgId],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await db.from("notification_settings").select("*").eq("org_id", me!.orgId).maybeSingle();
      if (error) throw error;
      return data as Settings | null;
    },
  });
  useEffect(() => { if (!saved.isLoading && !s && me) setS({ ...DEFAULTS, ...(saved.data ?? {}) }); }, [saved.isLoading, saved.data, s, me]);

  const save = useMutation({
    mutationFn: async () => {
      const templates = Object.fromEntries(Object.entries(s!.templates).filter(([k, v]) => v && v.trim() && v.trim() !== DEFAULT_TEXT[k as Kind]));
      const { error } = await db.from("notification_settings").upsert({ ...s!, templates, org_id: me!.orgId }, { onConflict: "org_id" });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["notification-settings"] }); toast({ title: t("reminders.saved") }); },
    onError: () => toast({ title: t("reminders.saveError"), variant: "destructive" }),
  });

  if (!s) return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;
  const upd = (patch: Partial<Settings>) => setS((x) => ({ ...x!, ...patch }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{t("reminders.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("reminders.subtitle")}</p>
      </div>

      <Card className="p-4 md:p-6 space-y-4">
        <h3 className="font-semibold">{t("reminders.how")}</h3>
        <p className="text-sm text-muted-foreground">{t("reminders.howText")}</p>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>{t("reminders.emailAuto")}</Label>
            <p className="text-xs text-muted-foreground">{t("reminders.emailAutoHint")}</p>
          </div>
          <Switch checked={s.email_auto} disabled={!canEdit} onCheckedChange={(v) => upd({ email_auto: v })} />
        </div>
        <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>{t("reminders.address")}</Label>
            <Input value={s.studio_address ?? ""} disabled={!canEdit} onChange={(e) => upd({ studio_address: e.target.value })} placeholder="Keizersgracht 1, Amsterdam" />
          </div>
          <div className="space-y-1.5">
            <Label>{t("reminders.phone")}</Label>
            <Input value={s.studio_phone ?? ""} disabled={!canEdit} onChange={(e) => upd({ studio_phone: e.target.value })} placeholder="+31 20 123 4567" />
          </div>
        </div>
      </Card>

      {KINDS.map((k) => (
        <Card key={k} className="p-4 md:p-6 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-semibold">{t(`reminders.kind.${k}`)}</h3>
              <p className="text-sm text-muted-foreground">{t(`reminders.when.${k}`)}</p>
            </div>
            <Switch checked={s[k]} disabled={!canEdit} onCheckedChange={(v) => upd({ [k]: v } as Partial<Settings>)} />
          </div>
          {k === "day_before" && s.day_before && (
            <div className="flex items-center gap-3">
              <Label className="shrink-0">{t("reminders.sendAt")}</Label>
              <Select value={String(s.day_before_hour)} disabled={!canEdit} onValueChange={(v) => upd({ day_before_hour: Number(v) })}>
                <SelectTrigger className="w-[110px]"><SelectValue /></SelectTrigger>
                <SelectContent>{Array.from({ length: 15 }, (_, i) => i + 8).map((h) => <SelectItem key={h} value={String(h)}>{String(h).padStart(2, "0")}:00</SelectItem>)}</SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">{t("reminders.dayBefore")}</span>
            </div>
          )}
          {s[k] && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>{t("reminders.text")}</Label>
                {s.templates[k] && s.templates[k] !== DEFAULT_TEXT[k] && canEdit && (
                  <button type="button" className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                    onClick={() => upd({ templates: { ...s.templates, [k]: "" } })}>
                    <RotateCcw className="h-3 w-3" />{t("reminders.reset")}
                  </button>
                )}
              </div>
              <Textarea rows={3} disabled={!canEdit} value={s.templates[k] || DEFAULT_TEXT[k]}
                onChange={(e) => upd({ templates: { ...s.templates, [k]: e.target.value } })} />
            </div>
          )}
        </Card>
      ))}

      <p className="text-xs text-muted-foreground">{t("reminders.placeholders")} <code className="text-[11px]">{"{name} {studio} {service} {date} {time} {car} {plate} {address} {phone} {ref}"}</code></p>

      {canEdit && (
        <div className="flex justify-end">
          <Button onClick={() => save.mutate()} disabled={save.isPending} className="gap-2">
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t("common.save")}
          </Button>
        </div>
      )}
    </div>
  );
}
