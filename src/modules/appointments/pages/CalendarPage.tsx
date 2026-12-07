import { useTranslation } from "react-i18next";
import React, { useState, useEffect } from 'react';
import { format, addDays, startOfWeek, isSameDay, parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight, Plus, Clock, User, Car, Wrench } from 'lucide-react';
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
  clients: { name: string } | null;
  vehicles: { brand: string; model: string; license_plate: string } | null;
  services: { name: string; duration_minutes: number | null; price: number | null } | null;
  staff: { name: string } | null;
}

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
          staff (id, name)
        `)
        .order('scheduled_date', { ascending: true });

      if (error) throw error;
      setAppointments(data || []);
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
    return appointments.filter((apt) => {
      if (!apt.scheduled_date) return false;
      const aptDate = parseISO(apt.scheduled_date);
      return isSameDay(aptDate, date);
    });
  };

  const getStatusColor = (status: string | null) => {
    switch (status) {
      case 'scheduled':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300';
      case 'in_progress':
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300';
      case 'completed':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
      case 'cancelled':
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
      .select(`*, clients(name), vehicles(brand, model, license_plate), services(name, price, duration_minutes), staff(name, position)`)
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
      className="p-2 rounded-lg bg-card border cursor-pointer hover:shadow-md transition-shadow"
      onClick={() => handleAppointmentClick(apt)}
    >
      <div className="flex items-center justify-between mb-1">
        <Badge className={`${getStatusColor(apt.status)} text-xs px-1.5`} variant="secondary">
          {apt.status || 'Unknown'}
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
          <h3 className="text-sm font-medium text-foreground">
            {format(mobileSelectedDay, 'EEEE, MMMM d')}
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
