import { useTranslation } from "react-i18next";
import React, { useState, useEffect } from 'react';
import { format, addDays, startOfWeek, isSameDay, parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight, Plus, Clock, User, Car, Wrench, Users, Check, X, Globe, Phone } from 'lucide-react';
import { Switch } from '@/shared/ui/switch';
import { useMembership, isManager } from '@/shared/api/organization';
import { useStaffList } from '@/modules/appointments/components/TeamPicker';
import { currentLocaleTag } from '@/shared/lib/money';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Badge } from '@/shared/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/shared/ui/dialog';
import { supabase } from '@/shared/api/supabase/client';
import { toast } from 'sonner';
import { CreateAppointmentForm } from '@/modules/appointments/components/CreateAppointmentForm';
import { EditAppointmentDialog } from '@/modules/appointments/components/EditAppointmentDialog';

interface CalendarAppointment {
  id: number;
  client_id: number | null;
  vehicle_id: number | null;
  service_id: number | null;
  staff_id: number | null;
  scheduled_date: string | null;
  start_time: string | null;
  end_time: string | null;
  status: string | null;
  service_type: string | null;
  price: number | null;
  special_instructions: string | null;
  source?: string | null;
  clients: { name: string; phone?: string | null } | null;
  vehicles: { brand: string; model: string; license_plate: string } | null;
  services: { name: string; duration_minutes: number | null; price: number | null } | null;
  staff: { name: string } | null;
  appointment_staff?: { staff_id: number; created_at: string }[];
}

const CLOSED = ['canceled', 'cancelled', 'no_show'];
const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
/** Hours of a booking that fall on this day, counting a working day as 07:00–19:00 (multi-day jobs count per day). */
const hoursOn = (a: CalendarAppointment, day: Date) => {
  if (!a.start_time) return 0;
  const start = parseISO(a.start_time).getTime();
  const end = a.end_time ? parseISO(a.end_time).getTime() : start + (a.services?.duration_minutes ?? 60) * 60000;
  const open = new Date(day); open.setHours(7, 0, 0, 0);
  const close = new Date(day); close.setHours(19, 0, 0, 0);
  return Math.max(0, Math.min(end, close.getTime()) - Math.max(start, open.getTime())) / 36e5;
};

interface EditableAppointment {
  id: number;
  client_id: number;
  vehicle_id: number;
  service_id: number;
  staff_id: number | null;
  start_time: string;
  end_time: string;
  status: string;
  readiness_status: string;
  estimated_cost: number;
  actual_cost: number | null;
  car_protection: string;
  payment_method: string | null;
  special_instructions: string | null;
  notes: string | null;
  service_photos: string[];
  clients: { name: string };
  vehicles: { brand: string; model: string; license_plate: string };
  services: { name: string; price: number; duration_minutes: number };
  staff: { name: string; position: string } | null;
}

