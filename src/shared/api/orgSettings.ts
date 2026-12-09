import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/shared/api/supabase/client";
import { getCurrentOrgId } from "@/shared/api/org";

/**
 * Studio-wide settings kept in organizations.settings (jsonb).
 * Each settings screen owns one top-level key ("business", "billing", "integrations", "payouts"…).
 * Only the owner can write (RLS on organizations); everyone in the studio can read.
 */
export type OrgSettings = Record<string, unknown>;

export interface OrgRow {
  id: string;
  name: string;
  plan: string;
  subscription_status: string;
  trial_ends_at: string;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  settings: OrgSettings;
}

export function useOrg() {
  return useQuery({
    queryKey: ["org-row"],
    queryFn: async (): Promise<OrgRow> => {
      const orgId = await getCurrentOrgId();
      const { data, error } = await supabase
        .from("organizations" as never)
        .select("id, name, plan, subscription_status, trial_ends_at, current_period_end, stripe_customer_id, settings")
        .eq("id", orgId)
        .single();
      if (error) throw error;
      const row = data as unknown as OrgRow;
      return { ...row, settings: (row.settings ?? {}) as OrgSettings };
    },
  });
}

/** Read one section of the studio settings, typed by the caller. */
export function useOrgSection<T extends object>(key: string, fallback: T): { data: T; loading: boolean } {
  const org = useOrg();
  const raw = org.data?.settings?.[key];
  return { data: { ...fallback, ...((raw && typeof raw === "object" ? raw : {}) as Partial<T>) }, loading: org.isLoading };
}

/**
 * Save one section (merged over what is there) and, optionally, top-level columns such as the name.
 * Re-reads the row first so two screens never overwrite each other's keys.
 */
export function useSaveOrgSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ key, value, columns }: { key?: string; value?: object; columns?: Record<string, unknown> }) => {
      const orgId = await getCurrentOrgId();
      const { data, error } = await supabase.from("organizations" as never).select("settings").eq("id", orgId).single();
      if (error) throw error;
      const current = ((data as unknown as { settings: OrgSettings | null }).settings ?? {}) as OrgSettings;
      const patch: Record<string, unknown> = { ...(columns ?? {}) };
      if (key) {
        const prev = (current[key] && typeof current[key] === "object" ? current[key] : {}) as object;
        patch.settings = { ...current, [key]: { ...prev, ...(value ?? {}) } };
      }
      const { error: e2 } = await supabase.from("organizations" as never).update(patch as never).eq("id", orgId);
      if (e2) throw e2;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org-row"] });
      qc.invalidateQueries({ queryKey: ["membership"] });
    },
  });
}

/** Per-device preferences (things that only make sense on this phone or laptop). */
export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}
