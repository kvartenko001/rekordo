import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/shared/api/supabase/client";
import { getCurrentOrgId } from "@/shared/api/org";
import { setMoneyCurrency } from "@/shared/lib/money";

export type OrgRole = "owner" | "manager" | "staff";

export interface Membership {
  orgId: string;
  role: OrgRole;
  staffId: number | null;
  org: {
    id: string;
    name: string;
    niche: string;
    currency: string;
    locale: string;
    timezone: string;
    subscription_status: string;
    trial_ends_at: string;
  };
}

/**
 * The signed-in user's organization, role and linked staff card.
 * Drives the menu (owner/manager/staff) and the money format.
 */
export function useMembership() {
  return useQuery({
    queryKey: ["membership"],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Membership> => {
      const orgId = await getCurrentOrgId();
      const { data: userData } = await supabase.auth.getUser();
      const [{ data: member, error: e1 }, { data: org, error: e2 }] = await Promise.all([
        supabase
          .from("organization_members" as never)
          .select("role, staff_id")
          .eq("org_id", orgId)
          .eq("user_id", userData.user!.id)
          .single(),
        supabase
          .from("organizations" as never)
          .select("id, name, niche, currency, locale, timezone, subscription_status, trial_ends_at")
          .eq("id", orgId)
          .single(),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      const m = member as unknown as { role: OrgRole; staff_id: number | null };
      const o = org as unknown as Membership["org"];
      setMoneyCurrency(o.currency);
      return { orgId, role: m.role, staffId: m.staff_id, org: o };
    },
  });
}

export const isManager = (role?: OrgRole) => role === "owner" || role === "manager";
