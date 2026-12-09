import { currentLocaleTag } from "@/shared/lib/money";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Users, UserPlus, Trash2, Copy, Link2, MessageCircle, Send } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { getCurrentOrgId } from "@/shared/api/org";
import { useMembership, type OrgRole } from "@/shared/api/organization";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { useToast } from "@/shared/hooks/use-toast";

interface Member { user_id: string; role: OrgRole; staff_id: number | null; created_at: string; staff?: { name: string; email: string | null } | null }
interface Invite { id: string; email: string; role: OrgRole; staff_id: number | null; token: string; expires_at: string }
interface StaffLite { id: number; name: string; email: string | null }

const ROLE_TONE: Record<OrgRole, string> = {
  owner: "bg-primary/15 text-primary",
  manager: "bg-amber-500/15 text-amber-600",
  staff: "bg-muted text-muted-foreground",
};
const inviteUrl = (token: string) => `${window.location.origin}${import.meta.env.BASE_URL}invite?t=${token}`;
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "short", year: "numeric" });

/** Who can sign in to this studio: real members and open invites. Owner manages, others see the list. */
export default function AuthorizedUsersSettings() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: me } = useMembership();
  const isOwner = me?.role === "owner";
  const canInvite = me?.role === "owner" || me?.role === "manager";
  const [myId, setMyId] = useState<string | null>(null);

  const data = useQuery({
    queryKey: ["team-access"],
    queryFn: async () => {
      const orgId = await getCurrentOrgId();
      const { data: u } = await supabase.auth.getUser();
      setMyId(u.user?.id ?? null);
      const [m, s, i] = await Promise.all([
        supabase.from("organization_members" as never).select("user_id, role, staff_id, created_at").eq("org_id", orgId).order("created_at"),
        supabase.from("staff" as never).select("id, name, email").order("name"),
        canInvite
          ? supabase.from("organization_invites" as never).select("id, email, role, staff_id, token, expires_at")
              .eq("org_id", orgId).is("accepted_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (m.error) throw m.error;
      const staff = (s.data ?? []) as unknown as StaffLite[];
      const byId = new Map(staff.map((x) => [x.id, x]));
      const members = ((m.data ?? []) as unknown as Member[]).map((x) => ({ ...x, staff: x.staff_id ? byId.get(x.staff_id) ?? null : null }));
      return { members, invites: (i.data ?? []) as unknown as Invite[], staff };
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["team-access"] });
  const fail = (e: { message: string }) => toast({ title: t("common.error"), description: e.message, variant: "destructive" });

  const setRole = async (m: Member, role: OrgRole) => {
    const orgId = await getCurrentOrgId();
    const { error } = await supabase.from("organization_members" as never).update({ role } as never).eq("org_id", orgId).eq("user_id", m.user_id);
    if (error) return fail(error);
    toast({ title: t("ta.roleUpdated") });
    refresh();
  };

  const [removing, setRemoving] = useState<Member | null>(null);
  const remove = async () => {
    if (!removing) return;
    const orgId = await getCurrentOrgId();
    const { error } = await supabase.from("organization_members" as never).delete().eq("org_id", orgId).eq("user_id", removing.user_id);
    setRemoving(null);
    if (error) return fail(error);
    toast({ title: t("ta.removed"), description: t("ta.removedHint") });
    refresh();
  };

  const revoke = async (inv: Invite) => {
    const { error } = await supabase.from("organization_invites" as never).delete().eq("id", inv.id);
    if (error) return fail(error);
    toast({ title: t("ta.inviteCancelled") });
    refresh();
  };

  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(() => toast({ title: t("common.copied") }), () => toast({ title: text }));

  // invite dialog
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRoleNew] = useState<"staff" | "manager">("staff");
  const [staffId, setStaffId] = useState<string>("none");
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const createInvite = async () => {
    setBusy(true);
    const orgId = await getCurrentOrgId();
    const { data: row, error } = await supabase.from("organization_invites" as never)
      .insert({ org_id: orgId, email: email.trim().toLowerCase(), role, staff_id: staffId === "none" ? null : Number(staffId) } as never)
      .select("token").single();
    setBusy(false);
    if (error) return fail(error);
    setLink(inviteUrl((row as unknown as { token: string }).token));
    refresh();
  };
  const closeInvite = (o: boolean) => {
    setOpen(o);
    if (!o) { setLink(null); setEmail(""); setStaffId("none"); setRoleNew("staff"); }
  };
  const shareText = (l: string) => encodeURIComponent(`${t("ta.share", { studio: me?.org.name ?? "" })}: ${l}`);

  const members = data.data?.members ?? [];
  const invites = data.data?.invites ?? [];
  const linkedStaff = new Set(members.map((m) => m.staff_id).filter(Boolean));
  const freeStaff = (data.data?.staff ?? []).filter((s) => !linkedStaff.has(s.id));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" />{t("ta.title")}</CardTitle>
              <CardDescription>{t("ta.sub", { studio: me?.org.name ?? "" })}</CardDescription>
            </div>
            {canInvite && (
              <Button className="gap-2" onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" />{t("ta.invite")}</Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.isLoading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
          {members.map((m) => {
            const self = m.user_id === myId;
            const name = m.staff?.name ?? (self ? t("ta.you") : m.role === "owner" ? t("ta.owner") : t("ta.member"));
            return (
              <div key={m.user_id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                <div className="flex-1 min-w-[160px]">
                  <p className="font-medium">{name}{self && m.staff ? ` (${t("ta.youShort")})` : ""}</p>
                  <p className="text-xs text-muted-foreground">
                    {m.staff?.email ? `${m.staff.email} · ` : ""}{t("ta.since", { date: fmtDate(m.created_at) })}
                  </p>
                </div>
                {isOwner && !self ? (
                  <Select value={m.role} onValueChange={(v) => setRole(m, v as OrgRole)}>
                    <SelectTrigger className="w-[130px] h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="owner">{t("role.owner")}</SelectItem>
                      <SelectItem value="manager">{t("role.manager")}</SelectItem>
                      <SelectItem value="staff">{t("role.staff")}</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Badge variant="outline" className={ROLE_TONE[m.role]}>{t(`role.${m.role}`)}</Badge>
                )}
                {isOwner && !self && (
                  <Button variant="ghost" size="icon" aria-label={t("ta.removeAccess")} onClick={() => setRemoving(m)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
            );
          })}
          {!isOwner && <p className="text-xs text-muted-foreground pt-2">{t("ta.ownerOnly")}</p>}
        </CardContent>
      </Card>

      {canInvite && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Link2 className="h-5 w-5" />{t("ta.open")}</CardTitle>
            <CardDescription>{t("ta.openHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {invites.length === 0 && <p className="text-sm text-muted-foreground">{t("ta.noOpen")}</p>}
            {invites.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                <div className="flex-1 min-w-[160px]">
                  <p className="font-medium">{inv.email}</p>
                  <p className="text-xs text-muted-foreground">{t(`role.${inv.role}`)} · {t("ta.until", { date: fmtDate(inv.expires_at) })}</p>
                </div>
                <Button variant="outline" size="sm" className="gap-2" onClick={() => copy(inviteUrl(inv.token))}><Copy className="h-4 w-4" />{t("ta.copy")}</Button>
                <Button variant="ghost" size="sm" onClick={() => revoke(inv)}>{t("common.cancel")}</Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={closeInvite}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("ta.invite")}</DialogTitle>
            <DialogDescription>They sign up with this email and join {me?.org.name ?? "the studio"} straight away.</DialogDescription>
          </DialogHeader>
          {!link ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="inv-email">{t("biz.email", { defaultValue: "Email" })}</Label>
                <Input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
              </div>
              <div className="space-y-1">
                <Label>{t("invite.role")}</Label>
                <Select value={role} onValueChange={(v) => setRoleNew(v as "staff" | "manager")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="staff">{t("role.staff")}</SelectItem>
                    <SelectItem value="manager">{t("role.manager")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>{t("ta.card")}</Label>
                <Select value={staffId} onValueChange={setStaffId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("ta.noCard")}</SelectItem>
                    {freeStaff.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">{t("ta.cardHint")}</p>
              </div>
              <Button className="w-full" disabled={busy || !/^\S+@\S+\.\S+$/.test(email)} onClick={createInvite}>
                {t("invite.create")}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{t("invite.send")}</p>
              <div className="flex gap-2">
                <Input readOnly value={link} onFocus={(e) => e.target.select()} />
                <Button size="icon" variant="outline" aria-label={t("common.copy")} onClick={() => copy(link)}><Copy className="h-4 w-4" /></Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="gap-2" asChild>
                  <a href={`https://wa.me/?text=${shareText(link)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" />WhatsApp</a>
                </Button>
                <Button variant="outline" className="gap-2" asChild>
                  <a href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${shareText("")}`} target="_blank" rel="noopener noreferrer"><Send className="h-4 w-4" />Telegram</a>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t("invite.validity")}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ta.removeQ")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("ta.removeText", { name: removing?.staff?.name ?? t("ta.thisPerson") })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{t("ta.remove")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
