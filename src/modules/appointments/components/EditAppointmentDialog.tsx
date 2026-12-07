import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Calendar, CalendarDays, Clock, Upload, X, Trash2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { Calendar as CalendarComponent } from "@/shared/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Badge } from "@/shared/ui/badge";
import { supabase } from "@/shared/api/supabase/client";
import { orgFilePath } from "@/shared/api/org";
import { format, parse, parseISO } from "date-fns";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";

const appointmentSchema = z.object({
  clientId: z.string().min(1, "Please select a client"),
  vehicleId: z.string().min(1, "Please select a vehicle"),
  serviceId: z.string().min(1, "Please select a service"),
  staffId: z.string().optional(),
  date: z.date({
    required_error: "Please select a date",
  }),
  time: z.string().min(1, "Please select a time"),
  estimatedCost: z.string().min(1, "Please enter estimated cost"),
  carProtection: z.enum(['none', 'ppf_film', 'ceramic_coating', 'both']),
  paymentMethod: z.enum(['none', 'cash', 'card', 'gift', 'online']).optional(),
  specialInstructions: z.string().optional(),
  status: z.enum(['scheduled', 'completed', 'canceled']),
  readinessStatus: z.enum(['not_started', 'in_progress', 'ready_for_pickup', 'completed']),
  actualCost: z.string().optional(),
  notes: z.string().optional(),
});

type AppointmentFormData = z.infer<typeof appointmentSchema>;

interface Client {
  id: number;
  name: string;
}

interface Vehicle {
  id: number;
  brand: string;
  model: string;
  license_plate: string;
  owner_id: number;
}

interface Service {
  id: number;
  name: string;
  price: number;
  duration_minutes: number;
}

interface Staff {
  id: number;
  name: string;
  position: string;
}

interface Appointment {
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

interface EditAppointmentDialogProps {
  appointment: Appointment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function EditAppointmentDialog({ appointment, open, onOpenChange, onSuccess }: EditAppointmentDialogProps) {
  const [clients, setClients] = useState<Client[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [filteredVehicles, setFilteredVehicles] = useState<Vehicle[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [clientDiscount, setClientDiscount] = useState<number>(0);
  const [clientCardType, setClientCardType] = useState<string | null>(null);

  const form = useForm<AppointmentFormData>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      clientId: "",
      vehicleId: "",
      serviceId: "",
      staffId: "none",
      date: new Date(),
      time: "",
      estimatedCost: "",
      carProtection: "none",
      paymentMethod: undefined,
      specialInstructions: "",
      status: "scheduled",
      readinessStatus: "not_started",
      actualCost: "",
      notes: "",
    },
  });

  useEffect(() => {
    if (open && appointment) {
      fetchInitialData();
      populateForm();
      fetchClientDiscount(appointment.client_id);
    }
  }, [open, appointment]);

  const populateForm = () => {
    const startTime = parseISO(appointment.start_time);
    const timeString = format(startTime, 'HH:mm');

    form.reset({
      clientId: appointment.client_id.toString(),
      vehicleId: appointment.vehicle_id.toString(),
      serviceId: appointment.service_id.toString(),
      staffId: appointment.staff_id?.toString() || "none",
      date: startTime,
      time: timeString,
      estimatedCost: appointment.estimated_cost.toString(),
      carProtection: appointment.car_protection as "none" | "ppf_film" | "ceramic_coating" | "both",
      paymentMethod: (appointment.payment_method as "none" | "cash" | "card" | "gift" | "online") || "none",
      specialInstructions: appointment.special_instructions || "",
      status: appointment.status as "scheduled" | "completed" | "canceled",
      readinessStatus: appointment.readiness_status as "not_started" | "in_progress" | "ready_for_pickup" | "completed",
      actualCost: appointment.actual_cost?.toString() || "",
      notes: appointment.notes || "",
    });

    setExistingPhotos(appointment.service_photos || []);
  };

  const fetchInitialData = async () => {
    try {
      const [clientsRes, vehiclesRes, servicesRes, staffRes] = await Promise.all([
        supabase.from('clients').select('id, name').order('name'),
        supabase.from('vehicles').select('id, brand, model, license_plate, owner_id').order('brand'),
        supabase.from('services').select('id, name, price, duration_minutes').order('name'),
        supabase.from('staff').select('id, name, position').order('name')
      ]);

      if (clientsRes.error) throw clientsRes.error;
      if (vehiclesRes.error) throw vehiclesRes.error;
      if (servicesRes.error) throw servicesRes.error;
      if (staffRes.error) throw staffRes.error;

      setClients(clientsRes.data || []);
      setVehicles(vehiclesRes.data || []);
      setServices(servicesRes.data || []);
      setStaff(staffRes.data || []);

      // Set filtered vehicles based on current client
      const currentVehicles = (vehiclesRes.data || []).filter(v => v.owner_id === appointment.client_id);
      setFilteredVehicles(currentVehicles);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Failed to load form data');
    }
  };

