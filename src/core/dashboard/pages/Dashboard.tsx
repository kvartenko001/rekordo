import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Check, Plus, Minus, RotateCcw, ChevronLeft, ChevronRight, GripVertical } from "lucide-react";
import { useMembership, type OrgRole } from "@/shared/api/organization";
import { readLocal, writeLocal } from "@/shared/api/orgSettings";
import { currentLocaleTag } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/shared/ui/sheet";
import { BookingSheet } from "@/modules/appointments/components/BookingSheet";
import { useDashboardData } from "@/core/dashboard/useDashboardData";
import { WIDGETS, DEFAULT_LAYOUT, type Size } from "@/core/dashboard/widgets";

type Item = { id: string; size: Size };
const SPAN: Record<Size, string> = {
  s: "col-span-1 row-span-1",
  m: "col-span-2 row-span-1",
  l: "col-span-2 lg:col-span-4 row-span-2",
};

/**
 * Home screen made of widgets, like an iPhone home screen: numbers, rings, charts, a mini week,
 * today's cars. "Edit" lets each person add, remove, move and resize widgets; the layout is kept on this device.
 */
export default function Dashboard() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const role: OrgRole = me?.role ?? "staff";
  const key = `rk.dash.v1.${me?.orgId ?? "x"}.${role}`;
  const data = useDashboardData();

  const allowed = useMemo(() => WIDGETS.filter((w) => !w.roles || w.roles.includes(role)).filter((w) => w.id !== "myJobs" || me?.staffId), [role, me?.staffId]);
  const [layout, setLayout] = useState<Item[]>(DEFAULT_LAYOUT[role]);
  useEffect(() => {
    if (!me) return;
    const saved = readLocal<{ items: Item[] | null }>(key, { items: null }).items;
    setLayout((saved ?? DEFAULT_LAYOUT[role]).filter((i) => allowed.some((w) => w.id === i.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.orgId, role]);
  const save = (next: Item[]) => { setLayout(next); writeLocal(key, { items: next }); };

  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [booking, setBooking] = useState<{ id?: number | null } | null>(null);

  const move = (id: string, dir: number) => {
    const i = layout.findIndex((x) => x.id === id), j = i + dir;
    if (j < 0 || j >= layout.length) return;
    const next = [...layout]; [next[i], next[j]] = [next[j], next[i]]; save(next);
  };
  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const next = layout.filter((x) => x.id !== dragId);
    const at = next.findIndex((x) => x.id === targetId);
    next.splice(at, 0, layout.find((x) => x.id === dragId)!);
    save(next);
  };
  const hidden = allowed.filter((w) => !layout.some((x) => x.id === w.id));
  const hour = new Date().getHours();
  const greet = t(hour < 12 ? "dash.morning" : hour < 18 ? "dash.afternoon" : "dash.evening");

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{new Date().toLocaleDateString(currentLocaleTag(), { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="rk-keep text-xl md:text-3xl font-bold text-foreground">{greet}{me?.org.name ? `, ${me.org.name.split(" · ")[0]}` : ""}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {editing ? (
            <>
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => save(DEFAULT_LAYOUT[role].filter((i) => allowed.some((w) => w.id === i.id)))}><RotateCcw className="h-4 w-4" />{t("dash.reset")}</Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setAdding(true)} disabled={!hidden.length}><Plus className="h-4 w-4" />{t("dash.addWidget")}</Button>
              <Button size="sm" className="gap-1.5" onClick={() => setEditing(false)}><Check className="h-4 w-4" />{t("dash.done")}</Button>
            </>
          ) : (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" />{t("dash.edit")}</Button>
          )}
        </div>
      </div>

      {editing && <p className="text-xs text-muted-foreground">{t("dash.editHint")}</p>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 auto-rows-[176px] grid-flow-dense">
        {layout.map((item, idx) => {
          const w = allowed.find((x) => x.id === item.id);
          if (!w) return null;
          return (
            <Card key={item.id}
              draggable={editing}
              onDragStart={() => setDragId(item.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => { if (editing) e.preventDefault(); }}
              onDrop={() => dropOn(item.id)}
              className={cn("relative overflow-hidden p-4 transition-shadow", SPAN[item.size], item.size === "m" && WIDGETS.find((w) => w.id === item.id)?.tall && "row-span-2",
                editing && "rk-wiggle cursor-grab select-none", dragId === item.id && "opacity-40")}
              style={editing ? { animationDelay: `${(idx % 5) * -0.07}s` } : undefined}>
              <div className={cn("h-full", editing && "pointer-events-none")}>
                {data.data ? w.render({ data: data.data, size: item.size, openBooking: (id) => setBooking({ id: id ?? null }), staffId: me?.staffId ?? null })
                  : <div className="h-full animate-pulse rounded-lg bg-muted/40" />}
              </div>
              {editing && (
                <>
                  <button type="button" onClick={() => save(layout.filter((x) => x.id !== item.id))} aria-label={t("dash.remove")}
                    className="absolute left-2 top-2 z-10 h-6 w-6 rounded-full bg-destructive text-destructive-foreground grid place-items-center shadow"><Minus className="h-4 w-4" /></button>
                  <GripVertical className="absolute right-2 top-2 h-4 w-4 text-muted-foreground" />
                  <div className="absolute inset-x-0 bottom-2 z-10 flex items-center justify-center gap-1">
                    <button type="button" onClick={() => move(item.id, -1)} className="h-7 w-7 rounded-full bg-background/90 border grid place-items-center" aria-label={t("dash.moveLeft")}><ChevronLeft className="h-4 w-4" /></button>
                    {w.sizes.length > 1 && w.sizes.map((s) => (
                      <button key={s} type="button" onClick={() => save(layout.map((x) => x.id === item.id ? { ...x, size: s } : x))}
                        className={cn("h-7 min-w-7 px-2 rounded-full border text-[11px] font-semibold", item.size === s ? "bg-accent text-accent-foreground border-accent" : "bg-background/90")}>
                        {t(`dash.size.${s}`)}
                      </button>
                    ))}
                    <button type="button" onClick={() => move(item.id, 1)} className="h-7 w-7 rounded-full bg-background/90 border grid place-items-center" aria-label={t("dash.moveRight")}><ChevronRight className="h-4 w-4" /></button>
                  </div>
                </>
              )}
            </Card>
          );
        })}
        {editing && hidden.length > 0 && (
          <button type="button" onClick={() => setAdding(true)} className="col-span-1 rounded-xl border-2 border-dashed grid place-items-center text-muted-foreground hover:text-foreground hover:border-foreground/40">
            <span className="flex flex-col items-center gap-2 text-sm"><Plus className="h-6 w-6" />{t("dash.addWidget")}</span>
          </button>
        )}
      </div>

      <Sheet open={adding} onOpenChange={setAdding}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader className="text-left">
            <SheetTitle>{t("dash.addWidget")}</SheetTitle>
            <SheetDescription>{t("dash.addHint")}</SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-2">
            {hidden.length === 0 && <p className="text-sm text-muted-foreground">{t("dash.allAdded")}</p>}
            {hidden.map((w) => (
              <button key={w.id} type="button" onClick={() => { save([...layout, { id: w.id, size: w.def }]); setAdding(false); }}
                className="w-full flex items-start gap-3 rounded-xl border p-3 text-left hover:border-foreground/40">
                <span className="h-10 w-10 shrink-0 rounded-lg bg-accent/15 grid place-items-center"><w.icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{t(`dash.w.${w.id}`)}</span>
                  <span className="block text-xs text-muted-foreground">{t(`dash.d.${w.id}`)}</span>
                  <span className="mt-1.5 flex gap-1">{w.sizes.map((s) => <span key={s} className="rounded border px-1.5 text-[10px]">{t(`dash.size.${s}`)}</span>)}</span>
                </span>
                <Plus className="h-4 w-4 mt-1 text-muted-foreground" />
              </button>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      <BookingSheet open={!!booking} onOpenChange={(o) => !o && setBooking(null)} appointmentId={booking?.id ?? null}
        onSaved={() => qc.invalidateQueries({ queryKey: ["dashboard"] })} />
    </div>
  );
}
