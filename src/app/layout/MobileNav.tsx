import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LayoutGrid, Settings } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { menuFor, SETTINGS_SCREEN } from "@/app/navigation";
import { getActiveNiche } from "@/niches";
import { useMembership } from "@/shared/api/organization";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/ui/sheet";

/** Phone tab bar: four main screens and "More", which opens every other section as tiles. */
export function MobileNav() {
  const location = useLocation();
  const { t } = useTranslation();
  const { data: me } = useMembership();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [location.pathname]);

  const screens = menuFor(getActiveNiche(), me?.role);
  const tabPaths = me?.role === "staff"
    ? ["/my-shift", "/calendar", "/clients", "/vehicles"]
    : ["/dashboard", "/calendar", "/clients", "/chats"];
  const tabs = tabPaths.map((p) => screens.find((s) => s.path === p)).filter(Boolean) as typeof screens;
  const rest = screens.filter((s) => !tabs.includes(s));
  const isOn = (path: string) => location.pathname === path || location.pathname.startsWith(`${path}/`);
  const moreOn = !tabs.some((s) => isOn(s.path));

  return (
    <>
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="flex h-[58px] items-stretch px-1">
          {tabs.map((s) => {
            const on = isOn(s.path);
            return (
              <Link key={s.path} to={s.path}
                className={cn("flex min-w-0 flex-1 flex-col items-center justify-center gap-1 transition-colors", on ? "text-accent" : "text-muted-foreground active:text-foreground")}>
                <s.icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.4 : 1.9} />
                <span className="max-w-full truncate px-0.5 text-[10.5px] font-medium">{t(s.path === "/dashboard" ? "nav.home" : s.labelKey)}</span>
              </Link>
            );
          })}
          <button type="button" onClick={() => setMore(true)}
            className={cn("flex min-w-0 flex-1 flex-col items-center justify-center gap-1 transition-colors", moreOn ? "text-accent" : "text-muted-foreground active:text-foreground")}>
            <LayoutGrid className="h-[22px] w-[22px]" strokeWidth={moreOn ? 2.4 : 1.9} />
            <span className="text-[10.5px] font-medium">{t("nav.more")}</span>
          </button>
        </div>
      </nav>

      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto rounded-t-[22px] border-x-0 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 lg:hidden">
          <SheetHeader className="mb-4 text-left">
            <SheetTitle>{me?.org.name?.split(" · ")[0] ?? t("nav.more")}</SheetTitle>
            <SheetDescription className="sr-only">{t("nav.more")}</SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-4 gap-2">
            {[...rest, { ...SETTINGS_SCREEN, icon: Settings }].map((s) => {
              const on = isOn(s.path);
              return (
                <Link key={s.path} to={s.path}
                  className={cn("flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-center transition-colors active:bg-muted", on && "bg-accent/10")}>
                  <span className={cn("grid h-11 w-11 place-items-center rounded-[14px] border", on ? "border-accent bg-accent text-accent-foreground" : "bg-card")}>
                    <s.icon className="h-5 w-5" />
                  </span>
                  <span className="line-clamp-2 text-[11px] font-medium leading-tight">{t(s.labelKey)}</span>
                </Link>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
