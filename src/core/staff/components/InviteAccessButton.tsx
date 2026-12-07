import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Copy, KeyRound } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { getCurrentOrgId } from "@/shared/api/org";
import { useMembership, isManager } from "@/shared/api/organization";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { useToast } from "@/shared/hooks/use-toast";

/**
 * Owner/manager gives an employee their own Rekordo login: creates an invite linked to the
 * staff card and shows a link to send via WhatsApp/Telegram. The employee signs up with that
 * e-mail, and the account is attached to this studio and this staff card.
 */
export function InviteAccessButton({ staffId, defaultEmail }: { staffId: number; defaultEmail?: string | null }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { data: me } = useMembership();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [role, setRole] = useState<"staff" | "manager">("staff");
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isManager(me?.role)) return null;

  const create = async () => {
    setBusy(true);
    const orgId = await getCurrentOrgId();
    const { data, error } = await supabase
      .from("organization_invites" as never)
      .insert({ org_id: orgId, email: email.trim().toLowerCase(), role, staff_id: staffId } as never)
      .select("token")
      .single();
    setBusy(false);
    if (error) {
      toast({ title: t("common.error"), description: error.message, variant: "destructive" });
      return;
    }
    const token = (data as unknown as { token: string }).token;
    setLink(`${window.location.origin}${import.meta.env.BASE_URL}invite?t=${token}`);
  };

  return (
    <>
      <Button variant="outline" size="sm" className="gap-2" onClick={() => setOpen(true)}>
        <KeyRound className="h-4 w-4" />
        {t("invite.button")}
      </Button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setLink(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("invite.title")}</DialogTitle>
            <DialogDescription>{t("invite.description")}</DialogDescription>
          </DialogHeader>
          {!link ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="invite-email">Email</Label>
                <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
              </div>
              <div className="space-y-1">
                <Label>{t("invite.role")}</Label>
                <Select value={role} onValueChange={(v) => setRole(v as "staff" | "manager")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="staff">{t("role.staff")}</SelectItem>
                    <SelectItem value="manager">{t("role.manager")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button className="w-full" disabled={busy || !/^\S+@\S+\.\S+$/.test(email)} onClick={create}>
                {t("invite.create")}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{t("invite.send")}</p>
              <div className="flex gap-2">
                <Input readOnly value={link} onFocus={(e) => e.target.select()} />
                <Button
                  size="icon"
                  variant="outline"
                  aria-label={t("common.copy")}
                  onClick={() => navigator.clipboard.writeText(link).then(() => toast({ title: t("common.copied") }))}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t("invite.validity")}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
