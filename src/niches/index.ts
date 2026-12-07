import type { NicheConfig, NicheId } from "./types";
import { detailNiche } from "./detail/niche.config";

/**
 * Niche registry. Detail is live; the others are drafts so the core can be designed with them in mind.
 * Modules marked "planned" in ../types are not implemented yet and are skipped in navigation.
 */
const beautyNiche: NicheConfig = {
  id: "beauty",
  productSuffix: "Beauty",
  modules: ["appointments", "loyalty", "payroll", "inventory", "finance", "chats"],
  terms: { staffMember: "terms.master" },
  seedServiceCategories: ["Hair", "Nails", "Brows & lashes", "Cosmetology", "Massage"],
  aiContext: "The business is a beauty salon. Appointments are booked with a specific master.",
};

const fitnessNiche: NicheConfig = {
  id: "fitness",
  productSuffix: "Fitness",
  modules: ["appointments", "classes", "memberships", "loyalty", "payroll", "finance", "chats"],
  terms: { client: "terms.member", clients: "terms.members", staffMember: "terms.trainer" },
  seedServiceCategories: ["Personal training", "Group class", "Pilates reformer", "Pilates mat", "Yoga"],
  aiContext: "The business is a gym / fitness or pilates studio with memberships and group classes.",
};

const autoServiceNiche: NicheConfig = {
  id: "auto-service",
  productSuffix: "Auto Service",
  modules: ["appointments", "vehicles", "work_orders", "inventory", "payroll", "finance", "chats"],
  seedServiceCategories: ["Diagnostics", "Maintenance", "Engine", "Suspension", "Brakes", "Tyres", "Electrics"],
  aiContext: "The business is a car repair shop. Work orders combine labour and parts for a client vehicle.",
};

const autoDealerNiche: NicheConfig = {
  id: "auto-dealer",
  productSuffix: "Auto Dealer",
  modules: ["deals", "vehicles", "appointments", "payroll", "finance", "chats"],
  terms: { appointment: "terms.testDrive" },
  seedServiceCategories: ["Test drive", "Trade-in valuation", "Delivery", "Financing"],
  aiContext: "The business is a car dealership. Leads move through test drives to deals and vehicle delivery.",
};

export const NICHES: Record<NicheId, NicheConfig> = {
  detail: detailNiche,
  beauty: beautyNiche,
  fitness: fitnessNiche,
  "auto-service": autoServiceNiche,
  "auto-dealer": autoDealerNiche,
};

/**
 * Active niche. Until organizations are wired into the UI this comes from VITE_DEFAULT_NICHE;
 * later it will come from organizations.niche of the current organization.
 */
export function getActiveNiche(): NicheConfig {
  const id = (import.meta.env.VITE_DEFAULT_NICHE as NicheId | undefined) ?? "detail";
  return NICHES[id] ?? detailNiche;
}

export type { NicheConfig, NicheId, ModuleId } from "./types";
