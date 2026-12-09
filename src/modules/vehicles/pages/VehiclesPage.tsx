import { useTranslation } from "react-i18next";
import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Grid, List, Car } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { supabase } from "@/shared/api/supabase/client";
import { CreateVehicleForm } from "@/modules/vehicles/components/CreateVehicleForm";
import { VehiclesTable } from "@/modules/vehicles/components/VehiclesTable";
import { VehicleDetailDialog } from "@/modules/vehicles/components/VehicleDetailDialog";
import { EditVehicleDialog } from "@/modules/vehicles/components/EditVehicleDialog";
import { VehicleCard, type CarRow, type CarVisit } from "@/modules/vehicles/components/VehicleCard";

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

export default function VehiclesPage() {
  const { t } = useTranslation();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [loading, setLoading] = useState(true);
  const [visits, setVisits] = useState<CarVisit[]>([]);
  const [owners, setOwners] = useState<Map<number, string>>(new Map());
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(null);
  const [isDetailDialogOpen, setIsDetailDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  const fetchVehicles = async () => {
    try {
      const { data, error } = await supabase
        .from('vehicles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching vehicles:', error);
        return;
      }

      setVehicles(data || []);
      const [{ data: v }, { data: c }] = await Promise.all([
        supabase.from('appointments').select('vehicle_id, start_time, status, price, service_type, car_protection'),
        supabase.from('clients').select('id, name'),
      ]);
      setVisits((v ?? []) as CarVisit[]);
      setOwners(new Map(((c ?? []) as { id: number; name: string }[]).map((x) => [x.id, x.name])));
    } catch (error) {
      console.error('Error fetching vehicles:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  // Other screens link here with ?open=<vehicle id> to show that car.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const id = Number(params.get("open"));
    if (!id) return;
    setSelectedVehicleId(id);
    setIsDetailDialogOpen(true);
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const filterVehicles = vehicles.filter(vehicle =>
    vehicle.brand?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    vehicle.model?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    vehicle.license_plate?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (owners.get(vehicle.owner_id ?? -1) ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleVehicleCreated = () => {
    setIsCreateDialogOpen(false);
    fetchVehicles();
  };

  const handleViewVehicle = (vehicleId: number) => {
    setSelectedVehicleId(vehicleId);
    setIsDetailDialogOpen(true);
  };

  const handleEditVehicle = (vehicleId: number) => {
    setSelectedVehicleId(vehicleId);
    setIsDetailDialogOpen(false);
    setIsEditDialogOpen(true);
  };

  const handleCloseDetailDialog = () => {
    setIsDetailDialogOpen(false);
    setSelectedVehicleId(null);
  };

  const handleCloseEditDialog = () => {
    setIsEditDialogOpen(false);
    setSelectedVehicleId(null);
  };

  const handleVehicleUpdated = () => {
    fetchVehicles();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">…</div>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">{t("pages.vehicles.title")}</h1>
          <p className="text-sm md:text-base text-muted-foreground">{t("pages.vehicles.subtitle")}</p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto">
              <Plus className="h-4 w-4 mr-2" />
              {t("cars.add")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("cars.add")}</DialogTitle>
            </DialogHeader>
            <CreateVehicleForm onSuccess={handleVehicleCreated} />
          </DialogContent>
        </Dialog>
      </div>

      {/* Search and View Toggle */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
          <Input
            placeholder={t("cars.search")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex items-center gap-2 self-end">
          <Button
            variant={viewMode === 'cards' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setViewMode('cards')}
          >
            <Grid className="h-4 w-4" />
          </Button>
          <Button
            variant={viewMode === 'table' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setViewMode('table')}
          >
            <List className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {viewMode === 'table' ? (
        <div className="overflow-x-auto -mx-4 md:mx-0">
          <div className="min-w-[600px] px-4 md:px-0">
            <VehiclesTable 
              vehicles={filterVehicles} 
              onViewVehicle={handleViewVehicle} 
              onEditVehicle={handleEditVehicle}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-5">
          {filterVehicles.map((vehicle) => (
            <VehicleCard key={vehicle.id} car={vehicle as unknown as CarRow}
              owner={owners.get(vehicle.owner_id ?? -1) ?? null}
              visits={visits.filter((v) => v.vehicle_id === vehicle.id)}
              onClick={() => handleViewVehicle(vehicle.id)} />
          ))}
        </div>
      )}

      {filterVehicles.length === 0 && (
        <div className="text-center py-12">
          <Car className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">{t("cars.none")}</h3>
          <p className="text-muted-foreground mb-4">
            {searchTerm ? t("cars.noMatch") : t("cars.addFirst")}
          </p>
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                {t("cars.add")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>{t("cars.add")}</DialogTitle>
              </DialogHeader>
              <CreateVehicleForm onSuccess={handleVehicleCreated} />
            </DialogContent>
          </Dialog>
        </div>
      )}

      <VehicleDetailDialog
        vehicleId={selectedVehicleId}
        isOpen={isDetailDialogOpen}
        onClose={handleCloseDetailDialog}
        onEdit={handleEditVehicle}
      />

      <EditVehicleDialog
        vehicleId={selectedVehicleId}
        isOpen={isEditDialogOpen}
        onClose={handleCloseEditDialog}
        onSuccess={handleVehicleUpdated}
      />
    </div>
  );
}
