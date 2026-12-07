import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, LogOut, XCircle, Loader2 } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { currentLocaleTag } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";

interface CheckResult {
  action: "in" | "out";
  at: string;
  staff_name: string;
  start_time: string;
  end_time: string;
}

const KNOWN_ERRORS = ["invalid_code", "expired_code", "not_your_code", "code_already_used", "subscription_inactive", "no_organization"];

/** Opened by the phone camera from the kiosk QR: starts or ends the employee's shift. */
export default function CheckinPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const code = params.get("c");
    if (!code) {
      setError("invalid_code");
      return;
    }
    supabase.rpc("staff_check" as never, { _code: code } as never).then(({ data, error }) => {
      if (error) {
        const key = KNOWN_ERRORS.find((k) => error.message.includes(k));
        setError(key ?? error.message);
      } else {
        setResult(data as unknown as CheckResult);
        qc.invalidateQueries({ queryKey: ["my-shifts"] });
      }
    });
  }, [params, qc]);

  const time = (iso: string) => new Date(iso).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" });

  const worked = (() => {
    if (!result || result.action !== "out") return null;
    const [sh, sm] = result.start_time.split(":").map(Number);
    const [eh, em] = result.end_time.split(":").map(Number);
    const mins = Math.max(0, eh * 60 + em - (sh * 60 + sm));
    return t("checkin.worked", { h: Math.floor(mins / 60), m: mins % 60 });
  })();

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-6 p-6 text-center">
      {!result && !error && (
        <>
          <Loader2 className="h-12 w-12 animate-spin text-accent" />
          <div className="text-muted-foreground">{t("checkin.checking")}</div>
        </>
      )}
      {result && (
        <>
          {result.action === "in" ? (
            <CheckCircle2 className="h-20 w-20 text-accent" style={{ filter: "drop-shadow(0 0 16px hsl(var(--accent)))" }} />
          ) : (
            <LogOut className="h-20 w-20 text-accent" style={{ filter: "drop-shadow(0 0 16px hsl(var(--accent)))" }} />
          )}
          <div>
            <div className="text-3xl font-bold">
              {result.action === "in" ? t("checkin.started") : t("checkin.ended")}
            </div>
            <div className="mt-2 text-lg text-muted-foreground">
              {result.staff_name} · {time(result.at)}
            </div>
            {worked && <div className="mt-1 text-muted-foreground">{worked}</div>}
          </div>
        </>
      )}
      {error && (
        <>
          <XCircle className="h-20 w-20 text-destructive" />
          <div className="max-w-sm">
            <div className="text-2xl font-bold">{t("checkin.failed")}</div>
            <div className="mt-2 text-muted-foreground">
              {KNOWN_ERRORS.includes(error) ? t(`checkin.error.${error}`) : error}
            </div>
          </div>
        </>
      )}
      <Button asChild variant="outline">
        <Link to="/my-shift">{t("nav.myShift")}</Link>
      </Button>
    </div>
  );
}
