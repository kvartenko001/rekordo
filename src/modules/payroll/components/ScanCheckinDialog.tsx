import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import jsQR from "jsqr";
import { CameraOff, CheckCircle2, Loader2, LogOut, RotateCcw, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { currentLocaleTag } from "@/shared/lib/money";
import { codeFromScan, runCheck, workedMinutes, CHECK_ERRORS, type CheckResult } from "@/modules/payroll/lib/checkin";

type State =
  | { kind: "scanning" }
  | { kind: "checking" }
  | { kind: "done"; result: CheckResult }
  | { kind: "error"; key: string }
  | { kind: "nocamera" };

/**
 * "Start shift" / "End shift" on the employee's phone: the camera opens inside Rekordo,
 * the person points it at their own code on the studio kiosk, and the shift starts or ends.
 */
export function ScanCheckinDialog({ open, onOpenChange, mode }: { open: boolean; onOpenChange: (v: boolean) => void; mode: "in" | "out" }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<State>({ kind: "scanning" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    setState({ kind: "scanning" });
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    const stop = () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((tr) => tr.stop());
    };

    const tick = async () => {
      if (stopped) return;
      const v = video.current;
      if (v && ctx && v.readyState >= 2 && v.videoWidth) {
        const scale = Math.min(1, 640 / v.videoWidth);
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        const code = found ? codeFromScan(found.data) : null;
        if (code) {
          stop();
          if (navigator.vibrate) navigator.vibrate(60);
          setState({ kind: "checking" });
          try {
            const result = await runCheck(code);
            setState({ kind: "done", result });
            qc.invalidateQueries({ queryKey: ["my-shifts"] });
          } catch (e) {
            setState({ kind: "error", key: (e as Error).message });
          }
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play().catch(() => {});
        }
        raf = requestAnimationFrame(tick);
      } catch {
        setState({ kind: "nocamera" });
      }
    })();

    return stop;
  }, [open, attempt, qc]);

  const time = (iso: string) => new Date(iso).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" });
  const errorText = (key: string) => (CHECK_ERRORS.includes(key) ? t(`checkin.error.${key}`) : key);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "in" ? t("scan.titleIn") : t("scan.titleOut")}</DialogTitle>
          <DialogDescription>{t("scan.hint")}</DialogDescription>
        </DialogHeader>

        {(state.kind === "scanning" || state.kind === "checking") && (
          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black">
            <video ref={video} className="h-full w-full object-cover" playsInline muted />
            <div className="pointer-events-none absolute inset-[14%] rounded-2xl border-2 border-accent/90"
              style={{ boxShadow: "0 0 0 9999px rgb(0 0 0 / .45)" }} />
            {state.kind === "checking" && (
              <div className="absolute inset-0 grid place-items-center bg-black/60">
                <Loader2 className="h-10 w-10 animate-spin text-accent" />
              </div>
            )}
          </div>
        )}

        {state.kind === "done" && (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            {state.result.action === "in"
              ? <CheckCircle2 className="h-16 w-16 text-accent" />
              : <LogOut className="h-16 w-16 text-accent" />}
            <div className="text-2xl font-bold">{state.result.action === "in" ? t("checkin.started") : t("checkin.ended")}</div>
            <div className="text-muted-foreground">{state.result.staff_name} · {time(state.result.at)}</div>
            {state.result.action === "out" && (
              <div className="text-muted-foreground">
                {t("checkin.worked", { h: Math.floor(workedMinutes(state.result) / 60), m: workedMinutes(state.result) % 60 })}
              </div>
            )}
            <Button className="mt-2 w-full" onClick={() => onOpenChange(false)}>{t("scan.close")}</Button>
          </div>
        )}

        {state.kind === "error" && (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <XCircle className="h-14 w-14 text-destructive" />
            <div className="font-semibold">{t("checkin.failed")}</div>
            <div className="text-sm text-muted-foreground">{errorText(state.key)}</div>
            <Button className="mt-2 w-full gap-2" onClick={() => setAttempt((a) => a + 1)}><RotateCcw className="h-4 w-4" />{t("scan.again")}</Button>
          </div>
        )}

        {state.kind === "nocamera" && (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <CameraOff className="h-12 w-12 text-muted-foreground" />
            <div className="font-semibold">{t("scan.noCamera")}</div>
            <div className="text-sm text-muted-foreground">{t("scan.noCameraHint")}</div>
            <Button variant="outline" className="mt-2 w-full gap-2" onClick={() => setAttempt((a) => a + 1)}><RotateCcw className="h-4 w-4" />{t("scan.again")}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
