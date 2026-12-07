/**
 * A niche pack describes how Rekordo looks and behaves for one kind of business.
 * Core screens are always on; modules are switched on per niche (and later per organization).
 */

/** Feature modules that can be switched on per niche. */
export type ModuleId =
  // implemented
  | "appointments" // calendar & bookings
  | "chats"
  | "vehicles" // client vehicles (detailing, auto service, dealers)
  | "loyalty" // membership cards & gift certificates
  | "payroll" // shifts & salary
  | "inventory" // warehouse & stocktaking
  | "finance"
  // planned — declared so niche configs can already list them
  | "work_orders" // job cards with labour + parts (auto service)
  | "classes" // group sessions with capacity (fitness, pilates)
  | "memberships" // subscriptions: visits / period / freeze (fitness)
  | "deals"; // sales pipeline: lead → test drive → deal (auto dealer)

export type NicheId = "detail" | "beauty" | "fitness" | "auto-service" | "auto-dealer";

export interface StatusOption {
  value: string;
  /** i18n key */
  labelKey: string;
  /** tailwind classes for the badge */
  tone?: string;
}

export interface NicheConfig {
  id: NicheId;
  /** Shown after "Rekordo" in the logo, e.g. "Detail" */
  productSuffix: string;
  modules: ModuleId[];
  /** i18n overrides for this niche, e.g. what a "client asset" is called */
  terms?: Partial<Record<"client" | "clients" | "appointment" | "service" | "staffMember", string>>;
  /** Work progress statuses shown on an appointment (e.g. car readiness) */
  readinessStatuses?: StatusOption[];
  /** Default service categories offered when a new organization is created */
  seedServiceCategories: string[];
  /** Extra hint for the AI assistant system prompt */
  aiContext: string;
}
