import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/shared/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Separator } from "@/shared/ui/separator";
import { Calendar, Mail, MapPin, Phone, User, Clock, Car, ChevronRight } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { StaffDocumentsSection } from "@/core/staff/components/StaffDocumentsSection";
import { EditAppointmentDialog } from "@/modules/appointments/components/EditAppointmentDialog";

interface StaffMember {
  id: number;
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
          vehicle_id,
          clients!inner(name),
          vehicles(brand, model, license_plate),
          services!inner(name)
        `)
        .eq('staff_id', staff.id)
        .order('start_time', { ascending: false });

      if (error) throw error;
      
      const formattedAppointments = data?.map(apt => ({
        id: apt.id,
        start_time: apt.start_time,
        end_time: apt.end_time,
        status: apt.status,
        estimated_cost: apt.estimated_cost,
        actual_cost: apt.actual_cost,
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
          staff(name, position)
        `)
        .eq('id', appointmentId)
        .maybeSingle();
      if (error) throw error;
      if (data) setEditingAppointment(data);
    } catch (e) {
      console.error('Failed to load appointment:', e);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-4">
            <Avatar className="h-12 w-12">
              <AvatarImage src={staff.profile_photo || undefined} />
              <AvatarFallback>{staff.name.split(' ').map(n => n[0]).join('')}</AvatarFallback>
            </Avatar>
            <div>
              <h2 className="text-2xl font-bold">{staff.name}</h2>
              <p className="text-muted-foreground">{staff.job_position}</p>
              <h2 className="text-2xl font-bold">{staff.name}</h2>
              <p className="text-muted-foreground">{staff.job_position}</p>
            </div>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Employee profile and details for {staff.name}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Basic Information */}
          <Card>
            <CardHeader>
              <CardTitle>Basic Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-2">
                <User className="h-4 w-4 text-muted-foreground" />
                <span>ID: {staff.id_number || 'Not provided'}</span>
              </div>
              
              {staff.phone && (
                <div className="flex items-center space-x-2">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span>{staff.phone}</span>
                </div>
              )}
              
              {staff.email && (
                <div className="flex items-center space-x-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span>{staff.email}</span>
                </div>
              )}
              
              {staff.address && (
                <div className="flex items-center space-x-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span>{staff.address}</span>
                </div>
              )}
              
              {staff.date_of_employment && (
                <div className="flex items-center space-x-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>Employed since {new Date(staff.date_of_employment).toLocaleDateString()}</span>
                </div>
              )}

              <div className="pt-2">
                <Badge variant="outline">{staff.role}</Badge>
              </div>
            </CardContent>
          </Card>

          {/* Skills */}
          <Card>
            <CardHeader>
              <CardTitle>Skills & Capabilities</CardTitle>
            </CardHeader>
            <CardContent>
              {staff.skills && staff.skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {staff.skills.map((skill, index) => (
                    <Badge key={index} variant="secondary">
                      {skill}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">No skills listed</p>
              )}
            </CardContent>
          </Card>

          {/* Personality Traits */}
          <Card>
            <CardHeader>
              <CardTitle>Personality Traits</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {staff.personality_traits_positive && staff.personality_traits_positive.length > 0 && (
                <div>
                  <h4 className="font-medium text-green-600 mb-2">Strengths</h4>
                  <div className="flex flex-wrap gap-2">
                    {staff.personality_traits_positive.map((trait, index) => (
                      <Badge key={index} variant="default" className="bg-green-100 text-green-800">
                        {trait}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              
              {staff.personality_traits_negative && staff.personality_traits_negative.length > 0 && (
                <div>
                  <h4 className="font-medium text-orange-600 mb-2">Areas for Improvement</h4>
                  <div className="flex flex-wrap gap-2">
                    {staff.personality_traits_negative.map((trait, index) => (
                      <Badge key={index} variant="secondary" className="bg-orange-100 text-orange-800">
                        {trait}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Ambitions & Comments */}
          <Card>
            <CardHeader>
              <CardTitle>Additional Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {staff.ambitions && (
                <div>
                  <h4 className="font-medium mb-2">Ambitions</h4>
                  <p className="text-muted-foreground">{staff.ambitions}</p>
                </div>
              )}
              
              {staff.admin_comments && (
                <div>
                  <h4 className="font-medium mb-2">Admin Comments</h4>
                  <p className="text-muted-foreground">{staff.admin_comments}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Separator className="my-6" />

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground text-xs uppercase tracking-wide">
                <Clock className="h-3 w-3" /> Appointments
              </div>
              <p className="text-2xl font-bold mt-1">{appointments.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground text-xs uppercase tracking-wide">
                <Car className="h-3 w-3" /> Unique Cars
              </div>
              <p className="text-2xl font-bold mt-1">{uniqueCarCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground text-xs uppercase tracking-wide">
                <Car className="h-3 w-3" /> Total Cars Serviced
              </div>
              <p className="text-2xl font-bold mt-1">{appointments.length}</p>
              <p className="text-xs text-muted-foreground mt-1">Counted per appointment</p>
            </CardContent>
          </Card>
        </div>

        {/* Appointment History */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Clock className="h-5 w-5" />
              <span>Appointment History</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loadingAppointments ? (
              <p className="text-muted-foreground">Loading appointment history...</p>
            ) : appointments.length > 0 ? (
              <div className="space-y-4 max-h-60 overflow-y-auto">
                {appointments.map((appointment) => (
                  <button
                    key={appointment.id}
                    type="button"
                    onClick={() => openAppointment(appointment.id)}
                    className="w-full text-left border rounded-lg p-4 hover:bg-accent hover:border-primary/50 transition-colors group"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center space-x-2">
                        <Car className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">
                          {appointment.vehicle?.brand} {appointment.vehicle?.model}
                          {appointment.vehicle?.license_plate && ` (${appointment.vehicle.license_plate})`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={appointment.status === 'completed' ? 'default' : 'secondary'}>
                          {appointment.status}
                        </Badge>
                        <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </div>

                    <div className="space-y-1 text-sm text-muted-foreground">
                      <p>Client: {appointment.client.name}</p>
                      <p>Service: {appointment.service.name}</p>
                      <p>Date: {new Date(appointment.start_time).toLocaleDateString()}</p>
                      <p>Time: {new Date(appointment.start_time).toLocaleTimeString()} - {new Date(appointment.end_time).toLocaleTimeString()}</p>
                      {appointment.actual_cost && (
                        <p>Cost: ${appointment.actual_cost.toFixed(2)}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">No appointments found for this staff member.</p>
            )}
          </CardContent>
        </Card>

        <div className="mt-6">
          <StaffDocumentsSection staffId={staff.id} />
        </div>

        {editingAppointment && (
          <EditAppointmentDialog
            appointment={editingAppointment}
            open={!!editingAppointment}
            onOpenChange={(o) => !o && setEditingAppointment(null)}
            onSuccess={() => {
              setEditingAppointment(null);
              fetchAppointments();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}