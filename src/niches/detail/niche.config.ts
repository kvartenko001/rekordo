import type { NicheConfig } from "../types";

/**
 * Rekordo Detail — premium detailing studios.
 * Three pillars: calendar of bookings, client cards with a hospitality profile, client vehicles.
 * Every booking links client + vehicle, and both cards show history, total spent, card and certificates.
 */
export const detailNiche: NicheConfig = {
  id: "detail",
  productSuffix: "Detail",
  modules: ["appointments", "vehicles", "loyalty", "payroll", "inventory", "finance", "chats"],
  readinessStatuses: [
    { value: "not_started", labelKey: "status.readiness.not_started", tone: "bg-muted text-muted-foreground" },
    { value: "in_progress", labelKey: "status.readiness.in_progress", tone: "bg-amber-500/15 text-amber-600" },
    { value: "ready_for_pickup", labelKey: "status.readiness.ready_for_pickup", tone: "bg-emerald-500/15 text-emerald-600" },
    { value: "completed", labelKey: "status.readiness.completed", tone: "bg-primary/15 text-primary" },
  ],
  seedServiceCategories: [
    "Wash",
    "Interior",
    "Polishing",
    "Ceramic coating",
    "PPF",
    "Tinting",
    "Wheels & tyres",
  ],
  aiContext:
    "The business is a premium car detailing studio. Clients bring vehicles (often luxury and supercars). " +
    "Appointments link a client and a vehicle; vehicles can have PPF and/or ceramic protection.",
};
