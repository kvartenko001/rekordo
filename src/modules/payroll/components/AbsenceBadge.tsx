import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { CalendarOff, Plane, Siren, Thermometer, UserX, type LucideIcon } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { currentLocaleTag } from "@/shared/lib/money";
import { useMembership, isManager } from "@/shared/api/organization";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { useAbsences, ymd, type Absence, type AbsenceKind } from "@/modules/payroll/lib/absence";

const ICON: Record<AbsenceKind, LucideIcon> = { sick: Thermometer, emergency: Siren, day_off: CalendarOff, vacation: Plane, other: UserX };
export const KIND_TONE: Record<AbsenceKind, string> = {
  sick: "bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/40",
  emergency: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/40",
  day_off: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/40",
  vacation: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/40",
  other: "bg-muted text-foreground border-border",
};

export function KindIcon({ kind, className }: { kind: AbsenceKind; className?: string }) {
  const I = ICON[kind] ?? UserX;
  return <I className={className} />;
}

/** "9 Dec" or "9–11 Dec". */
export function spanText(a: Pick<Absence, "starts_on" | "ends_on">) {
  const f = (s: string, o: Intl.DateTimeFormatOptions) => new Date(s + "T12:00:00").toLocaleDateString(currentLocaleTag(), o);
  if (a.starts_on === a.ends_on) return f(a.starts_on, { day: "numeric", month: "short" });
  return `${f(a.starts_on, { day: "numeric", month: "short" })} – ${f(a.ends_on, { day: "numeric", month: "short" })}`;
}

export function AbsenceChip({ a, withName = true, className }: { a: Absence; withName?: boolean; className?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs", KIND_TONE[a.kind], className)}
      title={a.reason ?? undefined}>
      <KindIcon kind={a.kind} className="h-3.5 w-3.5 shrink-0" />
      {withName && <span className="font-medium">{a.staff?.name}</span>}
      <span className="whitespace-nowrap">{t(`abs.kind.${a.kind}`)} · {spanText(a)}</span>
    </span>
  );
}

/** Who is out in the days on screen. Shown on the calendar to everyone. */
export function AbsenceStrip({ from, to }: { from: Date; to: Date }) {
  const { t } = useTranslation();
  const { data: me } = useMembership();
  const q = useAbsences(ymd(from), ymd(to));
  const rows = q.data?.rows ?? [];
  if (!rows.length) return null;
  return (
    <Card className="border-rose-400/50">
      <CardContent className="p-3 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold mr-1"><UserX className="h-4 w-4 text-rose-500" />{t("abs.outTitle")}</span>
        {rows.map((a) => <AbsenceChip key={a.id} a={a} />)}
        {isManager(me?.role) && (
          <Button size="sm" variant="ghost" className="ml-auto h-7 text-xs" asChild><Link to="/absences">{t("abs.manage")}</Link></Button>
        )}
      </CardContent>
    </Card>
  );
}
