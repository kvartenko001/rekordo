import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { format } from "date-fns";
import { CalendarIcon, Upload, X, Check, ChevronsUpDown, Plus } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Calendar } from "@/shared/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/shared/ui/command";
import { cn } from "@/shared/lib/utils";
import { supabase } from "@/shared/api/supabase/client";
import { orgFilePath } from "@/shared/api/org";
import { toast } from "@/shared/ui/use-toast";
import { useTranslation } from "react-i18next";
import { TeamPicker, saveTeam } from "@/modules/appointments/components/TeamPicker";

const appointmentSchema = z.object({
  clientId: z.string().min(1, "Please select a client"),
  vehicleId: z.string().min(1, "Please select a vehicle"),
  serviceId: z.string().min(1, "Please select a service"),
  staffId: z.string().optional(),
  date: z.date({
    required_error: "Please select a date",
  }),
  startTime: z.string().min(1, "Please select start time"),
  endTime: z.string().min(1, "Please select end time"),
  estimatedCost: z.number().min(0, "Cost must be positive"),
  carProtection: z.enum(['none', 'ppf_film', 'ceramic_coating', 'both']),
  paymentMethod: z.enum(['cash', 'card', 'gift', 'online']).optional(),
  specialInstructions: z.string().optional(),
});

type AppointmentFormData = z.infer<typeof appointmentSchema>;

interface Client {
  id: number;
  name: string;
  phone: string;
  email: string;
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
  category: string;
  price: number;
  duration_minutes: number;
}

interface Staff {
  id: number;
  name: string;
  position: string;
}

interface CreateAppointmentFormProps {
  onSuccess: () => void;
}

