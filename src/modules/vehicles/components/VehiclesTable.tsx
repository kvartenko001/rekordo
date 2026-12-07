import { Eye, Edit, Car } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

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

interface VehiclesTableProps {
  vehicles: Vehicle[];
  onViewVehicle?: (id: number) => void;
  onEditVehicle?: (id: number) => void;
}

export function VehiclesTable({ vehicles, onViewVehicle, onEditVehicle }: VehiclesTableProps) {
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Vehicle</TableHead>
            <TableHead>License Plate</TableHead>
            <TableHead>Color</TableHead>
            <TableHead>VIN</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {vehicles.map((vehicle) => (
            <TableRow key={vehicle.id}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded overflow-hidden bg-muted flex-shrink-0">
                    {vehicle.photos && vehicle.photos.length > 0 ? (
                      <img 
                        src={vehicle.photos[0]} 
                        alt={`${vehicle.brand} ${vehicle.model}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Car className="h-5 w-5 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="font-medium">
                      {vehicle.brand} {vehicle.model}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {vehicle.year || 'N/A'}
                    </div>
                  </div>
                </div>
              </TableCell>
              <TableCell>{vehicle.license_plate}</TableCell>
              <TableCell>{vehicle.color || 'N/A'}</TableCell>
              <TableCell className="text-xs">{vehicle.vin || 'N/A'}</TableCell>
              <TableCell>
                <div className="flex gap-1">
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => onViewVehicle?.(vehicle.id)}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => onEditVehicle?.(vehicle.id)}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
