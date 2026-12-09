import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Bell, Volume2, MessageSquare } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Button } from "@/shared/ui/button";
import { useToast } from "@/shared/hooks/use-toast";
import { getNoticePrefs, setNoticePrefs, playNoticeSound, NOTICE_KINDS, type NoticePrefs } from "@/core/notices/noticePrefs";

/** Which notices reach the bell on this device, and how they announce themselves. */
export default function NotificationsSettings() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [p, setP] = useState<NoticePrefs>(getNoticePrefs);
  const update = (next: NoticePrefs) => { setP(next); setNoticePrefs(next); };
  const toggleKind = (k: string) => update({ ...p, off: p.off.includes(k) ? p.off.filter((x) => x !== k) : [...p.off, k] });
  const allOn = p.off.length === 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5" />{t("ns.how")}</CardTitle>
          <CardDescription>{t("ns.howHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor="n-popup" className="flex items-center gap-2"><MessageSquare className="h-4 w-4" />{t("ns.popup")}</Label>
              <p className="text-sm text-muted-foreground">{t("ns.popupHint")}</p>
            </div>
            <Switch id="n-popup" checked={p.popup} onCheckedChange={(v) => update({ ...p, popup: v })} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor="n-sound" className="flex items-center gap-2"><Volume2 className="h-4 w-4" />{t("ns.sound")}</Label>
              <p className="text-sm text-muted-foreground">{t("ns.soundHint")}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => playNoticeSound()}>{t("ns.test")}</Button>
              <Switch id="n-sound" checked={p.sound} onCheckedChange={(v) => update({ ...p, sound: v })} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>{t("ns.what")}</CardTitle>
              <CardDescription>{t("ns.whatHint")}</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => update({ ...p, off: allOn ? NOTICE_KINDS.map((k) => k.id) : [] })}>
              {allOn ? t("ns.allOff") : t("ns.allOn")}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="divide-y">
          {NOTICE_KINDS.map((k) => (
            <div key={k.id} className="flex items-center justify-between gap-4 py-3">
              <div>
                <Label htmlFor={`k-${k.id}`}>{t(`ns.k.${k.id}`, { defaultValue: k.label })}</Label>
                <p className="text-sm text-muted-foreground">{t(`ns.kh.${k.id}`, { defaultValue: k.hint })}</p>
              </div>
              <Switch id={`k-${k.id}`} checked={!p.off.includes(k.id)} onCheckedChange={() => toggleKind(k.id)} />
            </div>
          ))}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">{t("ns.applies")} <button type="button" className="underline" onClick={() => { update(getNoticePrefs(true)); toast({ title: t("ns.reset") }); }}>{t("ns.resetBtn")}</button></p>
    </div>
  );
}
