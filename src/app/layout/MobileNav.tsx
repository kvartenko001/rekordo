import { Settings } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/utils";
import { menuFor, SETTINGS_SCREEN } from "@/app/navigation";
import { getActiveNiche } from "@/niches";
import { useMembership } from "@/shared/api/organization";

export function MobileNav() {
  const location = useLocation();
  const { t } = useTranslation();
  const { data: me } = useMembership();
  // staff: their shift first; managers: the usual four
  const screens = menuFor(getActiveNiche(), me?.role);
  const picked = me?.role === "staff"
    ? screens.filter((s) => ["/my-shift", "/calendar", "/clients", "/vehicles"].includes(s.path))
    : screens.filter((s) => s.mobile).slice(0, 4);
  const items = [
    ...picked.map((s) => ({ path: s.path, labelKey: s.path === "/dashboard" ? "nav.home" : s.labelKey, icon: s.icon })),
    { path: SETTINGS_SCREEN.path, labelKey: SETTINGS_SCREEN.labelKey, icon: Settings },
  ];

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-background/95 backdrop-blur-sm border-t border-border safe-area-bottom">
      <div className="flex items-center justify-around h-14 px-1">
        {items.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-lg transition-colors min-w-0",
                isActive ? "text-accent" : "text-muted-foreground active:text-foreground",
              )}
            >
              <item.icon className={cn("h-5 w-5", isActive && "text-accent")} />
              <span className="text-[10px] font-medium truncate">{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
