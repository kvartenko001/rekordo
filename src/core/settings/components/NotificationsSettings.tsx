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
  const { toast } = useToast();
  const [p, setP] = useState<NoticePrefs>(getNoticePrefs);
  const update = (next: NoticePrefs) => { setP(next); setNoticePrefs(next); };
  const toggleKind = (k: string) => update({ ...p, off: p.off.includes(k) ? p.off.filter((x) => x !== k) : [...p.off, k] });
  const allOn = p.off.length === 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5" />How notices arrive</CardTitle>
          <CardDescription>Saved on this device. Set it up separately on your phone and on the studio laptop.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor="n-popup" className="flex items-center gap-2"><MessageSquare className="h-4 w-4" />Pop-up</Label>
              <p className="text-sm text-muted-foreground">Show a short message on screen when a new notice comes in.</p>
            </div>
            <Switch id="n-popup" checked={p.popup} onCheckedChange={(v) => update({ ...p, popup: v })} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor="n-sound" className="flex items-center gap-2"><Volume2 className="h-4 w-4" />Sound</Label>
              <p className="text-sm text-muted-foreground">Play a short chime with each new notice.</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => playNoticeSound()}>Test</Button>
              <Switch id="n-sound" checked={p.sound} onCheckedChange={(v) => update({ ...p, sound: v })} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>What you get notified about</CardTitle>
              <CardDescription>Notices about your own jobs. Switched-off kinds don't show in the bell.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => update({ ...p, off: allOn ? NOTICE_KINDS.map((k) => k.id) : [] })}>
              {allOn ? "Turn all off" : "Turn all on"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="divide-y">
          {NOTICE_KINDS.map((k) => (
            <div key={k.id} className="flex items-center justify-between gap-4 py-3">
              <div>
                <Label htmlFor={`k-${k.id}`}>{k.label}</Label>
                <p className="text-sm text-muted-foreground">{k.hint}</p>
              </div>
              <Switch id={`k-${k.id}`} checked={!p.off.includes(k.id)} onCheckedChange={() => toggleKind(k.id)} />
            </div>
          ))}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Changes apply straight away. <button type="button" className="underline" onClick={() => { update(getNoticePrefs(true)); toast({ title: "Back to defaults" }); }}>Reset to defaults</button></p>
    </div>
  );
}
