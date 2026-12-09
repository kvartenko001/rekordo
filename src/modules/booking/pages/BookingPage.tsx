import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowLeft, CalendarCheck, Car, Check, Clock, Loader2, MapPin, Phone } from "lucide-react";
import { db, dbErrorCode } from "@/shared/api/db";
import { formatMoney, currentLocaleTag } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { Checkbox } from "@/shared/ui/checkbox";
import { cn } from "@/shared/lib/utils";

interface Service { id: number; name: string; description: string | null; category: string | null; duration: number; price: number | null }
interface PageData {
  studio: string; currency: string; timezone: string; today: string; intro: string | null;
  address: string | null; phone: string | null;
  hours: Record<string, [string, string] | null>; max_days_ahead: number; services: Service[];
}
interface Slot { at: string; time: string }
interface Booked { ref: string; time: string; date: string; service: string }

const DAYS_SHOWN = 21;

/** yyyy-mm-dd + n days, without time-zone surprises. */
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const isoDow = (iso: string) => ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(currentLocaleTag(), { timeZone: "UTC", ...opts });
const fmtDuration = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : `${min} min`);

/** Public page where clients book a time. No login. */
export default function BookingPage() {
  const { slug = "" } = useParams();
  const { t } = useTranslation();
  const [service, setService] = useState<Service | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [offset, setOffset] = useState(0);
  const [form, setForm] = useState({ name: "", phone: "", email: "", brand: "", model: "", plate: "", note: "" });
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState<Booked | null>(null);

  const page = useQuery({
    queryKey: ["booking-page", slug],
    queryFn: async () => {
      const { data, error } = await db.rpc("booking_page", { _slug: slug });
      if (error) throw error;
      return data as PageData | null;
    },
  });
  const p = page.data;

  useEffect(() => { if (p) document.title = `${p.studio} · ${t("booking.title")}`; }, [p, t]);

  const days = useMemo(() => {
    if (!p) return [];
    const last = Math.min(p.max_days_ahead, 365);
    return Array.from({ length: Math.min(DAYS_SHOWN, last + 1 - offset) }, (_, i) => addDays(p.today, offset + i))
      .map((d) => ({ d, open: !!p.hours[String(isoDow(d))] }));
  }, [p, offset]);

  const slots = useQuery({
    queryKey: ["booking-slots", slug, service?.id, day],
    enabled: !!service && !!day,
    queryFn: async () => {
      const { data, error } = await db.rpc("booking_slots", { _slug: slug, _service: service!.id, _day: day });
      if (error) throw error;
      return (data ?? []) as Slot[];
    },
  });

  const book = useMutation({
    mutationFn: async () => {
      const { data, error } = await db.rpc("booking_create", {
        _slug: slug, _service: service!.id, _start: slot!.at,
        _name: form.name, _phone: form.phone, _email: form.email,
        _brand: form.brand, _model: form.model, _plate: form.plate,
        _note: form.note, _consent: consent,
      });
      if (error) throw error;
      return data as Booked;
    },
    onSuccess: (r) => setDone(r),
    onError: (e) => {
      if (dbErrorCode(e) === "slot_taken") { setSlot(null); slots.refetch(); }
    },
  });

  const errorCode = book.error ? dbErrorCode(book.error) : null;
  const errorText = errorCode
    ? t(`booking.error.${errorCode}`, { defaultValue: t("booking.error.generic") })
    : null;

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const canSend = form.name.trim().length > 1 && (form.phone.replace(/\D/g, "").length >= 6 || /\S+@\S+\.\S+/.test(form.email))
    && form.brand.trim() && form.model.trim() && consent && !book.isPending;

  if (page.isLoading) {
    return <Shell><div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div></Shell>;
  }
  if (!p) {
    return (
      <Shell>
        <div className="py-24 text-center space-y-2">
          <h1 className="text-xl font-semibold">{t("booking.closedTitle")}</h1>
          <p className="text-muted-foreground">{t("booking.closedText")}</p>
        </div>
      </Shell>
    );
  }

  const money = (v: number | null) => (v == null ? null : formatMoney(v, p.currency, v % 1 ? 2 : 0));

  if (done) {
    return (
      <Shell studio={p.studio}>
        <div className="rounded-2xl border bg-card p-6 md:p-8 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-primary/15 text-primary grid place-items-center"><Check className="h-6 w-6" /></div>
          <h1 className="text-2xl font-bold">{t("booking.doneTitle")}</h1>
          <p className="text-muted-foreground">{t("booking.doneText", { studio: p.studio })}</p>
          <div className="rounded-xl bg-muted/50 p-4 text-left space-y-1 text-sm">
            <div className="font-semibold">{done.service}</div>
            <div>{fmtDay(done.date, { weekday: "long", day: "numeric", month: "long" })} · {done.time}</div>
            <div className="text-muted-foreground">{form.brand} {form.model} {form.plate && `· ${form.plate.toUpperCase()}`}</div>
            <div className="text-muted-foreground">{t("booking.reference")}: <span className="font-mono">{done.ref}</span></div>
          </div>
          <Contacts p={p} />
        </div>
      </Shell>
    );
  }

  return (
    <Shell studio={p.studio}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">{t("booking.title")}</h1>
          <p className="text-muted-foreground mt-1">{p.intro || t("booking.intro", { studio: p.studio })}</p>
        </div>

        {/* 1. service */}
        <Step n={1} title={t("booking.stepService")} done={!!service}
          summary={service && `${service.name} · ${fmtDuration(service.duration)}`} onEdit={() => { setService(null); setDay(null); setSlot(null); }}>
          {p.services.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("booking.noServices")}</p>
          ) : (
            <div className="grid-cols-1 grid gap-2 sm:grid-cols-2">
              {p.services.map((s) => (
                <button key={s.id} type="button" onClick={() => { setService(s); setSlot(null); }}
                  className="text-left rounded-xl border bg-card p-4 hover:border-primary transition-colors">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium">{s.name}</span>
                    {money(s.price) && <span className="font-semibold whitespace-nowrap">{money(s.price)}</span>}
                  </div>
                  {s.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{s.description}</p>}
                  <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1"><Clock className="h-3 w-3" />{fmtDuration(s.duration)}</p>
                </button>
              ))}
            </div>
          )}
        </Step>

        {/* 2. date and time */}
        {service && (
          <Step n={2} title={t("booking.stepTime")} done={!!slot}
            summary={slot && day && `${fmtDay(day, { weekday: "short", day: "numeric", month: "short" })} · ${slot.time}`}
            onEdit={() => setSlot(null)}>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - DAYS_SHOWN))} aria-label={t("booking.earlier")}>
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="flex gap-2 overflow-x-auto pb-1 -mb-1">
                {days.map(({ d, open }) => (
                  <button key={d} type="button" disabled={!open} onClick={() => { setDay(d); setSlot(null); }}
                    className={cn("shrink-0 w-[58px] rounded-xl border py-2 text-center transition-colors",
                      day === d ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:border-primary",
                      !open && "opacity-35 cursor-not-allowed hover:border-border")}>
                    <div className="text-[11px] uppercase">{fmtDay(d, { weekday: "short" })}</div>
                    <div className="text-lg font-bold leading-tight">{fmtDay(d, { day: "numeric" })}</div>
                    <div className="text-[11px]">{fmtDay(d, { month: "short" })}</div>
                  </button>
                ))}
              </div>
              <Button variant="outline" size="icon" className="h-9 w-9 shrink-0"
                disabled={offset + DAYS_SHOWN > p.max_days_ahead}
                onClick={() => setOffset((o) => o + DAYS_SHOWN)} aria-label={t("booking.later")}>
                <ArrowLeft className="h-4 w-4 rotate-180" />
              </Button>
            </div>
            {day && (
              <div className="mt-4">
                {slots.isLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                ) : (slots.data ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("booking.noTimes")}</p>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {slots.data!.map((s) => (
                      <button key={s.at} type="button" onClick={() => setSlot(s)}
                        className={cn("rounded-lg border py-2 text-sm font-medium tabular-nums transition-colors",
                          slot?.at === s.at ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:border-primary")}>
                        {s.time}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Step>
        )}

        {/* 3. contact and car */}
        {service && slot && (
          <Step n={3} title={t("booking.stepDetails")}>
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (canSend) book.mutate(); }}>
              <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
                <Field label={t("booking.name")} required><Input value={form.name} onChange={set("name")} autoComplete="name" required /></Field>
                <Field label={t("booking.phone")}><Input value={form.phone} onChange={set("phone")} type="tel" autoComplete="tel" inputMode="tel" /></Field>
                <Field label={t("booking.email")} className="sm:col-span-2"><Input value={form.email} onChange={set("email")} type="email" autoComplete="email" /></Field>
              </div>
              <p className="text-xs text-muted-foreground -mt-2">{t("booking.contactHint")}</p>
              <div className="flex items-center gap-2 pt-2 text-sm font-medium"><Car className="h-4 w-4" />{t("booking.car")}</div>
              <div className="grid gap-4 grid-cols-2 sm:grid-cols-3">
                <Field label={t("booking.brand")} required><Input value={form.brand} onChange={set("brand")} placeholder="Porsche" required /></Field>
                <Field label={t("booking.model")} required><Input value={form.model} onChange={set("model")} placeholder="911" required /></Field>
                <Field label={t("booking.plate")} className="col-span-2 sm:col-span-1"><Input value={form.plate} onChange={set("plate")} className="uppercase" /></Field>
              </div>
              <Field label={t("booking.note")}><Textarea value={form.note} onChange={set("note")} rows={3} maxLength={1000} placeholder={t("booking.notePlaceholder")} /></Field>
              <label className="flex items-start gap-3 text-sm cursor-pointer">
                <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
                <span className="text-muted-foreground">{t("booking.consent", { studio: p.studio })}</span>
              </label>
              {errorText && <p className="text-sm text-destructive">{errorText}</p>}
              <Button type="submit" size="lg" className="w-full gap-2" disabled={!canSend}>
                {book.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarCheck className="h-4 w-4" />}
                {t("booking.send")}
              </Button>
              <p className="text-xs text-muted-foreground text-center">{t("booking.afterSend")}</p>
            </form>
          </Step>
        )}

        <Contacts p={p} />
      </div>
    </Shell>
  );
}

function Shell({ studio, children }: { studio?: string; children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto max-w-2xl px-4 h-14 flex items-center justify-between">
          <span className="font-semibold truncate">{studio}</span>
          <span className="text-xs text-muted-foreground">{t("booking.poweredBy")} <span className="text-accent font-semibold">Rekordo</span></span>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6 md:py-10">{children}</main>
    </div>
  );
}

function Step({ n, title, done, summary, onEdit, children }:
  { n: number; title: string; done?: boolean; summary?: string | null | false; onEdit?: () => void; children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-2xl border bg-card/50 p-4 md:p-5">
      <div className="flex items-center gap-3 mb-3">
        <span className={cn("h-7 w-7 rounded-full grid place-items-center text-sm font-semibold shrink-0",
          done ? "bg-primary text-primary-foreground" : "bg-muted")}>{done ? <Check className="h-4 w-4" /> : n}</span>
        <h2 className="font-semibold">{title}</h2>
        {done && summary && (
          <button type="button" onClick={onEdit} className="ml-auto text-sm text-muted-foreground hover:text-foreground truncate">
            {summary} · <span className="underline">{t("booking.change")}</span>
          </button>
        )}
      </div>
      {!(done && summary) && children}
    </section>
  );
}

function Field({ label, required, className, children }: { label: string; required?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label>{label}{required && <span className="text-destructive"> *</span>}</Label>
      {children}
    </div>
  );
}

function Contacts({ p }: { p: PageData }) {
  if (!p.address && !p.phone) return null;
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground justify-center">
      {p.address && <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{p.address}</span>}
      {p.phone && <a href={`tel:${p.phone.replace(/\s/g, "")}`} className="flex items-center gap-1.5 hover:text-foreground"><Phone className="h-4 w-4" />{p.phone}</a>}
    </div>
  );
}
