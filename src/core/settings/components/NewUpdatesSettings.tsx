import { useState } from "react";
import { Sparkles, RefreshCw, CheckCircle2, MessageSquarePlus } from "lucide-react";
import { useMembership } from "@/shared/api/organization";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/hooks/use-toast";

/** Real release notes, newest first. Add a line here with every release that studios will notice. */
const RELEASES: { date: string; title: string; items: string[] }[] = [
  {
    date: "2026-12-09",
    title: "Settings that save, and a new home screen",
    items: [
      "Team access lists the real people in your studio: change roles, remove access, invite by link.",
      "Plan, billing details, business details and integration requests now save for the whole studio.",
      "Notification settings control the bell: which notices you get, sound and pop-ups.",
      "Finance shows revenue, average ticket, payment methods and top services.",
    ],
  },
  {
    date: "2026-12-08",
    title: "Online booking and team notices",
    items: [
      "Each studio gets its own booking link and QR; requests land in the calendar.",
      "Clients get a confirmation and a reminder before the visit.",
      "Several people can work on one booking, and each gets their own notice.",
      "Start and end a shift by scanning the studio's QR with the phone camera.",
    ],
  },
  {
    date: "2026-12-07",
    title: "Rekordo Detail",
    items: [
      "QR shift kiosk, My shift and staff invites.",
      "Interface in English, German, Russian and Ukrainian.",
      "Every studio's data kept apart in its own space.",
    ],
  },
];

const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
const FEEDBACK = "rekordo.detail@gmail.com";

/** What changed in Rekordo. The app updates itself; this screen shows the version and lets you reload to the newest. */
export default function NewUpdatesSettings() {
  const { toast } = useToast();
  const { data: me } = useMembership();
  const [checking, setChecking] = useState(false);
  const [idea, setIdea] = useState("");
  const built = typeof __BUILD_TIME__ === "string" ? __BUILD_TIME__ : new Date().toISOString();

  const check = async () => {
    setChecking(true);
    try {
      const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
      await reg?.update();
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
        toast({ title: "Updating…" });
        setTimeout(() => location.reload(), 600);
        return;
      }
      toast({ title: "You're on the newest version" });
    } catch {
      toast({ title: "Reloading to check…" });
      location.reload();
    } finally {
      setChecking(false);
    }
  };

  const mail = `mailto:${FEEDBACK}?subject=${encodeURIComponent(`Idea for Rekordo · ${me?.org.name ?? ""}`)}&body=${encodeURIComponent(idea)}`;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-primary" />Version</CardTitle>
          <CardDescription>Rekordo updates itself. Built {new Date(built).toLocaleString()}.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" className="gap-2" onClick={check} disabled={checking}>
            <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />Check for updates
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5" />What's new</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {RELEASES.map((r, i) => (
            <div key={r.date} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{r.title}</p>
                {i === 0 && <Badge className="bg-primary text-primary-foreground">Latest</Badge>}
                <span className="text-xs text-muted-foreground">{fmt(r.date)}</span>
              </div>
              <ul className="space-y-1.5 text-sm text-muted-foreground list-disc pl-5">
                {r.items.map((it) => <li key={it}>{it}</li>)}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><MessageSquarePlus className="h-5 w-5" />Suggest a feature</CardTitle>
          <CardDescription>Tell us what would save your studio time. It goes straight to the team.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea rows={3} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="It would help if Rekordo could…" />
          <Button asChild disabled={!idea.trim()}><a href={idea.trim() ? mail : undefined} aria-disabled={!idea.trim()}>Send idea</a></Button>
          <p className="text-xs text-muted-foreground">Opens your email app, addressed to {FEEDBACK}.</p>
        </CardContent>
      </Card>
    </div>
  );
}
