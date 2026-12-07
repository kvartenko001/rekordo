import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import QRCode from "qrcode";
import { ArrowLeft, Maximize2, ShieldCheck } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { getActiveNiche } from "@/niches";
import { currentLocaleTag } from "@/shared/lib/money";

interface KioskRow {
  staff_id: number;
  name: string;
  job_position: string | null;
  profile_photo: string | null;
  code: string;
  valid_ms: number;
  checked_in_at: string | null;
  checked_out_at: string | null;
}

const SLOT_MS = 10_000;

/** Link the phone camera opens: the app checks the code against the signed-in employee. */
function checkinUrl(code: string) {
  return `${window.location.origin}${import.meta.env.BASE_URL}checkin?c=${encodeURIComponent(code)}`;
}

/**
 * Studio PC screen: one QR per employee, re-issued every 10 seconds by the database.
 * Employees scan their own code with the phone camera to start / end the shift.
 */
export default function KioskPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<KioskRow[]>([]);
  const [qr, setQr] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const nextAt = useRef(Date.now() + SLOT_MS);
  const timer = useRef<number>();

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("kiosk_codes" as never);
    if (error) {
      setError(error.message);
      timer.current = window.setTimeout(load, 5000);
      return;
    }
    const list = (data ?? []) as unknown as KioskRow[];
    const images: Record<number, string> = {};
    await Promise.all(
      list.map(async (r) => {
        images[r.staff_id] = await QRCode.toDataURL(checkinUrl(r.code), {
          margin: 1,
          width: 360,
          errorCorrectionLevel: "M",
          color: { dark: "#0a0a0b", light: "#ffffff" },
        });
      }),
    );
    setRows(list);
    setQr(images);
    setError(null);
    const wait = (list[0]?.valid_ms ?? SLOT_MS) + 150; // refresh right after the slot rolls over
    nextAt.current = Date.now() + wait;
    timer.current = window.setTimeout(load, wait);
  }, []);

  useEffect(() => {
    load();
    const tick = window.setInterval(() => setNow(Date.now()), 200);
    return () => {
      window.clearTimeout(timer.current);
      window.clearInterval(tick);
    };
  }, [load]);

  const left = Math.max(0, nextAt.current - now);
  const progress = left / SLOT_MS;
  const time = new Date(now).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const fmt = (iso: string | null) =>
    iso ? new Date(iso).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-4">
        <div className="flex items-center gap-4">
          <Link to="/work-shifts" className="rounded-md p-2 text-muted-foreground hover:bg-muted" aria-label={t("common.back")}>
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <div className="text-xl font-bold">
              <span className="text-accent">Rekordo</span> {getActiveNiche().productSuffix} · {t("kiosk.title")}
            </div>
            <div className="text-sm text-muted-foreground">{t("kiosk.instruction")}</div>
          </div>
        </div>
        <div className="flex items-center gap-5">
          <div className="text-right">
            <div className="text-3xl font-bold tabular-nums">{time}</div>
            <div className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-accent" />
              {t("kiosk.refreshIn", { s: Math.ceil(left / 1000) })}
            </div>
          </div>
          <button
            type="button"
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
            className="rounded-md border border-border p-2 text-muted-foreground hover:bg-muted"
            aria-label={t("kiosk.fullscreen")}
          >
            <Maximize2 className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* slot progress */}
      <div className="h-1 w-full bg-muted">
        <div className="h-1 bg-accent transition-[width] duration-200 ease-linear" style={{ width: `${progress * 100}%` }} />
      </div>

      {error && <div className="m-6 rounded-lg border border-destructive/50 p-4 text-destructive">{error}</div>}

      <main className="grid gap-5 p-6 [grid-template-columns:repeat(auto-fill,minmax(230px,1fr))]">
        {rows.map((r) => {
          const onShift = r.checked_in_at && !r.checked_out_at;
          return (
            <div
              key={r.staff_id}
              className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-4"
              style={onShift ? { boxShadow: "0 0 0 1px hsl(var(--accent) / .6), 0 0 24px -6px hsl(var(--accent))" } : undefined}
            >
              <div className="w-full text-center">
                <div className="truncate text-lg font-semibold">{r.name}</div>
                <div className="truncate text-xs text-muted-foreground">{r.job_position}</div>
              </div>
              {qr[r.staff_id] ? (
                <img src={qr[r.staff_id]} alt={t("kiosk.qrFor", { name: r.name })} className="aspect-square w-full max-w-[220px] rounded-xl" />
              ) : (
                <div className="aspect-square w-full max-w-[220px] animate-pulse rounded-xl bg-muted" />
              )}
              <div className="text-sm">
                {onShift ? (
                  <span className="font-medium text-accent">{t("kiosk.onShiftSince", { time: fmt(r.checked_in_at) })}</span>
                ) : r.checked_out_at ? (
                  <span className="text-muted-foreground">
                    {t("kiosk.finished", { from: fmt(r.checked_in_at), to: fmt(r.checked_out_at) })}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{t("kiosk.notYet")}</span>
                )}
              </div>
            </div>
          );
        })}
      </main>
    </div>
  );
}
