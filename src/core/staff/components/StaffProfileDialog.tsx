import { useState, useEffect, useMemo } from "react";
import { DeleteRecord } from "@/shared/components/DeleteRecord";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/shared/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent } from "@/shared/ui/card";
import { Clock, Car, Crown, Pencil, Timer, Wallet } from "lucide-react";
import { EditStaffDialog } from "@/core/staff/components/EditStaffDialog";
import { Button } from "@/shared/ui/button";
import { useTranslation } from "react-i18next";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { cn } from "@/shared/lib/utils";
import { formatMoney, currentLocaleTag } from "@/shared/lib/money";
import { supabase } from "@/shared/api/supabase/client";
import { InviteAccessButton } from "@/core/staff/components/InviteAccessButton";
import { StaffDocumentsSection } from "@/core/staff/components/StaffDocumentsSection";
import { BookingSheet } from "@/modules/appointments/components/BookingSheet";
import { StaffPayTab } from "@/core/staff/components/StaffPayTab";
import { payTermsLabel, usePayTerms, type PayStaff } from "@/modules/payroll/lib/pay";

interface StaffMember {
  id: number;
  staff_code?: string | null;
  payment_type?: string | null;
  hourly_rate?: number | null;
  daily_rate?: number | null;
  monthly_salary?: number | null;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  id_number: string | null;
  job_position: string | null;
  skills: string[] | null;
  date_of_employment: string | null;
  address: string | null;
  personality_traits_positive: string[] | null;
  personality_traits_negative: string[] | null;
  ambitions: string | null;
  admin_comments: string | null;
  profile_photo: string | null;
  created_at: string;
}

interface Appointment {
  id: number;
  start_time: string;
  end_time: string;
  status: string;
  estimated_cost: number | null;
  actual_cost: number | null;
  vehicle_id: number | null;
  client: {
    name: string;
  };
  vehicle: {
    brand: string;
    model: string;
    license_plate: string | null;
  } | null;
  service: {
    name: string;
  };
}

interface StaffProfileDialogProps {
  staff: StaffMember;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStaffUpdated: () => void;
}

