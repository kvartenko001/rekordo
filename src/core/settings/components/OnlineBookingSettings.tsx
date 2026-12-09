import { currentLocaleTag } from "@/shared/lib/money";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Loader2, QrCode } from "lucide-react";
import QRCode from "qrcode";
import { db } from "@/shared/api/db";
import { useMembership, isManager } from "@/shared/api/organization";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { Separator } from "@/shared/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { useToast } from "@/shared/hooks/use-toast";

type Hours = Record<string, [string, string] | null>;
interface Settings {
  enabled: boolean; slug: string; hours: Hours; slot_minutes: number; capacity: number;
  min_notice_hours: number; max_days_ahead: number; intro: string | null; show_prices: boolean;
}
interface ServiceRow { id: number; name: string; duration_minutes: number | null; price: number | null; online_bookable: boolean; is_active: boolean }

const WEEK = ["1", "2", "3", "4", "5", "6", "7"];
const DEFAULT_HOURS: Hours = { "1": ["08:00", "18:00"], "2": ["08:00", "18:00"], "3": ["08:00", "18:00"], "4": ["08:00", "18:00"], "5": ["08:00", "18:00"], "6": ["09:00", "14:00"] };
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "studio";

export const bookingUrl = (slug: string) => `${window.location.origin}${import.meta.env.BASE_URL}book/${slug}`;

