import { useEffect, useRef } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { supabase } from "@/shared/api/supabase/client";
import { resetCurrentOrg } from "@/shared/api/org";
import { useToast } from "@/shared/hooks/use-toast";

const KEY = "rekordo.inviteToken";

export const pendingInvite = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (t: string) => { try { localStorage.setItem(KEY, t); } catch { /* ignore */ } },
  clear: () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } },
};

/** /invite?t=… before sign-in: remember the token and go to sign-up. */
export function InviteLanding() {
  const [params] = useSearchParams();
  const token = params.get("t");
  if (token) pendingInvite.set(token);
  return <Navigate to="/auth?invite=1" replace />;
}

/** After sign-in: if an invite is pending, join that studio and open "My shift". */
export function InviteAcceptor() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { t } = useTranslation();
  const done = useRef(false);

  useEffect(() => {
    const fromUrl = params.get("t");
    if (fromUrl) pendingInvite.set(fromUrl);
    const token = pendingInvite.get();
    if (!token || done.current) return;
    done.current = true;
    supabase.rpc("accept_invite" as never, { _token: token } as never).then(({ error }) => {
      pendingInvite.clear();
      if (error) {
        toast({ title: t("invite.failed"), description: error.message, variant: "destructive" });
        return;
      }
      resetCurrentOrg();
      qc.invalidateQueries();
      toast({ title: t("invite.joined") });
      navigate("/my-shift", { replace: true });
    });
  }, [params, navigate, qc, toast, t]);

  return null;
}
