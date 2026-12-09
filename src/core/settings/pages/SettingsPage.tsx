import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CalendarCheck, MessageSquareText, Settings, Palette, CreditCard, TrendingUp, Users, Download, Lock, Bell, Globe, Building2, Plug, ChevronRight, ShieldCheck, UserCircle } from "lucide-react";
import { Card } from "@/shared/ui/card";
import { cn } from "@/shared/lib/utils";
import { Sheet, SheetContent, SheetTrigger } from "@/shared/ui/sheet";
import { Button } from "@/shared/ui/button";
import DesignStyleSettings from "@/core/settings/components/DesignStyleSettings";
import BillingPaymentSettings from "@/core/settings/components/BillingPaymentSettings";
import SubscriptionPlanSettings from "@/core/settings/components/SubscriptionPlanSettings";
import AuthorizedUsersSettings from "@/core/settings/components/AuthorizedUsersSettings";
import NewUpdatesSettings from "@/core/settings/components/NewUpdatesSettings";
import LoginAccessSettings from "@/core/settings/components/LoginAccessSettings";
import NotificationsSettings from "@/core/settings/components/NotificationsSettings";
import LanguageRegionSettings from "@/core/settings/components/LanguageRegionSettings";
import BusinessDetailsSettings from "@/core/settings/components/BusinessDetailsSettings";
import IntegrationsSettings from "@/core/settings/components/IntegrationsSettings";
import StaffSecuritySettings from "@/core/settings/components/StaffSecuritySettings";
import AccountDetailsSettings from "@/core/settings/components/AccountDetailsSettings";
import OnlineBookingSettings from "@/core/settings/components/OnlineBookingSettings";
import ClientRemindersSettings from "@/core/settings/components/ClientRemindersSettings";


const settingsSections = [
  {
    id: "account",
    labelKey: "settings.nav.account",
    icon: UserCircle,
    component: AccountDetailsSettings
  },
  {
    id: "booking",
    labelKey: "settings.nav.booking",
    icon: CalendarCheck,
    component: OnlineBookingSettings
  },
  {
    id: "reminders",
    labelKey: "settings.nav.reminders",
    icon: MessageSquareText,
    component: ClientRemindersSettings
  },
  {
    id: "design",
    labelKey: "settings.nav.design",
    icon: Palette,
    component: DesignStyleSettings
  },

  {
    id: "billing",
    labelKey: "settings.nav.billing",
    icon: CreditCard,
    component: BillingPaymentSettings
  },
  {
    id: "subscription",
    labelKey: "settings.nav.subscription",
    icon: TrendingUp,
    component: SubscriptionPlanSettings
  },
  {
    id: "users",
    labelKey: "settings.nav.users",
    icon: Users,
    component: AuthorizedUsersSettings
  },
  {
    id: "updates",
    labelKey: "settings.nav.updates",
    icon: Download,
    component: NewUpdatesSettings
  },
  {
    id: "login",
    labelKey: "settings.nav.login",
    icon: Lock,
    component: LoginAccessSettings
  },
  {
    id: "staff-security",
    labelKey: "settings.nav.staffSecurity",
    icon: ShieldCheck,
    component: StaffSecuritySettings
  },
  {
    id: "notifications",
    labelKey: "settings.nav.notifications",
    icon: Bell,
    component: NotificationsSettings
  },
  {
    id: "language",
    labelKey: "settings.nav.language",
    icon: Globe,
    component: LanguageRegionSettings
  },
  {
    id: "business",
    labelKey: "settings.nav.business",
    icon: Building2,
    component: BusinessDetailsSettings
  },
  {
    id: "integrations",
    labelKey: "settings.nav.integrations",
    icon: Plug,
    component: IntegrationsSettings
  }
];

export default function SettingsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const activeSection = params.get("section") || "account";
  const setActiveSection = (id: string) => setParams({ section: id }, { replace: true });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const ActiveComponent = settingsSections.find(
    section => section.id === activeSection
  )?.component || DesignStyleSettings;

  const activeLabel = settingsSections.find(
    section => section.id === activeSection
  )?.labelKey || "settings.nav.design";

  const NavigationContent = () => (
    <nav className="space-y-1">
      {settingsSections.map((section) => {
        const Icon = section.icon;
        const isActive = activeSection === section.id;
        
        return (
          <button
            key={section.id}
            onClick={() => {
              setActiveSection(section.id);
              setMobileMenuOpen(false);
            }}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors",
              isActive
                ? "bg-primary text-primary-foreground"
                : "hover:bg-accent hover:text-accent-foreground text-muted-foreground"
            )}
          >
            <Icon className="h-5 w-5 flex-shrink-0" />
            <span className="font-medium text-sm">{t(section.labelKey)}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="rk-title flex items-center gap-3">
        <Settings className="h-6 w-6 md:h-8 md:w-8 text-primary flex-shrink-0" />
        <div className="min-w-0">
          <h1 className="text-xl md:text-3xl font-bold text-foreground">{t("nav.settings")}</h1>
          <p className="text-sm md:text-base text-muted-foreground truncate">{t("pages.settings.subtitle")}</p>
        </div>
      </div>

      {/* Mobile Section Selector */}
      <div className="lg:hidden">
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetTrigger asChild>
            <Button 
              variant="outline" 
              className="w-full justify-between h-12"
            >
              <div className="flex items-center gap-2">
                {(() => {
                  const Icon = settingsSections.find(s => s.id === activeSection)?.icon || Settings;
                  return <Icon className="h-4 w-4" />;
                })()}
                <span>{t(activeLabel)}</span>
              </div>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[280px] p-4">
            <div className="mt-6">
              <h3 className="text-lg font-semibold mb-4 text-foreground">Settings Menu</h3>
              <NavigationContent />
            </div>
          </SheetContent>
        </Sheet>
      </div>

      <div className="flex gap-6">
        {/* Desktop Vertical Sidebar Navigation */}
        <Card className="hidden lg:block w-64 flex-shrink-0 p-2">
          <NavigationContent />
        </Card>

        {/* Content Area */}
        <div className="flex-1 min-w-0">
          <ActiveComponent />
        </div>
      </div>
    </div>
  );
}
