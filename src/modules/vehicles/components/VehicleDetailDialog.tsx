import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Car, Calendar, Palette, Image, ChevronLeft, ChevronRight, User, DollarSign, Wrench, History, Edit } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { supabase } from "@/shared/api/supabase/client";

interface Vehicle {
  id: number;
  brand: string;
  model: string;
  year: number | null;
  license_plate: string;
  vin: string | null;
  color: string | null;
  owner_id: number | null;
  photos: string[] | null;
  created_at: string;
}

interface Owner {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
}

interface Appointment {
  id: number;
  scheduled_date: string | null;
  service_type: string | null;
  actual_cost: number | null;
  price: number | null;
  status: string | null;
  service: {
    name: string;
  } | null;
}

interface VehicleStats {
  totalVisits: number;
  totalSpent: number;
  services: string[];
}

interface VehicleDetailDialogProps {
  vehicleId: number | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (vehicleId: number) => void;
}

export function VehicleDetailDialog({ vehicleId, isOpen, onClose, onEdit }: VehicleDetailDialogProps) {
  const navigate = useNavigate();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [owner, setOwner] = useState<Owner | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [stats, setStats] = useState<VehicleStats>({ totalVisits: 0, totalSpent: 0, services: [] });
  const [loading, setLoading] = useState(false);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);

  useEffect(() => {
    if (vehicleId && isOpen) {
      fetchVehicleDetails();
      setCurrentPhotoIndex(0);
    }
  }, [vehicleId, isOpen]);

  const fetchVehicleDetails = async () => {
    if (!vehicleId) return;
    
    setLoading(true);
    try {
      // Fetch vehicle
      const { data: vehicleData, error: vehicleError } = await supabase
        .from('vehicles')
        .select('*')
        .eq('id', vehicleId)
        .maybeSingle();

      if (vehicleError) {
        console.error('Error fetching vehicle details:', vehicleError);
        return;
      }

      setVehicle(vehicleData);

      // Fetch owner if exists
      if (vehicleData?.owner_id) {
        const { data: ownerData } = await supabase
          .from('clients')
          .select('id, name, phone, email')
          .eq('id', vehicleData.owner_id)
          .maybeSingle();
        
        setOwner(ownerData);
      } else {
        setOwner(null);
      }

      // Fetch appointments for this vehicle
      const { data: appointmentsData } = await supabase
        .from('appointments')
        .select(`
          id,
          scheduled_date,
          service_type,
          actual_cost,
          price,
          status,
          service:services(name)
        `)
        .eq('vehicle_id', vehicleId)
        .order('scheduled_date', { ascending: false });

      const fetchedAppointments = (appointmentsData || []) as Appointment[];
      setAppointments(fetchedAppointments);

      // Calculate stats
      const totalVisits = fetchedAppointments.length;
      const totalSpent = fetchedAppointments.reduce((sum, apt) => {
        return sum + (apt.actual_cost || apt.price || 0);
      }, 0);
      
      const servicesSet = new Set<string>();
      fetchedAppointments.forEach(apt => {
        if (apt.service?.name) servicesSet.add(apt.service.name);
        else if (apt.service_type) servicesSet.add(apt.service_type);
      });

      setStats({
        totalVisits,
        totalSpent,
        services: Array.from(servicesSet),
      });

    } catch (error) {
      console.error('Error fetching vehicle details:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString();
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const photos = vehicle?.photos || [];
  const hasPhotos = photos.length > 0;

  const nextPhoto = () => {
    setCurrentPhotoIndex((prev) => (prev + 1) % photos.length);
  };

  const prevPhoto = () => {
    setCurrentPhotoIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const handleOwnerClick = () => {
    if (owner) {
      onClose();
      navigate(`/clients?clientId=${owner.id}`);
    }
  };

  const handleEdit = () => {
    if (vehicleId && onEdit) {
      onEdit(vehicleId);
    }
  };

  if (!vehicle && !loading) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-3">
              <Car className="h-6 w-6" />
              {loading ? "Loading..." : `${vehicle?.brand} ${vehicle?.model}`}
            </DialogTitle>
            {vehicle && onEdit && (
              <Button variant="outline" size="sm" onClick={handleEdit}>
                <Edit className="h-4 w-4 mr-2" />
                Edit
              </Button>
            )}
          </div>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-lg">Loading vehicle details...</div>
          </div>
        ) : vehicle ? (
          <div className="space-y-4">
            {/* Photo Gallery */}
            {hasPhotos ? (
              <div className="relative rounded-lg overflow-hidden bg-muted">
                <div className="aspect-video relative">
                  <img
                    src={photos[currentPhotoIndex]}
                    alt={`${vehicle.brand} ${vehicle.model}`}
                    className="w-full h-full object-cover"
                  />
                  {photos.length > 1 && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="absolute left-2 top-1/2 -translate-y-1/2 bg-background/80 hover:bg-background"
                        onClick={prevPhoto}
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="absolute right-2 top-1/2 -translate-y-1/2 bg-background/80 hover:bg-background"
                        onClick={nextPhoto}
                      >
                        <ChevronRight className="h-5 w-5" />
                      </Button>
                      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                        {photos.map((_, index) => (
                          <button
                            key={index}
                            onClick={() => setCurrentPhotoIndex(index)}
                            className={`w-2 h-2 rounded-full transition-colors ${
                              index === currentPhotoIndex ? 'bg-primary' : 'bg-background/60'
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
                {photos.length > 1 && (
                  <div className="p-2 flex gap-2 overflow-x-auto">
                    {photos.map((photo, index) => (
                      <button
                        key={index}
                        onClick={() => setCurrentPhotoIndex(index)}
                        className={`flex-shrink-0 w-16 h-12 rounded overflow-hidden border-2 transition-colors ${
                          index === currentPhotoIndex ? 'border-primary' : 'border-transparent'
                        }`}
                      >
                        <img src={photo} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="aspect-video bg-muted rounded-lg flex items-center justify-center">
                <div className="text-center text-muted-foreground">
                  <Image className="h-12 w-12 mx-auto mb-2" />
                  <p className="text-sm">No photos available</p>
                </div>
              </div>
            )}

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Card>
                <CardContent className="p-4 text-center">
                  <History className="h-5 w-5 mx-auto mb-1 text-muted-foreground" />
                  <p className="text-2xl font-bold">{stats.totalVisits}</p>
                  <p className="text-xs text-muted-foreground">Total Visits</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <DollarSign className="h-5 w-5 mx-auto mb-1 text-muted-foreground" />
                  <p className="text-2xl font-bold">{formatCurrency(stats.totalSpent)}</p>
                  <p className="text-xs text-muted-foreground">Total Spent</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <Wrench className="h-5 w-5 mx-auto mb-1 text-muted-foreground" />
                  <p className="text-2xl font-bold">{stats.services.length}</p>
                  <p className="text-xs text-muted-foreground">Service Types</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <User className="h-5 w-5 mx-auto mb-1 text-muted-foreground" />
                  {owner ? (
                    <button 
                      onClick={handleOwnerClick}
                      className="text-primary hover:underline font-semibold text-sm truncate block w-full"
                    >
                      {owner.name}
                    </button>
                  ) : (
                    <p className="text-sm text-muted-foreground">No Owner</p>
                  )}
                  <p className="text-xs text-muted-foreground">Owner</p>
                </CardContent>
              </Card>
            </div>

            {/* Vehicle Details */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Car className="h-5 w-5" />
                  Vehicle Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-sm text-muted-foreground">Brand & Model</span>
                    <p className="font-semibold">{vehicle.brand} {vehicle.model}</p>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground">Year</span>
                    <p className="font-semibold">{vehicle.year || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground">License Plate</span>
                    <p className="font-semibold">{vehicle.license_plate || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground flex items-center gap-1">
                      <Palette className="h-4 w-4" />
                      Color
                    </span>
                    <p className="font-semibold">{vehicle.color || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground">VIN</span>
                    <p className="font-semibold text-xs">{vehicle.vin || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-4 w-4" />
                      Created
                    </span>
                    <p className="font-medium">{formatDate(vehicle.created_at)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Services Used */}
            {stats.services.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Wrench className="h-5 w-5" />
                    Services Used
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {stats.services.map((service, index) => (
                      <Badge key={index} variant="secondary">
                        {service}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Service History */}
            {appointments.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <History className="h-5 w-5" />
                    Service History
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-64 overflow-y-auto">
                    {appointments.map((apt) => (
                      <div key={apt.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <div>
                          <p className="font-medium">
                            {apt.service?.name || apt.service_type || 'Service'}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {formatDate(apt.scheduled_date)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">
                            {formatCurrency(apt.actual_cost || apt.price || 0)}
                          </p>
                          <Badge variant={apt.status === 'completed' ? 'default' : 'secondary'} className="text-xs">
                            {apt.status || 'scheduled'}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        ) : (
          <div className="text-center py-12">
            <Car className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">Vehicle not found</h3>
            <p className="text-muted-foreground">
              The vehicle details could not be loaded.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
