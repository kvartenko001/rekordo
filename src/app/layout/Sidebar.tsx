import { Settings, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { menuFor, SETTINGS_SCREEN } from "@/app/navigation";
import { getActiveNiche } from "@/niches";
import { useMembership } from "@/shared/api/organization";
import { StaffNoticesBell } from "@/core/notices/StaffNoticesBell";

interface SidebarProps {
  onClose?: () => void;
}

const niche = getActiveNiche();

export function Sidebar({ onClose }: SidebarProps) {
  const location = useLocation();
  const { t } = useTranslation();
  const { data: me } = useMembership();
  const navigation = menuFor(niche, me?.role);

  return (
    <div className="flex h-full w-64 lg:w-64 flex-col bg-sidebar border-r border-sidebar-border">
      <div className="flex items-center justify-between h-16 px-4 border-b border-sidebar-border">
        <h1 className="text-xl font-bold text-sidebar-foreground">
          <span className="text-accent">Rekordo</span> {niche.productSuffix}
        </h1>
        {onClose ? (
          <Button variant="ghost" size="icon" onClick={onClose} className="lg:hidden">
            <X className="h-5 w-5" />
          </Button>
        ) : <StaffNoticesBell />}
      </div>

      <ScrollArea className="flex-1">
        <nav className="space-y-1 px-3 py-4">
          {navigation.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={onClose}
                className={cn(
                  "group flex items-center px-3 py-2.5 text-sm font-medium rounded-md transition-colors",
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )}
              >
                <item.icon
                  className={cn(
                    "mr-3 h-5 w-5 flex-shrink-0 transition-colors",
                    isActive ? "text-accent-foreground" : "text-sidebar-foreground group-hover:text-sidebar-accent-foreground",
                  )}
                />
                {t(item.labelKey)}
              </Link>
            );
          })}
        </nav>
      </ScrollArea>

      <div className="p-4 border-t border-sidebar-border">
        <Link
          to={SETTINGS_SCREEN.path}
          onClick={onClose}
          className="group flex items-center px-3 py-2.5 text-sm font-medium rounded-md text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
        >
          <Settings className="mr-3 h-5 w-5 flex-shrink-0" />
          {t(SETTINGS_SCREEN.labelKey)}
        </Link>
      </div>
    </div>
  );
}
