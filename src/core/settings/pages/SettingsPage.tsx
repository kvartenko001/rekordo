import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CalendarCheck, MessageSquareText, Settings, Palette, CreditCard, TrendingUp, Users, Download, Lock, Bell, Globe, Building2, Plug, ChevronLeft, ChevronRight, ShieldCheck, UserCircle } from "lucide-react";
import { Card } from "@/shared/ui/card";
import { cn } from "@/shared/lib/utils";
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


/** Phone list of settings, grouped like an app's settings screen. */
const GROUPS = [
  { key: "settings.g.studio", ids: ["business", "booking", "reminders", "integrations"] },
  { key: "settings.g.team", ids: ["users", "staff-security"] },
  { key: "settings.g.plan", ids: ["subscription", "billing"] },
  { key: "settings.g.app", ids: ["account", "login", "notifications", "language", "design", "updates"] },
];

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

      {/* Phones: settings as an app — a list of sections, each opens on its own screen with a back arrow */}
      <div className="lg:hidden">
        {!params.get("section") ? (
          <div className="space-y-5">
            {GROUPS.map((g) => (
              <section key={g.key}>
                <h3 className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t(g.key)}</h3>
                <div className="divide-y overflow-hidden rounded-2xl border bg-card">
                  {g.ids.map((id) => {
                    const sec = settingsSections.find((x) => x.id === id)!;
                    const Icon = sec.icon;
                    return (
                      <button key={id} type="button" onClick={() => setParams({ section: id })}
                        className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-muted/60">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-accent/15 text-accent"><Icon className="h-[18px] w-[18px]" /></span>
                        <span className="flex-1 text-[15px] font-medium">{t(sec.labelKey)}</span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <button type="button" onClick={() => setParams({})} className="-ml-1 flex items-center gap-1 text-sm font-medium text-accent">
              <ChevronLeft className="h-5 w-5" />{t("nav.settings")}
            </button>
            <ActiveComponent />
          </div>
        )}
      </div>

      <div className="hidden gap-6 lg:flex">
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
