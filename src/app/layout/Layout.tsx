import { getActiveNiche } from "@/niches";
import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { SCREENS, SETTINGS_SCREEN } from "@/app/navigation";
import { Sidebar } from "@/app/layout/Sidebar";
import { MobileNav } from "@/app/layout/MobileNav";
import { cn } from "@/shared/lib/utils";
import { StaffNoticesBell } from "@/core/notices/StaffNoticesBell";

interface LayoutProps {
  children: React.ReactNode;
}

/** The name of the screen on show, for the phone's top bar. */
function useScreenTitle() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  if (pathname.startsWith("/dashboard") || pathname === "/") return null;
  const s = [...SCREENS, SETTINGS_SCREEN].find((x) => pathname === x.path || pathname.startsWith(`${x.path}/`));
  return s ? t(s.labelKey) : null;
}

export function Layout({ children }: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const title = useScreenTitle();

  return (
    <div className="flex h-[100dvh] bg-background overflow-hidden">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block flex-shrink-0">
        <Sidebar />
      </div>

      {/* Mobile Sidebar Overlay */}
      <div
        className={cn(
          "fixed inset-0 z-50 lg:hidden transition-opacity duration-300",
          sidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      >
        {/* Backdrop */}
        <div 
          className="absolute inset-0 bg-black/50"
          onClick={() => setSidebarOpen(false)}
        />
        
        {/* Sidebar */}
        <div
          className={cn(
            "absolute left-0 top-0 h-full w-[280px] transform transition-transform duration-300 ease-in-out",
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <Sidebar onClose={() => setSidebarOpen(false)} />
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Phone top bar: the screen's name, like an app */}
        <header className="lg:hidden flex-shrink-0 border-b border-border/70 bg-background/95 backdrop-blur-sm pt-[env(safe-area-inset-top)]">
          <div className="flex h-12 items-center gap-3 px-4">
            <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold">
              {title ?? <><span className="text-accent">Rekordo</span> {getActiveNiche().productSuffix}</>}
            </h1>
            <StaffNoticesBell />
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-auto overscroll-contain pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-0">
          <div className="rk-page p-4 md:p-6">
            {children}
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <MobileNav />
      </div>
    </div>
  );
}