export function StaffProfileDialog({ staff, open, onOpenChange, onStaffUpdated }: StaffProfileDialogProps) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loadingAppointments, setLoadingAppointments] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<any | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const uniqueCarCount = useMemo(() => {
    const ids = new Set<number>();
    appointments.forEach((a) => {
      if (a.vehicle_id != null) ids.add(a.vehicle_id);
    });
    return ids.size;
  }, [appointments]);

  const fetchAppointments = async () => {
    if (!staff.id) return;
    
    setLoadingAppointments(true);
    try {
      const { data, error } = await supabase
        .from('appointments')
        .select(`
          id,
          start_time,
          end_time,
          status,
          estimated_cost,
          actual_cost,
          price,
          vehicle_id,
          clients!inner(name),
          vehicles(brand, model, license_plate),
          services!inner(name),
          appointment_staff!inner(staff_id)
        `)
        .eq('appointment_staff.staff_id', staff.id)
        .order('start_time', { ascending: false });

      if (error) throw error;
      
      const formattedAppointments = data?.map(apt => ({
        id: apt.id,
        start_time: apt.start_time,
        end_time: apt.end_time,
        status: apt.status,
        estimated_cost: apt.estimated_cost,
        actual_cost: apt.actual_cost ?? (apt as { price?: number | null }).price ?? apt.estimated_cost,
        vehicle_id: apt.vehicle_id,
        client: {
          name: apt.clients.name
        },
        vehicle: apt.vehicles ? {
          brand: apt.vehicles.brand,
          model: apt.vehicles.model,
          license_plate: apt.vehicles.license_plate
        } : null,
        service: {
          name: apt.services.name
        }
      })) || [];

      setAppointments(formattedAppointments);
    } catch (error) {
      console.error('Error fetching appointments:', error);
    } finally {
      setLoadingAppointments(false);
    }
  };

  useEffect(() => {
    if (open && staff.id) {
      fetchAppointments();
    }
  }, [open, staff.id]);

  const openAppointment = async (appointmentId: number) => {
    try {
      const { data, error } = await supabase
        .from('appointments')
        .select(`
          *,
          clients!inner(name),
          vehicles(brand, model, license_plate),
          services!inner(name, price, duration_minutes),
          staff!appointments_staff_id_fkey(name, position)
        `)
        .eq('id', appointmentId)
        .maybeSingle();
      if (error) throw error;
      if (data) setEditingAppointment(data);
    } catch (e) {
      console.error('Failed to load appointment:', e);
    }
  };

  const { t } = useTranslation();
  const isOwner = (staff.role || "").toLowerCase() === "owner";
  const revenue = appointments.filter((a) => a.status === "completed").reduce((sum, a) => sum + Number(a.actual_cost || 0), 0);
  const [hoursMonth, setHoursMonth] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !staff.id) return;
    const from = new Date(); from.setDate(1);
    supabase
      .from("shifts")
      .select("start_time, end_time")
      .eq("staff_id", staff.id)
      .gte("shift_date", from.toISOString().slice(0, 10))
      .lte("shift_date", new Date().toISOString().slice(0, 10))
      .then(({ data }) => {
        const mins = (data ?? []).reduce((sum, r: { start_time: string; end_time: string }) => {
          const [sh, sm] = r.start_time.split(":").map(Number);
          const [eh, em] = r.end_time.split(":").map(Number);
          return sum + Math.max(0, eh * 60 + em - sh * 60 - sm);
        }, 0);
        setHoursMonth(Math.round(mins / 6) / 10);
      });
  }, [open, staff.id]);

  const terms = usePayTerms();

  const rows: [string, React.ReactNode][] = [
    [t("staffCard.number"), <span className="font-mono">{staff.staff_code || "—"}</span>],
    [t("staffCard.phone"), staff.phone || "—"],
    [t("staffCard.email"), staff.email || "—"],
    [t("staffCard.address"), staff.address || "—"],
    [t("staffCard.since"), staff.date_of_employment ? new Date(staff.date_of_employment).toLocaleDateString(currentLocaleTag()) : "—"],
    [t("staffCard.pay"), payTermsLabel(staff as PayStaff, terms, t)],
    [t("staffCard.idDocument"), staff.id_number || "—"],
  ];

  const stats = [
    { icon: Clock, label: t("staffCard.appointments"), value: appointments.length },
    { icon: Car, label: t("staffCard.cars"), value: uniqueCarCount },
    { icon: Wallet, label: t("staffCard.revenue"), value: formatMoney(revenue, undefined, 0) },
    { icon: Timer, label: t("staffCard.hoursMonth"), value: hoursMonth ?? "…" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle asChild>
            <div className="flex flex-col gap-3 pr-6 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
              <Avatar className={cn("h-14 w-14 shrink-0 sm:h-16 sm:w-16", isOwner && "ring-2 ring-accent ring-offset-2 ring-offset-background")}>
                <AvatarImage src={staff.profile_photo || undefined} className="object-cover" />
                <AvatarFallback>{staff.name.split(" ").map((n) => n[0]).join("")}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h2 className="max-w-full truncate text-xl font-bold sm:text-2xl">{staff.name}</h2>
                  {staff.staff_code && <Badge variant="outline" className="font-mono">№ {staff.staff_code}</Badge>}
                  {isOwner && <Badge className="gap-1 bg-accent text-accent-foreground"><Crown className="h-3 w-3" />{t("role.owner")}</Badge>}
                </div>
                <p className="text-muted-foreground">
                  {[staff.job_position, staff.role && !isOwner ? t(`role.${staff.role.toLowerCase()}`, { defaultValue: staff.role }) : null]
                    .filter((x, i, a) => x && a.findIndex((y) => (y ?? "").toLowerCase() === (x ?? "").toLowerCase()) === i).join(" · ")}
                </p>
              </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
              <InviteAccessButton staffId={staff.id} defaultEmail={staff.email} />
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditOpen(true)}><Pencil className="h-4 w-4" />{t("common.edit")}</Button>
              <DeleteRecord kind="staff" id={staff.id} name={staff.name} onDeleted={() => { onOpenChange(false); onStaffUpdated?.(); }} />
              </div>
            </div>
          </DialogTitle>
          <DialogDescription className="sr-only">{staff.name}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
          {stats.map(({ icon: Icon, label, value }) => (
            <div key={label} className="min-w-0 rounded-lg border border-border p-2 sm:p-3">
              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground sm:text-xs"><Icon className="hidden h-3.5 w-3.5 shrink-0 sm:block" /><span className="truncate">{label}</span></div>
              <div className="mt-1 truncate text-sm font-bold tabular-nums sm:text-xl">{value}</div>
            </div>
          ))}
        </div>

        <Tabs defaultValue="profile" className="mt-2">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="profile">{t("staffCard.tabProfile")}</TabsTrigger>
            <TabsTrigger value="pay">{t("nav.salary")}</TabsTrigger>
            <TabsTrigger value="history">{t("staffCard.tabHistory")} ({appointments.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="space-y-4">
            <div className="grid-cols-1 grid gap-4 md:grid-cols-2">
              <Card>
                <CardContent className="p-0">
                  <dl className="divide-y divide-border">
                    {rows.map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                        <dt className="text-muted-foreground">{k}</dt>
                        <dd className="text-right font-medium">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </CardContent>
              </Card>

              <div className="space-y-4">
                <Section title={t("staffCard.skills")}>
                  {staff.skills?.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {staff.skills.map((x) => <Badge key={x} variant="secondary">{x}</Badge>)}
                    </div>
                  ) : <Empty />}
                </Section>
                <div className="grid grid-cols-2 gap-4">
                  <Section title={t("staffCard.strengths")}>
                    {staff.personality_traits_positive?.length ? (
                      <ul className="list-disc space-y-1 pl-4 text-sm marker:text-muted-foreground">{staff.personality_traits_positive.map((x) => <li key={x}>{x}</li>)}</ul>
                    ) : <Empty />}
                  </Section>
                  <Section title={t("staffCard.toImprove")}>
                    {staff.personality_traits_negative?.length ? (
                      <ul className="list-disc space-y-1 pl-4 text-sm marker:text-muted-foreground">{staff.personality_traits_negative.map((x) => <li key={x}>{x}</li>)}</ul>
                    ) : <Empty />}
                  </Section>
                </div>
                {(staff.ambitions || staff.admin_comments) && (
                  <Section title={t("staffCard.goalsNotes")}>
                    {staff.ambitions && <p className="text-sm"><span className="text-muted-foreground">{t("staffCard.goal")}: </span>{staff.ambitions}</p>}
                    {staff.admin_comments && <p className="mt-1 text-sm"><span className="text-muted-foreground">{t("staffCard.note")}: </span>{staff.admin_comments}</p>}
                  </Section>
                )}
              </div>
            </div>
            <StaffDocumentsSection staffId={staff.id} />
          </TabsContent>

          <TabsContent value="history">
            {loadingAppointments ? (
              <p className="py-6 text-center text-muted-foreground">{t("common.loading")}</p>
            ) : appointments.length === 0 ? (
              <p className="py-6 text-center text-muted-foreground">{t("staffCard.noHistory")}</p>
            ) : (
              <div className="max-h-[420px] divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {appointments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openAppointment(a.id)}
                    className="grid w-full grid-cols-[88px_1fr_auto] items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-muted/60"
                  >
                    <div className="text-muted-foreground tabular-nums">
                      {new Date(a.start_time).toLocaleDateString(currentLocaleTag(), { day: "2-digit", month: "short" })}
                      <div className="text-xs">{new Date(a.start_time).toLocaleTimeString(currentLocaleTag(), { hour: "2-digit", minute: "2-digit" })}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-medium">{a.service.name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {a.vehicle ? `${a.vehicle.brand} ${a.vehicle.model} · ${a.vehicle.license_plate}` : "—"} · {a.client.name}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold tabular-nums">{a.actual_cost ? formatMoney(a.actual_cost, undefined, 0) : "—"}</div>
                      <Badge variant={a.status === "completed" ? "default" : "secondary"} className="mt-0.5 text-[10px]">
                        {t(`status.appointment.${a.status}`, { defaultValue: a.status })}
                      </Badge>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="pay">
            <StaffPayTab staff={staff} onNavigate={() => onOpenChange(false)} />
          </TabsContent>


        </Tabs>

        <BookingSheet
          open={!!editingAppointment}
          appointmentId={editingAppointment?.id ?? null}
          onOpenChange={(o) => !o && setEditingAppointment(null)}
          onSaved={() => { setEditingAppointment(null); fetchAppointments(); }}
        />
        {editOpen && (
          <EditStaffDialog staff={staff as never} open={editOpen} onOpenChange={setEditOpen}
            onSuccess={() => { setEditOpen(false); onStaffUpdated?.(); }} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <div className="mb-2 text-sm font-medium text-muted-foreground">{title}</div>
      {children}
    </div>
  );
}

function Empty() {
  return <span className="text-sm text-muted-foreground">—</span>;
}