  const fetchClientDiscount = async (clientId: number) => {
    const { data: card } = await supabase
      .from('client_cards')
      .select('card_type, discount_percentage')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setClientDiscount(card?.discount_percentage || 0);
    setClientCardType(card?.card_type || null);
  };

  const handleClientChange = (clientId: string) => {
    const filtered = vehicles.filter(vehicle => vehicle.owner_id === parseInt(clientId));
    setFilteredVehicles(filtered);
    form.setValue("vehicleId", "");
    fetchClientDiscount(parseInt(clientId));
  };

  const handleServiceChange = (serviceId: string) => {
    const selectedService = services.find(service => service.id === parseInt(serviceId));
    if (selectedService) {
      form.setValue("estimatedCost", selectedService.price.toString());
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    setSelectedFiles(prev => [...prev, ...files]);
  };

  const removeFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const removeExistingPhoto = (photoUrl: string) => {
    setExistingPhotos(prev => prev.filter(url => url !== photoUrl));
  };

  const uploadServicePhotos = async (files: File[]) => {
    if (files.length === 0) return [];

    const uploadPromises = files.map(async (file) => {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random()}.${fileExt}`;
      const filePath = await orgFilePath(fileName);

      const { error: uploadError } = await supabase.storage
        .from('service-photos')
        .upload(filePath, file);

      if (uploadError) {
        console.error('Error uploading file:', uploadError);
        throw uploadError;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('service-photos')
        .getPublicUrl(filePath);

      return publicUrl;
    });

    return Promise.all(uploadPromises);
  };

  const deleteAppointment = async () => {
    if (!confirm('Are you sure you want to delete this appointment?')) return;

    try {
      setLoading(true);
      const { error } = await supabase
        .from('appointments')
        .delete()
        .eq('id', appointment.id);

      if (error) throw error;

      toast.success('Appointment deleted successfully!');
      onSuccess();
      onOpenChange(false);
    } catch (error) {
      console.error('Error deleting appointment:', error);
      toast.error('Failed to delete appointment');
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (data: AppointmentFormData) => {
    try {
      setLoading(true);

      // Upload new photos
      const newPhotoUrls = await uploadServicePhotos(selectedFiles);
      const allPhotos = [...existingPhotos, ...newPhotoUrls];

      // Combine date and time
      const startDateTime = new Date(data.date);
      const timeParts = data.time.split(':');
      startDateTime.setHours(parseInt(timeParts[0]), parseInt(timeParts[1]));

      // Calculate end time based on service duration
      const selectedService = services.find(s => s.id === parseInt(data.serviceId));
      const endDateTime = new Date(startDateTime);
      if (selectedService) {
        endDateTime.setMinutes(endDateTime.getMinutes() + selectedService.duration_minutes);
      }

      const appointmentData = {
        client_id: parseInt(data.clientId),
        vehicle_id: parseInt(data.vehicleId),
        service_id: parseInt(data.serviceId),
        staff_id: data.staffId === "none" ? null : parseInt(data.staffId),
        scheduled_date: startDateTime.toISOString(),
        start_time: startDateTime.toISOString(),
        end_time: endDateTime.toISOString(),
        status: data.status,
        readiness_status: data.readinessStatus,
        estimated_cost: parseFloat(data.estimatedCost),
        actual_cost: data.actualCost ? parseFloat(data.actualCost) : null,
        car_protection: data.carProtection,
        payment_method: data.paymentMethod === "none" ? null : data.paymentMethod,
        special_instructions: data.specialInstructions || null,
        service_photos: allPhotos,
      };

      const { error } = await supabase
        .from('appointments')
        .update(appointmentData)
        .eq('id', appointment.id);

      if (error) throw error;

      // Record payment when appointment is completed with a payment method
      const paymentMethod = data.paymentMethod && data.paymentMethod !== "none" ? data.paymentMethod : null;
      const paidAmount = data.actualCost ? parseFloat(data.actualCost) : parseFloat(data.estimatedCost);
      if (data.status === "completed" && paymentMethod && paidAmount > 0) {
        const { data: existing } = await supabase
          .from('payments')
          .select('id')
          .eq('appointment_id', appointment.id)
          .maybeSingle();

        if (existing) {
          await supabase
            .from('payments')
            .update({ amount: paidAmount, payment_method: paymentMethod })
            .eq('id', existing.id);
        } else {
          await supabase
            .from('payments')
            .insert({
              appointment_id: appointment.id,
              amount: paidAmount,
              payment_method: paymentMethod,
              payment_date: new Date().toISOString(),
            });
        }
      }

      toast.success('Appointment updated successfully!');
      onSuccess();
      onOpenChange(false);
    } catch (error) {
      console.error('Error updating appointment:', error);
      toast.error('Failed to update appointment');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle>Edit Appointment</DialogTitle>
              <DialogDescription>
                Modify the appointment details and status
              </DialogDescription>
            </div>
            <Button
              variant="destructive"
              size="sm"
              onClick={deleteAppointment}
              disabled={loading}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Client and Vehicle Selection */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="clientId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Client</FormLabel>
                    <Select 
                      onValueChange={(value) => {
                        field.onChange(value);
                        handleClientChange(value);
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select client" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {clients.map((client) => (
                          <SelectItem key={client.id} value={client.id.toString()}>
                            {client.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="vehicleId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vehicle</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select vehicle" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {filteredVehicles.map((vehicle) => (
                          <SelectItem key={vehicle.id} value={vehicle.id.toString()}>
                            {vehicle.brand} {vehicle.model} ({vehicle.license_plate})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Service and Staff Selection */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="serviceId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Service</FormLabel>
                    <Select 
                      onValueChange={(value) => {
                        field.onChange(value);
                        handleServiceChange(value);
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select service" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {services.map((service) => (
                          <SelectItem key={service.id} value={service.id.toString()}>
                            {service.name} - ${service.price} ({service.duration_minutes}min)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="staffId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Staff (Optional)</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select staff member" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">No staff assigned</SelectItem>
                        {staff.map((member) => (
                          <SelectItem key={member.id} value={member.id.toString()}>
                            {member.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Date and Time Selection */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            className={`w-full pl-3 text-left font-normal ${
                              !field.value && "text-muted-foreground"
                            }`}
                          >
                            {field.value ? (
                              format(field.value, "PPP")
                            ) : (
                              <span>Pick a date</span>
                            )}
                            <CalendarDays className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <CalendarComponent
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          disabled={(date) =>
                            date < new Date(new Date().setHours(0, 0, 0, 0))
                          }
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="time"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Time</FormLabel>
                    <FormControl>
                      <Input type="time" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Status Fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Appointment Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="scheduled">Scheduled</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="canceled">Canceled</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="readinessStatus"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Readiness Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select readiness" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="not_started">Not Started</SelectItem>
                        <SelectItem value="in_progress">In Progress</SelectItem>
                        <SelectItem value="ready_for_pickup">Ready for Pickup</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Cost Fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="estimatedCost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Service Price</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="actualCost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Actual Cost</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormItem>
                <FormLabel>Client Discount (%)</FormLabel>
                <FormControl>
                  <Input
                    type="text"
                    readOnly
                    value={clientDiscount > 0 ? `${clientDiscount}%${clientCardType ? ` · ${clientCardType}` : ''}` : 'No discount card'}
                    className="bg-muted"
                  />
                </FormControl>
              </FormItem>

              <FormItem>
                <FormLabel>Final Price</FormLabel>
                <FormControl>
                  <Input
                    type="text"
                    readOnly
                    value={(Math.max(0, Number(form.watch('estimatedCost') || 0) * (1 - clientDiscount / 100))).toFixed(2)}
                    className="bg-muted font-semibold text-primary"
                  />
                </FormControl>
              </FormItem>
            </div>


            {/* Car Protection and Payment Method */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="carProtection"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Car Protection</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select car protection" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        <SelectItem value="ppf_film">PPF Film</SelectItem>
                        <SelectItem value="ceramic_coating">Ceramic Coating</SelectItem>
                        <SelectItem value="both">Both PPF & Ceramic</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="paymentMethod"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Payment Method</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select payment method" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">Not specified</SelectItem>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="card">Card</SelectItem>
                        <SelectItem value="gift">Gift Certificate</SelectItem>
                        <SelectItem value="online">Online Payment</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Special Instructions */}
            <FormField
              control={form.control}
              name="specialInstructions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Special Instructions</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Any special instructions for this appointment..."
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Notes */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Internal Notes</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Internal notes about this appointment..."
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Service Photos */}
            <div className="space-y-4">
              <FormLabel>Service Photos</FormLabel>
              
              {/* Existing Photos */}
              {existingPhotos.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">Current photos:</p>
                  <div className="flex flex-wrap gap-2">
                    {existingPhotos.map((photoUrl, index) => (
                      <div key={index} className="relative">
                        <img 
                          src={photoUrl} 
                          alt={`Service photo ${index + 1}`}
                          className="w-20 h-20 object-cover rounded"
                        />
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          className="absolute -top-2 -right-2 w-6 h-6 rounded-full p-0"
                          onClick={() => removeExistingPhoto(photoUrl)}
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* New Photos Upload */}
              <div className="space-y-2">
                <Input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                  id="photo-upload"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => document.getElementById('photo-upload')?.click()}
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Add More Photos
                </Button>

                {selectedFiles.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">New photos to upload:</p>
                    <div className="flex flex-wrap gap-2">
                      {selectedFiles.map((file, index) => (
                        <div key={index} className="relative">
                          <div className="w-20 h-20 bg-muted rounded flex items-center justify-center text-xs">
                            {file.name.substring(0, 10)}...
                          </div>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            className="absolute -top-2 -right-2 w-6 h-6 rounded-full p-0"
                            onClick={() => removeFile(index)}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Form Actions */}
            <div className="flex justify-end space-x-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? "Updating..." : "Update Appointment"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