export default function CalendarPage() {
  const { t } = useTranslation();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [appointments, setAppointments] = useState<CalendarAppointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<EditableAppointment | null>(null);
  const [mobileSelectedDay, setMobileSelectedDay] = useState<Date>(new Date());
  const { data: me } = useMembership();
  const staffList = useStaffList();
  const staffName = (id: number) => staffList.data?.find((s) => s.id === Number(id))?.name ?? '?';
  const [onlyMine, setOnlyMine] = useState(false);
  const teamOf = (a: CalendarAppointment) =>
    [...(a.appointment_staff ?? [])].sort((x, y) => x.created_at.localeCompare(y.created_at)).map((r) => Number(r.staff_id));
  const visible = appointments.filter((a) => !onlyMine || (me?.staffId != null && teamOf(a).includes(Number(me.staffId))));
  const requests = appointments
    .filter((a) => a.status === 'requested')
    .sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''));

  const decide = async (apt: CalendarAppointment, accept: boolean) => {
    const { error } = await supabase.from('appointments').update({ status: accept ? 'scheduled' : 'canceled' } as never).eq('id', apt.id);
    if (error) { toast.error(t('requests.error')); return; }
    toast.success(accept ? t('requests.accepted', { name: apt.clients?.name ?? '' }) : t('requests.declined'));
    fetchAppointments();
  };

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const fetchAppointments = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('appointments')
        .select(`
          *,
          clients (id, name, phone),
          vehicles (id, brand, model, license_plate),
          services (id, name, duration_minutes, price),
          staff!appointments_staff_id_fkey (id, name),
          appointment_staff (staff_id, created_at)
        `)
        .order('scheduled_date', { ascending: true });

      if (error) throw error;
      setAppointments((data || []) as unknown as CalendarAppointment[]);
    } catch (error) {
      console.error('Error fetching appointments:', error);
      toast.error('Failed to load appointments');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

  const getAppointmentsForDay = (date: Date) => {
    return visible.filter((apt) => {
      if (!apt.scheduled_date) return false;
      const aptDate = parseISO(apt.scheduled_date);
      return isSameDay(aptDate, date);
    });
  };

  const getStatusColor = (status: string | null) => {
    switch (status) {
      case 'requested':
        return 'bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-300';
      case 'scheduled':
      case 'confirmed':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300';
      case 'in_progress':
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300';
      case 'completed':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
      case 'cancelled':
      case 'canceled':
      case 'no_show':
        return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300';
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300';
    }
  };

  const formatTime = (dateStr: string | null) => {
    if (!dateStr) return '--:--';
    try {
      return format(parseISO(dateStr), 'HH:mm');
    } catch {
      return '--:--';
    }
  };

  const goToPreviousWeek = () => setCurrentDate(addDays(currentDate, -7));
  const goToNextWeek = () => setCurrentDate(addDays(currentDate, 7));
  const goToToday = () => {
    setCurrentDate(new Date());
    setMobileSelectedDay(new Date());
  };

  const handleAppointmentClick = async (apt: CalendarAppointment) => {
    const { data, error } = await supabase
      .from('appointments')
      .select(`*, clients(name), vehicles(brand, model, license_plate), services(name, price, duration_minutes), staff!appointments_staff_id_fkey(name, position)`)
      .eq('id', apt.id)
      .single();
    
    if (error) {
      console.error('Error fetching appointment:', error);
      toast.error('Failed to load appointment details');
      return;
    }
    
    if (data) {
      if (!data.client_id || !data.vehicle_id) {
        toast.error('This appointment is missing client or vehicle data.');
        return;
      }
      
      setSelectedAppointment({
        ...data,
        client_id: data.client_id,
        vehicle_id: data.vehicle_id,
        service_id: data.service_id || 1,
        start_time: data.start_time || new Date().toISOString(),
        end_time: data.end_time || new Date().toISOString(),
        status: data.status || 'scheduled',
        readiness_status: data.readiness_status || 'not_started',
        estimated_cost: data.estimated_cost || 0,
        actual_cost: data.actual_cost,
        car_protection: data.car_protection || 'none',
        payment_method: data.payment_method,
        special_instructions: data.special_instructions,
        notes: null,
        service_photos: data.service_photos || [],
        clients: data.clients || { name: 'Unknown' },
        vehicles: data.vehicles || { brand: 'Unknown', model: '', license_plate: '' },
        services: data.services ? { ...data.services, price: data.services.price || 0, duration_minutes: data.services.duration_minutes || 0 } : { name: data.service_type || 'Unknown', price: 0, duration_minutes: 0 },
        staff: data.staff,
      } as EditableAppointment);
    }
  };

  const AppointmentCard = ({ apt }: { apt: CalendarAppointment }) => (
    <div
      className={`p-2 rounded-lg bg-card border cursor-pointer hover:shadow-md transition-shadow ${apt.status === 'requested' ? 'border-dashed border-violet-400' : ''} ${CLOSED.includes(apt.status ?? '') ? 'opacity-50' : ''}`}
      onClick={() => handleAppointmentClick(apt)}
    >
      <div className="flex items-center justify-between mb-1 gap-1">
        <Badge className={`${getStatusColor(apt.status)} text-xs px-1.5 truncate`} variant="secondary">
          {t(`status.appointment.${apt.status}`, { defaultValue: apt.status || '—' })}
        </Badge>
        <span className="text-xs text-muted-foreground flex items-center gap-0.5">
          <Clock className="h-2.5 w-2.5" />
          {formatTime(apt.start_time)}
        </span>
      </div>
      <div className="space-y-0.5">
        <div className="flex items-center gap-1 text-xs font-medium text-foreground">
          <Wrench className="h-2.5 w-2.5 text-muted-foreground flex-shrink-0" />
          <span className="truncate">
            {apt.services?.name || apt.service_type || 'No service'}
          </span>
        </div>
        {apt.clients && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <User className="h-2.5 w-2.5 flex-shrink-0" />
            <span className="truncate">{apt.clients.name}</span>
          </div>
        )}
        {apt.vehicles && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Car className="h-2.5 w-2.5 flex-shrink-0" />
            <span className="truncate">
              {apt.vehicles.brand} {apt.vehicles.model}
            </span>
          </div>
        )}
        {teamOf(apt).length > 0 && (
          <div className="flex items-center gap-1 pt-0.5">
            {teamOf(apt).map((id) => (
              <span key={id} title={staffName(id)}
                className={`h-5 min-w-5 px-1 rounded-full text-[10px] font-semibold grid place-items-center ${Number(id) === Number(me?.staffId) ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                {initials(staffName(id))}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const mobileSelectedDayAppointments = getAppointmentsForDay(mobileSelectedDay);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-3xl font-bold text-foreground">{t("pages.calendar.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("pages.calendar.subtitle")}</p>
        </div>
        <Button onClick={() => setShowCreateForm(true)} className="gap-2 w-full sm:w-auto" size="sm">
          <Plus className="h-4 w-4" />
          New Appointment
        </Button>
      </div>

      {/* Online booking requests */}
      {requests.length > 0 && (
        <Card className="border-violet-300 dark:border-violet-800">
          <CardContent className="p-3 md:p-4 space-y-3">
            <div className="flex items-center gap-2 font-semibold">
              <Globe className="h-4 w-4 text-violet-500" />
              {t('requests.title', { count: requests.length })}
            </div>
            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r.id} className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 rounded-lg border p-3 bg-card">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">
                      {r.start_time ? new Date(r.start_time).toLocaleString(currentLocaleTag(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}
                      {' · '}{r.services?.name || r.service_type}
                    </div>
                    <div className="text-sm text-muted-foreground truncate">
                      {r.clients?.name}{r.vehicles ? ` · ${r.vehicles.brand} ${r.vehicles.model}${r.vehicles.license_plate ? ` · ${r.vehicles.license_plate}` : ''}` : ''}
                    </div>
                    {r.special_instructions && <div className="text-sm text-muted-foreground italic truncate">“{r.special_instructions}”</div>}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {r.clients?.phone && (
                      <Button size="sm" variant="ghost" className="gap-1.5" asChild>
                        <a href={`tel:${r.clients.phone.replace(/\s/g, '')}`}><Phone className="h-4 w-4" />{r.clients.phone}</a>
                      </Button>
                    )}
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => handleAppointmentClick(r)}>{t('requests.open')}</Button>
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => decide(r, false)}><X className="h-4 w-4" />{t('requests.decline')}</Button>
                    <Button size="sm" className="gap-1.5" onClick={() => decide(r, true)}><Check className="h-4 w-4" />{t('requests.accept')}</Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {me?.staffId != null && (
        <label className="flex items-center gap-2 text-sm cursor-pointer w-fit">
          <Switch checked={onlyMine} onCheckedChange={setOnlyMine} />
          <Users className="h-4 w-4 text-muted-foreground" />{t('team.onlyMine')}
        </label>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={goToPreviousWeek}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={goToToday}>
            Today
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={goToNextWeek}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <h2 className="text-sm sm:text-lg font-semibold text-foreground">
          {format(weekStart, 'MMM yyyy')}
        </h2>
      </div>

      {/* Mobile Day Selector */}
      <div className="md:hidden">
        <div className="flex gap-1 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
          {weekDays.map((day) => {
            const isToday = isSameDay(day, new Date());
            const isSelected = isSameDay(day, mobileSelectedDay);
            const dayAppointments = getAppointmentsForDay(day);
            
            return (
              <button
                key={day.toISOString()}
                onClick={() => setMobileSelectedDay(day)}
                className={`flex-shrink-0 flex flex-col items-center p-2 rounded-lg min-w-[48px] transition-colors ${
                  isSelected 
                    ? 'bg-primary text-primary-foreground' 
                    : isToday 
                      ? 'bg-primary/20 text-primary' 
                      : 'bg-muted'
                }`}
              >
                <span className="text-xs">{format(day, 'EEE')}</span>
                <span className="text-lg font-bold">{format(day, 'd')}</span>
                {dayAppointments.length > 0 && (
                  <span className={`text-xs ${isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                    {dayAppointments.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Mobile Day Content */}
        <div className="mt-3 space-y-2">
          <h3 className="text-sm font-medium text-foreground flex justify-between">
            <span>{format(mobileSelectedDay, 'EEEE, MMMM d')}</span>
            {mobileSelectedDayAppointments.filter((a) => !CLOSED.includes(a.status ?? '')).length > 0 && (
              <span className="text-muted-foreground font-normal tabular-nums">
                {t('team.load', {
                  count: mobileSelectedDayAppointments.filter((a) => !CLOSED.includes(a.status ?? '')).length,
                  hours: Math.round(mobileSelectedDayAppointments.filter((a) => !CLOSED.includes(a.status ?? '')).reduce((h, a) => h + hoursOn(a, mobileSelectedDay), 0) * 10) / 10,
                })}
              </span>
            )}
          </h3>
          {isLoading ? (
            <p className="text-sm text-muted-foreground py-4 text-center">Loading...</p>
          ) : mobileSelectedDayAppointments.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No appointments</p>
          ) : (
            <div className="space-y-2">
              {mobileSelectedDayAppointments.map((apt) => (
                <AppointmentCard key={apt.id} apt={apt} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Desktop Week View */}
      <div className="hidden md:block">
        <div className="grid grid-cols-7 gap-2">
          {weekDays.map((day) => {
            const dayAppointments = getAppointmentsForDay(day);
            const isToday = isSameDay(day, new Date());

            return (
              <Card
                key={day.toISOString()}
                className={`min-h-[350px] ${isToday ? 'ring-2 ring-primary' : ''}`}
              >
                <div
                  className={`p-2 border-b ${
                    isToday ? 'bg-primary/10' : 'bg-muted/50'
                  }`}
                >
                  <div className="text-center">
                    <div className="text-xs text-muted-foreground">
                      {format(day, 'EEE')}
                    </div>
                    <div
                      className={`text-xl font-bold ${
                        isToday ? 'text-primary' : 'text-foreground'
                      }`}
                    >
                      {format(day, 'd')}
                    </div>
                    {dayAppointments.filter((a) => !CLOSED.includes(a.status ?? '')).length > 0 && (
                      <div className="text-[11px] text-muted-foreground tabular-nums">
                        {t('team.load', {
                          count: dayAppointments.filter((a) => !CLOSED.includes(a.status ?? '')).length,
                          hours: Math.round(dayAppointments.filter((a) => !CLOSED.includes(a.status ?? '')).reduce((h, a) => h + hoursOn(a, day), 0) * 10) / 10,
                        })}
                      </div>
                    )}
                  </div>
                </div>
                <CardContent className="p-2 space-y-1.5">
                  {isLoading ? (
                    <div className="text-center text-muted-foreground text-xs py-4">
                      Loading...
                    </div>
                  ) : dayAppointments.length === 0 ? (
                    <div className="text-center text-muted-foreground text-xs py-4">
                      No appointments
                    </div>
                  ) : (
                    dayAppointments.map((apt) => (
                      <AppointmentCard key={apt.id} apt={apt} />
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Create Form Dialog */}
      <Dialog open={showCreateForm} onOpenChange={setShowCreateForm}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto mx-4">
          <DialogHeader>
            <DialogTitle>Create New Appointment</DialogTitle>
            <DialogDescription>
              Fill in the details to schedule a new appointment
            </DialogDescription>
          </DialogHeader>
          <CreateAppointmentForm
            onSuccess={() => {
              setShowCreateForm(false);
              fetchAppointments();
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      {selectedAppointment && (
        <EditAppointmentDialog
          appointment={selectedAppointment}
          open={!!selectedAppointment}
          onOpenChange={(open) => !open && setSelectedAppointment(null)}
          onSuccess={() => {
            setSelectedAppointment(null);
            fetchAppointments();
          }}
        />
      )}
    </div>
  );
}
