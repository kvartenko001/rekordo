import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import {
  BarChart3, Bot, Calculator, Calendar, Car, Clock, CreditCard, Crown,
  DollarSign, Gift, Home, MessageSquare, Globe, Package, Users, UserCog, Wrench, QrCode, UserX, type LucideIcon,
} from "lucide-react";
import type { ModuleId, NicheConfig } from "@/niches";
import type { OrgRole } from "@/shared/api/organization";

/**
 * Single source of truth for screens: route + menu entry + which module owns it.
 * `module: "core"` screens are always on; others appear only if the active niche enables the module.
 */
export interface ScreenDef {
  path: string;
  labelKey: string;
  icon: LucideIcon;
  module: ModuleId | "core";
  page: LazyExoticComponent<ComponentType>;
  /** show in the bottom bar on phones */
  mobile?: boolean;
  /** who sees it in the menu; default: everyone (data access is enforced by the database anyway) */
  roles?: OrgRole[];
}

const MANAGERS: OrgRole[] = ["owner", "manager"];

const FinancePlaceholder = lazy(() => import("@/core/finance/pages/FinancePage"));

export const SCREENS: ScreenDef[] = [
  { path: "/dashboard", labelKey: "nav.dashboard", icon: Home, module: "core", mobile: true,
    page: lazy(() => import("@/core/dashboard/pages/Dashboard")) },
  { path: "/my-shift", labelKey: "nav.myShift", icon: QrCode, module: "payroll",
    page: lazy(() => import("@/modules/payroll/pages/MyShiftPage")) },
  { path: "/calendar", labelKey: "nav.calendar", icon: Calendar, module: "appointments", mobile: true,
    page: lazy(() => import("@/modules/appointments/pages/CalendarPage")) },
  { path: "/requests", labelKey: "nav.requests", icon: Globe, module: "appointments",
    page: lazy(() => import("@/modules/appointments/pages/RequestsPage")) },
  { path: "/chats", labelKey: "nav.chats", icon: MessageSquare, module: "chats",
    page: lazy(() => import("@/modules/chats/pages/ChatsPage")) },
  { path: "/clients", labelKey: "nav.clients", icon: Users, module: "core", mobile: true,
    page: lazy(() => import("@/core/clients/pages/ClientsPage")) },
  { path: "/vehicles", labelKey: "nav.vehicles", icon: Car, module: "vehicles", mobile: true,
    page: lazy(() => import("@/modules/vehicles/pages/VehiclesPage")) },
  { path: "/membership-cards", labelKey: "nav.loyalty", icon: Crown, module: "loyalty",
    roles: MANAGERS,
    page: lazy(() => import("@/modules/loyalty/pages/MembershipCardsPage")) },
  { path: "/certificates", labelKey: "nav.certificates", icon: Gift, module: "loyalty",
    roles: MANAGERS,
    page: lazy(() => import("@/modules/loyalty/pages/CertificatesPage")) },
  { path: "/staff", labelKey: "nav.staff", icon: UserCog, module: "core",
    roles: MANAGERS,
    page: lazy(() => import("@/core/staff/pages/StaffPage")) },
  { path: "/work-shifts", labelKey: "nav.shifts", icon: Clock, module: "payroll",
    roles: MANAGERS,
    page: lazy(() => import("@/modules/payroll/pages/WorkShiftsPage")) },
  { path: "/absences", labelKey: "nav.absences", icon: UserX, module: "payroll",
    roles: MANAGERS,
    page: lazy(() => import("@/modules/payroll/pages/AbsencesPage")) },
  { path: "/salary-calculation", labelKey: "nav.salary", icon: Calculator, module: "payroll",
    roles: MANAGERS,
    page: lazy(() => import("@/modules/payroll/pages/SalaryCalculationPage")) },
  { path: "/services", labelKey: "nav.services", icon: Wrench, module: "core",
    page: lazy(() => import("@/core/catalog/pages/ServicesPage")) },
  { path: "/payments", labelKey: "nav.payments", icon: CreditCard, module: "core",
    roles: MANAGERS,
    page: lazy(() => import("@/core/payments/pages/PaymentsPage")) },
  { path: "/finance", labelKey: "nav.finance", icon: DollarSign, module: "finance",
    roles: MANAGERS,
    page: FinancePlaceholder },
  { path: "/warehouse", labelKey: "nav.inventory", icon: Package, module: "inventory",
    page: lazy(() => import("@/modules/inventory/pages/WarehousePage")) },
  { path: "/reports", labelKey: "nav.reports", icon: BarChart3, module: "core",
    roles: MANAGERS,
    page: lazy(() => import("@/core/reports/pages/ReportsPage")) },
  { path: "/ai-agent", labelKey: "nav.ai", icon: Bot, module: "core",
    roles: MANAGERS,
    page: lazy(() => import("@/core/ai/pages/AIAgentPage")) },
];

export const SETTINGS_SCREEN = {
  path: "/settings",
  labelKey: "nav.settings",
  page: lazy(() => import("@/core/settings/pages/SettingsPage")),
};

/** Pages that open outside the app layout. */
export const KioskPage = lazy(() => import("@/modules/payroll/pages/KioskPage"));
export const CheckinPage = lazy(() => import("@/modules/payroll/pages/CheckinPage"));

/** Screens of the active niche (for routes). */
export function screensFor(niche: NicheConfig): ScreenDef[] {
  return SCREENS.filter((s) => s.module === "core" || niche.modules.includes(s.module));
}

/** Screens shown in the menu for a role. While the role is loading, show only the shared ones. */
export function menuFor(niche: NicheConfig, role?: OrgRole): ScreenDef[] {
  return screensFor(niche).filter((s) => !s.roles || (role && s.roles.includes(role)));
}