export default function OnlineBookingSettings() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const canEdit = isManager(me?.role);
  const [s, setS] = useState<Settings | null>(null);
  const [qr, setQr] = useState<string | null>(null);

  const saved = useQuery({
    queryKey: ["booking-settings", me?.orgId],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await db.from("booking_settings").select("*").eq("org_id", me!.orgId).maybeSingle();
      if (error) throw error;
      return data as Settings | null;
    },
  });
  const services = useQuery({
    queryKey: ["services-online"],
    queryFn: async () => {
      const { data, error } = await db.from("services").select("id, name, duration_minutes, price, online_bookable, is_active").order("name");
      if (error) throw error;
      return (data ?? []) as ServiceRow[];
    },
  });

  useEffect(() => {
    if (saved.isLoading || s || !me) return;
    setS(saved.data ?? {
      enabled: false, slug: slugify(me.org.name), hours: DEFAULT_HOURS, slot_minutes: 30, capacity: 2,
      min_notice_hours: 12, max_days_ahead: 60, intro: "", show_prices: true,
    });
  }, [saved.isLoading, saved.data, me, s]);

  useEffect(() => {
    if (!s?.slug || !saved.data?.enabled) { setQr(null); return; }
    QRCode.toDataURL(bookingUrl(saved.data.slug), { margin: 1, width: 320 }).then(setQr).catch(() => setQr(null));
  }, [s?.slug, saved.data]);

  const save = useMutation({
    mutationFn: async () => {
      const slug = slugify(s!.slug);
      const { data: free } = await db.rpc("booking_slug_available", { _slug: slug });
      if (free === false) throw new Error("slug_taken");
      const row = { ...s!, slug, intro: s!.intro || null, org_id: me!.orgId };
      const { error } = await db.from("booking_settings").upsert(row, { onConflict: "org_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["booking-settings"] });
      toast({ title: t("bookingSettings.saved") });
    },
    onError: (e: Error) => toast({
      title: e.message === "slug_taken" ? t("bookingSettings.slugTaken") : t("bookingSettings.saveError"),
      variant: "destructive",
    }),
  });

  const toggleService = useMutation({
    mutationFn: async (r: ServiceRow) => {
      const { error } = await db.from("services").update({ online_bookable: !r.online_bookable }).eq("id", r.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["services-online"] }),
  });

  if (!s) return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;
  const upd = (patch: Partial<Settings>) => setS((x) => ({ ...x!, ...patch }));
  const setDay = (d: string, v: [string, string] | null) => upd({ hours: { ...s.hours, [d]: v } });
  const url = bookingUrl(saved.data?.slug ?? slugify(s.slug));
  const dayName = (d: string) => new Date(Date.UTC(2024, 0, Number(d))).toLocaleDateString(currentLocaleTag(), { weekday: "long", timeZone: "UTC" });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{t("bookingSettings.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("bookingSettings.subtitle")}</p>
      </div>

      <Card className="p-4 md:p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label className="text-base">{t("bookingSettings.enabled")}</Label>
            <p className="text-sm text-muted-foreground">{t("bookingSettings.enabledHint")}</p>
          </div>
          <Switch checked={s.enabled} disabled={!canEdit} onCheckedChange={(v) => upd({ enabled: v })} />
        </div>
        <Separator />
        <div className="space-y-2">
          <Label>{t("bookingSettings.link")}</Label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex flex-1 min-w-0 items-center rounded-md border bg-muted/40 pl-3 text-sm">
              <span className="text-muted-foreground truncate hidden md:inline">{url.replace(/[^/]+$/, "")}</span>
              <Input value={s.slug} disabled={!canEdit} onChange={(e) => upd({ slug: e.target.value.toLowerCase() })}
                onBlur={() => upd({ slug: slugify(s.slug) })} className="border-0 bg-transparent focus-visible:ring-0 px-1 md:px-0" />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" disabled={!saved.data?.enabled}
                onClick={() => { navigator.clipboard.writeText(url); toast({ title: t("bookingSettings.copied") }); }}>
                <Copy className="h-4 w-4" />{t("bookingSettings.copy")}
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" disabled={!saved.data?.enabled} asChild={!!saved.data?.enabled}>
                {saved.data?.enabled ? <a href={url} target="_blank" rel="noopener"><ExternalLink className="h-4 w-4" />{t("bookingSettings.open")}</a> : <span><ExternalLink className="h-4 w-4" />{t("bookingSettings.open")}</span>}
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("bookingSettings.linkHint")}</p>
        </div>
        {qr && (
          <div className="flex items-center gap-4">
            <img src={qr} alt="" className="h-28 w-28 rounded-lg bg-white p-1" />
            <div className="text-sm text-muted-foreground space-y-2">
              <p className="flex items-center gap-1.5"><QrCode className="h-4 w-4" />{t("bookingSettings.qrHint")}</p>
              <a href={qr} download={`booking-${saved.data?.slug}.png`} className="underline">{t("bookingSettings.qrDownload")}</a>
            </div>
          </div>
        )}
      </Card>

      <Card className="p-4 md:p-6 space-y-4">
        <h3 className="font-semibold">{t("bookingSettings.hours")}</h3>
        <div className="space-y-2">
          {WEEK.map((d) => {
            const v = s.hours[d];
            return (
              <div key={d} className="grid grid-cols-[110px_auto_1fr] sm:grid-cols-[140px_auto_1fr] items-center gap-3">
                <span className="text-sm capitalize">{dayName(d)}</span>
                <Switch checked={!!v} disabled={!canEdit} onCheckedChange={(on) => setDay(d, on ? ["09:00", "18:00"] : null)} />
                {v ? (
                  <div className="flex items-center gap-2">
                    <Input type="time" value={v[0]} disabled={!canEdit} onChange={(e) => setDay(d, [e.target.value, v[1]])} className="w-[110px]" />
                    <span className="text-muted-foreground">–</span>
                    <Input type="time" value={v[1]} disabled={!canEdit} onChange={(e) => setDay(d, [v[0], e.target.value])} className="w-[110px]" />
                  </div>
                ) : <span className="text-sm text-muted-foreground">{t("bookingSettings.closed")}</span>}
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="p-4 md:p-6 space-y-4">
        <h3 className="font-semibold">{t("bookingSettings.rules")}</h3>
        <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
          <NumberSelect label={t("bookingSettings.capacity")} hint={t("bookingSettings.capacityHint")} value={s.capacity}
            options={[1, 2, 3, 4, 5, 6, 8, 10]} disabled={!canEdit} onChange={(v) => upd({ capacity: v })} />
          <NumberSelect label={t("bookingSettings.step")} value={s.slot_minutes} suffix=" min"
            options={[15, 30, 60, 120]} disabled={!canEdit} onChange={(v) => upd({ slot_minutes: v })} />
          <NumberSelect label={t("bookingSettings.notice")} value={s.min_notice_hours} suffix=" h"
            options={[0, 2, 4, 12, 24, 48, 72]} disabled={!canEdit} onChange={(v) => upd({ min_notice_hours: v })} />
          <NumberSelect label={t("bookingSettings.ahead")} value={s.max_days_ahead} suffix={` ${t("bookingSettings.days")}`}
            options={[14, 30, 60, 90, 180]} disabled={!canEdit} onChange={(v) => upd({ max_days_ahead: v })} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label>{t("bookingSettings.showPrices")}</Label>
          <Switch checked={s.show_prices} disabled={!canEdit} onCheckedChange={(v) => upd({ show_prices: v })} />
        </div>
        <div className="space-y-1.5">
          <Label>{t("bookingSettings.intro")}</Label>
          <Textarea value={s.intro ?? ""} disabled={!canEdit} rows={2} onChange={(e) => upd({ intro: e.target.value })}
            placeholder={t("booking.intro", { studio: me?.org.name })} />
        </div>
      </Card>

      <Card className="p-4 md:p-6 space-y-3">
        <div>
          <h3 className="font-semibold">{t("bookingSettings.services")}</h3>
          <p className="text-sm text-muted-foreground">{t("bookingSettings.servicesHint")}</p>
        </div>
        {(services.data ?? []).filter((r) => r.is_active).map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-3 py-1">
            <span className="text-sm">{r.name}{!r.duration_minutes && <span className="text-xs text-muted-foreground"> · {t("bookingSettings.noDuration")}</span>}</span>
            <Switch checked={r.online_bookable} disabled={!canEdit} onCheckedChange={() => toggleService.mutate(r)} />
          </div>
        ))}
      </Card>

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

function NumberSelect({ label, hint, value, options, suffix = "", disabled, onChange }:
  { label: string; hint?: string; value: number; options: number[]; suffix?: string; disabled?: boolean; onChange: (v: number) => void }) {
  const opts = options.includes(value) ? options : [...options, value].sort((a, b) => a - b);
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Select value={String(value)} disabled={disabled} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>{opts.map((o) => <SelectItem key={o} value={String(o)}>{o}{suffix}</SelectItem>)}</SelectContent>
      </Select>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