export function CreateAppointmentForm({ onSuccess }: CreateAppointmentFormProps) {
  const [clients, setClients] = useState<Client[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [filteredVehicles, setFilteredVehicles] = useState<Vehicle[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const { t } = useTranslation();
  const [extraTeam, setExtraTeam] = useState<number[]>([]);
  const [clientOpen, setClientOpen] = useState(false);
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [isNewClientDialogOpen, setIsNewClientDialogOpen] = useState(false);
  const [isNewVehicleDialogOpen, setIsNewVehicleDialogOpen] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [newVehicleBrand, setNewVehicleBrand] = useState("");
  const [newVehicleModel, setNewVehicleModel] = useState("");
  const [newVehiclePlate, setNewVehiclePlate] = useState("");
  const [creatingClient, setCreatingClient] = useState(false);
  const [creatingVehicle, setCreatingVehicle] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);
  const [isNewStaffDialogOpen, setIsNewStaffDialogOpen] = useState(false);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffPosition, setNewStaffPosition] = useState("");
  const [creatingStaff, setCreatingStaff] = useState(false);

  const [clientDiscount, setClientDiscount] = useState<number>(0);
  const [clientCardType, setClientCardType] = useState<string | null>(null);

  const form = useForm<AppointmentFormData>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      carProtection: 'none',
      estimatedCost: 0,
    },
  });

  const watchedCost = form.watch('estimatedCost') || 0;
  const finalPrice = Math.max(0, Number(watchedCost) * (1 - clientDiscount / 100));
  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      const [clientsRes, vehiclesRes, servicesRes, staffRes] = await Promise.all([
        supabase.from('clients').select('*').order('name'),
        supabase.from('vehicles').select('*').order('brand'),
        supabase.from('services').select('*').order('name'),
        supabase.from('staff').select('*').order('name'),
      ]);

      if (clientsRes.error) throw clientsRes.error;
      if (vehiclesRes.error) throw vehiclesRes.error;
      if (servicesRes.error) throw servicesRes.error;
      if (staffRes.error) throw staffRes.error;

      setClients(clientsRes.data || []);
      setVehicles(vehiclesRes.data || []);
      setServices(servicesRes.data || []);
      setStaff(staffRes.data || []);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast({
        title: "Error",
        description: "Failed to load form data",
        variant: "destructive",
      });
    }
  };

  const handleClientChange = async (clientId: string) => {
    form.setValue('clientId', clientId);
    const filtered = vehicles.filter(v => v.owner_id === parseInt(clientId));
    setFilteredVehicles(filtered);
    form.setValue('vehicleId', '');
    setClientOpen(false);

    // Fetch client discount card
    const { data: card } = await supabase
      .from('client_cards')
      .select('card_type, discount_percentage')
      .eq('client_id', parseInt(clientId))
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setClientDiscount(card?.discount_percentage || 0);
    setClientCardType(card?.card_type || null);
  };

  const handleCreateNewClient = async () => {
    if (!newClientName.trim() || !newClientPhone.trim()) {
      toast({
        title: "Error",
        description: "Please enter client name and phone",
        variant: "destructive",
      });
      return;
    }

    try {
      setCreatingClient(true);

      // Generate customer ID
      const { count } = await supabase
        .from('clients')
        .select('*', { count: 'exact', head: true });
      
      const customerId = `CUST${String((count || 0) + 1).padStart(4, '0')}`;

      const { data: newClient, error } = await supabase
        .from('clients')
        .insert({
          name: newClientName.trim(),
          phone: newClientPhone.trim(),
          customer_id: customerId,
        })
        .select()
        .single();

      if (error) throw error;

      // Add to clients list and select
      setClients(prev => [newClient, ...prev]);
      handleClientChange(newClient.id.toString());
      
      setIsNewClientDialogOpen(false);
      setNewClientName("");
      setNewClientPhone("");

      toast({
        title: "Success",
        description: "Client created successfully",
      });
    } catch (error) {
      console.error('Error creating client:', error);
      toast({
        title: "Error",
        description: "Failed to create client",
        variant: "destructive",
      });
    } finally {
      setCreatingClient(false);
    }
  };
  const handleVehicleChange = (vehicleId: string) => {
    form.setValue('vehicleId', vehicleId);
    setVehicleOpen(false);
  };

  const handleCreateNewVehicle = async () => {
    const currentClientId = form.getValues('clientId');
    
    if (!newVehicleBrand.trim() || !newVehicleModel.trim() || !newVehiclePlate.trim()) {
      toast({
        title: "Error",
        description: "Please enter vehicle brand, model, and license plate",
        variant: "destructive",
      });
      return;
    }

    if (!currentClientId) {
      toast({
        title: "Error",
        description: "Please select a client first",
        variant: "destructive",
      });
      return;
    }

    try {
      setCreatingVehicle(true);

      const { data: newVehicle, error } = await supabase
        .from('vehicles')
        .insert({
          brand: newVehicleBrand.trim(),
          model: newVehicleModel.trim(),
          license_plate: newVehiclePlate.trim(),
          owner_id: parseInt(currentClientId),
        })
        .select()
        .single();

      if (error) throw error;

      // Add to vehicles lists and select
      setVehicles(prev => [newVehicle, ...prev]);
      setFilteredVehicles(prev => [newVehicle, ...prev]);
      handleVehicleChange(newVehicle.id.toString());
      
      setIsNewVehicleDialogOpen(false);
      setNewVehicleBrand("");
      setNewVehicleModel("");
      setNewVehiclePlate("");

      toast({
        title: "Success",
        description: "Vehicle created successfully",
      });
    } catch (error) {
      console.error('Error creating vehicle:', error);
      toast({
        title: "Error",
        description: "Failed to create vehicle",
        variant: "destructive",
      });
    } finally {
      setCreatingVehicle(false);
    }
  };

  // Get vehicles to display - filtered by client if selected, otherwise all
  const displayVehicles = form.watch('clientId') ? filteredVehicles : vehicles;

  const handleStaffChange = (staffId: string) => {
    form.setValue('staffId', staffId);
    setStaffOpen(false);
  };

  const handleCreateNewStaff = async () => {
    if (!newStaffName.trim()) {
      toast({
        title: "Error",
        description: "Please enter staff member name",
        variant: "destructive",
      });
      return;
    }

    try {
      setCreatingStaff(true);

      const { data: newStaffMember, error } = await supabase
        .from('staff')
        .insert({
          name: newStaffName.trim(),
          position: newStaffPosition.trim() || null,
        })
        .select()
        .single();

      if (error) throw error;

      // Add to staff list and select
      setStaff(prev => [newStaffMember, ...prev]);
      handleStaffChange(newStaffMember.id.toString());
      
      setIsNewStaffDialogOpen(false);
      setNewStaffName("");
      setNewStaffPosition("");

      toast({
        title: "Success",
        description: "Staff member created successfully",
      });
    } catch (error) {
      console.error('Error creating staff:', error);
      toast({
        title: "Error",
        description: "Failed to create staff member",
        variant: "destructive",
      });
    } finally {
      setCreatingStaff(false);
    }
  };


  const handleServiceChange = (serviceId: string) => {
    const selectedService = services.find(s => s.id === parseInt(serviceId));
    if (selectedService) {
      form.setValue('estimatedCost', selectedService.price);
      
      // Auto-calculate end time based on service duration
      const startTime = form.getValues('startTime');
      if (startTime) {
        const [hours, minutes] = startTime.split(':').map(Number);
        const startDate = new Date();
        startDate.setHours(hours, minutes, 0, 0);
        
        const endDate = new Date(startDate.getTime() + selectedService.duration_minutes * 60000);
        const endTime = `${endDate.getHours().toString().padStart(2, '0')}:${endDate.getMinutes().toString().padStart(2, '0')}`;
        form.setValue('endTime', endTime);
      }
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    setSelectedFiles(prev => [...prev, ...files]);
  };

  const removeFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const uploadServicePhotos = async (appointmentId: number): Promise<string[]> => {
    const uploadedUrls: string[] = [];

    for (const file of selectedFiles) {
      const fileExt = file.name.split('.').pop();
      const fileName = `${appointmentId}-${Date.now()}.${fileExt}`;
      const filePath = await orgFilePath(fileName);

      const { error: uploadError } = await supabase.storage
        .from('service-photos')
        .upload(filePath, file);

      if (uploadError) {
        console.error('Error uploading file:', uploadError);
        continue;
      }

      const { data } = supabase.storage
        .from('service-photos')
        .getPublicUrl(filePath);

      uploadedUrls.push(data.publicUrl);
    }

    return uploadedUrls;
  };

  const onSubmit = async (data: AppointmentFormData) => {
    try {
      setLoading(true);

      // Combine date and time
      const startDateTime = new Date(data.date);
      const [startHours, startMinutes] = data.startTime.split(':').map(Number);
      startDateTime.setHours(startHours, startMinutes, 0, 0);

      const endDateTime = new Date(data.date);
      const [endHours, endMinutes] = data.endTime.split(':').map(Number);
      endDateTime.setHours(endHours, endMinutes, 0, 0);

      // Create appointment
      const appointmentData = {
        client_id: parseInt(data.clientId),
        vehicle_id: parseInt(data.vehicleId),
        service_id: parseInt(data.serviceId),
        staff_id: data.staffId ? parseInt(data.staffId) : null,
        scheduled_date: startDateTime.toISOString(),
        start_time: startDateTime.toISOString(),
        end_time: endDateTime.toISOString(),
        estimated_cost: Math.max(0, Number(data.estimatedCost) * (1 - clientDiscount / 100)),
        car_protection: data.carProtection,
        payment_method: data.paymentMethod || null,
        special_instructions: data.specialInstructions || null,
        status: 'scheduled' as const,
        readiness_status: 'not_started' as const,
      };

      const { data: appointment, error } = await supabase
        .from('appointments')
        .insert(appointmentData)
        .select()
        .single();

      if (error) throw error;

      if (extraTeam.length) {
        const lead = data.staffId ? parseInt(data.staffId) : null;
        await saveTeam(appointment.id, [...(lead ? [lead] : []), ...extraTeam.filter((id) => id !== lead)]);
      }

      // Upload photos if any
      if (selectedFiles.length > 0) {
        const photoUrls = await uploadServicePhotos(appointment.id);
        
        if (photoUrls.length > 0) {
          await supabase
            .from('appointments')
            .update({ service_photos: photoUrls })
            .eq('id', appointment.id);
        }
      }

      toast({
        title: "Success",
        description: "Appointment created successfully",
      });

      onSuccess();
    } catch (error) {
      console.error('Error creating appointment:', error);
      toast({
        title: "Error",
        description: "Failed to create appointment",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Client Selection */}
          <FormField
            control={form.control}
            name="clientId"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Client</FormLabel>
                <Popover open={clientOpen} onOpenChange={setClientOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={clientOpen}
                        className={cn(
                          "w-full justify-between",
                          !field.value && "text-muted-foreground"
                        )}
                      >
                        {field.value
                          ? clients.find((client) => client.id.toString() === field.value)?.name || "Select client..."
                          : "Select client..."}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[300px] p-0 bg-popover" align="start">
                    <Command>
                      <CommandInput placeholder="Search clients..." />
                      <CommandList>
                        <CommandEmpty>No client found.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            onSelect={() => {
                              setClientOpen(false);
                              setIsNewClientDialogOpen(true);
                            }}
                            className="text-primary font-medium"
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            Add new client
                          </CommandItem>
                        </CommandGroup>
                        <CommandSeparator />
                        <CommandGroup heading="Existing clients">
                          {clients.map((client) => (
                            <CommandItem
                              key={client.id}
                              value={`${client.name} ${client.phone}`}
                              onSelect={() => handleClientChange(client.id.toString())}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  field.value === client.id.toString()
                                    ? "opacity-100"
                                    : "opacity-0"
                                )}
                              />
                              <div className="flex flex-col">
                                <span>{client.name}</span>
                                <span className="text-xs text-muted-foreground">{client.phone}</span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Vehicle Selection */}
          <FormField
            control={form.control}
            name="vehicleId"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Vehicle</FormLabel>
                <Popover open={vehicleOpen} onOpenChange={setVehicleOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={vehicleOpen}
                        className={cn(
                          "w-full justify-between",
                          !field.value && "text-muted-foreground"
                        )}
                      >
                        {field.value
                          ? (() => {
                              const v = displayVehicles.find((vehicle) => vehicle.id.toString() === field.value);
                              return v ? `${v.brand} ${v.model} (${v.license_plate})` : "Select vehicle...";
                            })()
                          : "Select vehicle..."}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[300px] p-0 bg-popover" align="start">
                    <Command>
                      <CommandInput placeholder="Search vehicles..." />
                      <CommandList>
                        <CommandEmpty>No vehicle found.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            onSelect={() => {
                              setVehicleOpen(false);
                              setIsNewVehicleDialogOpen(true);
                            }}
                            className="text-primary font-medium"
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            Add new vehicle
                          </CommandItem>
                        </CommandGroup>
                        <CommandSeparator />
                        <CommandGroup heading="Available vehicles">
                          {displayVehicles.map((vehicle) => (
                            <CommandItem
                              key={vehicle.id}
                              value={`${vehicle.brand} ${vehicle.model} ${vehicle.license_plate}`}
                              onSelect={() => handleVehicleChange(vehicle.id.toString())}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  field.value === vehicle.id.toString()
                                    ? "opacity-100"
                                    : "opacity-0"
                                )}
                              />
                              <div className="flex flex-col">
                                <span>{vehicle.brand} {vehicle.model}</span>
                                <span className="text-xs text-muted-foreground">{vehicle.license_plate}</span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Service Selection */}
          <FormField
            control={form.control}
            name="serviceId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Service</FormLabel>
                <Select onValueChange={(value) => {
                  field.onChange(value);
                  handleServiceChange(value);
                }}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a service" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {services.map((service) => (
                      <SelectItem key={service.id} value={service.id.toString()}>
                        {service.name} - {formatMoney(Number(service.price) || 0)} ({service.duration_minutes}min)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Staff Selection */}
          <FormField
            control={form.control}
            name="staffId"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>{t("team.lead")}</FormLabel>
                <Popover open={staffOpen} onOpenChange={setStaffOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={staffOpen}
                        className={cn(
                          "w-full justify-between",
                          !field.value && "text-muted-foreground"
                        )}
                      >
                        {field.value
                          ? staff.find((member) => member.id.toString() === field.value)?.name || "Select staff..."
                          : "Select staff..."}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[300px] p-0 bg-popover" align="start">
                    <Command>
                      <CommandInput placeholder="Search staff..." />
                      <CommandList>
                        <CommandEmpty>No staff member found.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            onSelect={() => {
                              setStaffOpen(false);
                              setIsNewStaffDialogOpen(true);
                            }}
                            className="text-primary font-medium"
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            Add new staff member
                          </CommandItem>
                        </CommandGroup>
                        <CommandSeparator />
                        <CommandGroup heading="Staff members">
                          {staff.map((member) => (
                            <CommandItem
                              key={member.id}
                              value={`${member.name} ${member.position || ''}`}
                              onSelect={() => handleStaffChange(member.id.toString())}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  field.value === member.id.toString()
                                    ? "opacity-100"
                                    : "opacity-0"
                                )}
                              />

          <div className="space-y-2 md:col-span-2">
            <FormLabel>{t("team.more")}</FormLabel>
            <TeamPicker value={extraTeam} onChange={setExtraTeam} exclude={form.watch("staffId") ? Number(form.watch("staffId")) : null} />
            <p className="text-xs text-muted-foreground">{t("team.hint")}</p>
          </div>
                              <div className="flex flex-col">
                                <span>{member.name}</span>
                                {member.position && (
                                  <span className="text-xs text-muted-foreground">{member.position}</span>
                                )}
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Date Picker */}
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
                        variant={"outline"}
                        className={cn(
                          "w-full pl-3 text-left font-normal",
                          !field.value && "text-muted-foreground"
                        )}
                      >
                        {field.value ? (
                          format(field.value, "PPP")
                        ) : (
                          <span>Pick a date</span>
                        )}
                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={field.value}
                      onSelect={field.onChange}
                      disabled={(date) => date < new Date("1900-01-01")}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Start Time */}
          <FormField
            control={form.control}
            name="startTime"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Start Time</FormLabel>
                <FormControl>
                  <Input type="time" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* End Time */}
          <FormField
            control={form.control}
            name="endTime"
            render={({ field }) => (
              <FormItem>
                <FormLabel>End Time</FormLabel>
                <FormControl>
                  <Input type="time" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Service Price */}
          <FormField
            control={form.control}
            name="estimatedCost"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Service Price</FormLabel>
                <FormControl>
                  <Input 
                    type="number" 
                    step="0.01"
                    {...field}
                    onChange={(e) => field.onChange(parseFloat(e.target.value))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Discount + Final Price summary (spans full width) */}
          <div className="md:col-span-2 rounded-lg border border-primary/30 bg-primary/5 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormItem>
              <FormLabel>Client Discount (%)</FormLabel>
              <FormControl>
                <Input
                  type="text"
                  readOnly
                  value={clientDiscount > 0 ? `${clientDiscount}%${clientCardType ? ` · ${clientCardType}` : ''}` : 'No discount card'}
                  className="bg-background"
                />
              </FormControl>
            </FormItem>
            <FormItem>
              <FormLabel>Final Price</FormLabel>
              <FormControl>
                <Input
                  type="text"
                  readOnly
                  value={finalPrice.toFixed(2)}
                  className="bg-background font-bold text-lg text-primary"
                />
              </FormControl>
            </FormItem>
          </div>



          {/* Car Protection */}
          <FormField
            control={form.control}
            name="carProtection"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Car Protection</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select protection type" />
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

          {/* Payment Method */}
          <FormField
            control={form.control}
            name="paymentMethod"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Payment Method (Optional)</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select payment method" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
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
                  placeholder="Any special instructions or notes..."
                  className="resize-none"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Photo Upload */}
        <Card>
          <CardHeader>
            <CardTitle>Service Photos (Optional)</CardTitle>
            <CardDescription>Upload photos related to this service</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center space-x-4">
                <Input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="photo-upload"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => document.getElementById('photo-upload')?.click()}
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Photos
                </Button>
              </div>

              {selectedFiles.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {selectedFiles.map((file, index) => (
                    <div key={index} className="relative">
                      <img
                        src={URL.createObjectURL(file)}
                        alt={`Preview ${index + 1}`}
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="absolute -top-2 -right-2 h-6 w-6 rounded-full p-0"
                        onClick={() => removeFile(index)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                      <Badge variant="secondary" className="absolute bottom-1 left-1 text-xs">
                        {file.name.split('.').pop()?.toUpperCase()}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end space-x-4">
          <Button type="button" variant="outline" onClick={() => form.reset()}>
            Reset
          </Button>
          <Button type="submit" disabled={loading} className="bg-accent text-accent-foreground hover:bg-accent/90">
            {loading ? "Creating..." : "Create Appointment"}
          </Button>
        </div>
      </form>

      {/* New Client Dialog */}
      <Dialog open={isNewClientDialogOpen} onOpenChange={setIsNewClientDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Client</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Name *</label>
              <Input
                placeholder="Enter client name"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Phone *</label>
              <Input
                placeholder="Enter phone number"
                value={newClientPhone}
                onChange={(e) => setNewClientPhone(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsNewClientDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleCreateNewClient}
                disabled={creatingClient}
              >
                {creatingClient ? "Creating..." : "Create Client"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* New Vehicle Dialog */}
      <Dialog open={isNewVehicleDialogOpen} onOpenChange={setIsNewVehicleDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Vehicle</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Brand *</label>
              <Input
                placeholder="e.g., Toyota, BMW, Mercedes"
                value={newVehicleBrand}
                onChange={(e) => setNewVehicleBrand(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Model *</label>
              <Input
                placeholder="e.g., Camry, 3 Series, C-Class"
                value={newVehicleModel}
                onChange={(e) => setNewVehicleModel(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">License Plate *</label>
              <Input
                placeholder="ABC-123"
                value={newVehiclePlate}
                onChange={(e) => setNewVehiclePlate(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsNewVehicleDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleCreateNewVehicle}
                disabled={creatingVehicle || !form.getValues('clientId')}
              >
                {creatingVehicle ? "Creating..." : "Create Vehicle"}
              </Button>
            </div>
            {!form.getValues('clientId') && (
              <p className="text-sm text-muted-foreground text-center">
                Please select a client first to add a vehicle
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* New Staff Dialog */}
      <Dialog open={isNewStaffDialogOpen} onOpenChange={setIsNewStaffDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Staff Member</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Name *</label>
              <Input
                placeholder="Enter staff member name"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Position</label>
              <Input
                placeholder="e.g., Detailer, Manager, Technician"
                value={newStaffPosition}
                onChange={(e) => setNewStaffPosition(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsNewStaffDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleCreateNewStaff}
                disabled={creatingStaff}
              >
                {creatingStaff ? "Creating..." : "Create Staff Member"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Form>
  );
}