import { currentLocaleTag } from "@/shared/lib/money";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Sparkles, RefreshCw, CheckCircle2, MessageSquarePlus } from "lucide-react";
import { useMembership } from "@/shared/api/organization";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/hooks/use-toast";

/** Real release notes, newest first: a key per release, its texts are in the translations (rel.<key>.title, rel.<key>.1…n). */
const RELEASES: { date: string; key: string; n: number }[] = [
  { date: "2026-12-09", key: "mobile", n: 4 },
  { date: "2026-12-09", key: "team", n: 4 },
  { date: "2026-12-09", key: "stock", n: 4 },
  { date: "2026-12-09", key: "settings", n: 4 },
  { date: "2026-12-08", key: "booking", n: 4 },
];

const fmt = (iso: string) => new Date(iso).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "long", year: "numeric" });
const FEEDBACK = "rekordo.detail@gmail.com";

/** What changed in Rekordo. The app updates itself; this screen shows the version and lets you reload to the newest. */
export default function NewUpdatesSettings() {
  const { t } = useTranslation();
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
        toast({ title: t("upd.updating") });
        setTimeout(() => location.reload(), 600);
        return;
      }
      toast({ title: t("upd.newest") });
    } catch {
      toast({ title: t("upd.reloading") });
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
          <CardTitle className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-primary" />{t("upd.version")}</CardTitle>
          <CardDescription>{t("upd.versionHint", { date: new Date(built).toLocaleString(currentLocaleTag(), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) })}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" className="gap-2" onClick={check} disabled={checking}>
            <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />{t("upd.check")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5" />{t("upd.whatsNew")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {RELEASES.map((r, i) => (
            <div key={r.key} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{t(`rel.${r.key}.title`)}</p>
                {i === 0 && <Badge className="bg-primary text-primary-foreground">{t("upd.latest")}</Badge>}
                <span className="text-xs text-muted-foreground">{fmt(r.date)}</span>
              </div>
              <ul className="space-y-1.5 text-sm text-muted-foreground list-disc pl-5">
                {Array.from({ length: r.n }, (_, j) => <li key={j}>{t(`rel.${r.key}.${j + 1}`)}</li>)}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><MessageSquarePlus className="h-5 w-5" />{t("upd.suggest")}</CardTitle>
          <CardDescription>{t("upd.suggestHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea rows={3} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder={t("upd.ideaPh")} />
          <Button asChild disabled={!idea.trim()}><a href={idea.trim() ? mail : undefined} aria-disabled={!idea.trim()}>{t("upd.send")}</a></Button>
          <p className="text-xs text-muted-foreground">{t("upd.opensMail", { email: FEEDBACK })}</p>
        </CardContent>
      </Card>
    </div>
  );
}
