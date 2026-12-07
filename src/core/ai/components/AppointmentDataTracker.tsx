import { CheckCircle2, Circle } from "lucide-react";
import { Card } from "@/shared/ui/card";
import { cn } from "@/shared/lib/utils";
import { Input } from "@/shared/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { useState } from "react";

export interface AppointmentData {
  date?: string;
  time?: string;
  carMake?: string;
  carModel?: string;
  licensePlate?: string;
  customerName?: string;
  customerPhone?: string;
  service?: string;
  price?: string;
}

interface AppointmentDataTrackerProps {
  data: AppointmentData;
  visible: boolean;
  onDataUpdate?: (data: AppointmentData) => void;
  isComplete?: boolean;
}

const fields = [
  { key: 'customerName' as keyof AppointmentData, label: 'Customer Name', type: 'text' },
  { key: 'customerPhone' as keyof AppointmentData, label: 'Phone Number', type: 'tel' },
  { key: 'carMake' as keyof AppointmentData, label: 'Car Make', type: 'text' },
  { key: 'carModel' as keyof AppointmentData, label: 'Car Model', type: 'text' },
  { key: 'licensePlate' as keyof AppointmentData, label: 'License Plate', type: 'text' },
  { key: 'service' as keyof AppointmentData, label: 'Service Type', type: 'text' },
  { key: 'date' as keyof AppointmentData, label: 'Date', type: 'date' },
  { key: 'time' as keyof AppointmentData, label: 'Time', type: 'time' },
  { key: 'price' as keyof AppointmentData, label: 'Price', type: 'text' },
];

export function AppointmentDataTracker({ data, visible, onDataUpdate, isComplete }: AppointmentDataTrackerProps) {
  const [editingField, setEditingField] = useState<keyof AppointmentData | null>(null);
  const [editValue, setEditValue] = useState("");

  if (!visible) return null;

  const handleFieldClick = (key: keyof AppointmentData, currentValue?: string) => {
    setEditingField(key);
    setEditValue(currentValue || "");
  };

  const handleSaveField = () => {
    if (editingField && onDataUpdate) {
      onDataUpdate({
        ...data,
        [editingField]: editValue
      });
    }
    setEditingField(null);
    setEditValue("");
  };

  const currentField = fields.find(f => f.key === editingField);

  return (
    <>
      <Card className="p-4 mb-4 bg-muted/30 border-muted animate-fade-in">
        <h3 className="text-sm font-semibold mb-3 text-muted-foreground">Appointment Details</h3>
        <div className="space-y-2">
          {fields.map(({ key, label }) => {
            const isFieldComplete = !!data[key];
            return (
              <div
                key={key}
                onClick={() => handleFieldClick(key, data[key])}
                className={cn(
                  "flex items-center gap-2 text-sm transition-all duration-300 cursor-pointer hover:bg-muted/50 p-2 rounded-md",
                  isFieldComplete && "animate-scale-in"
                )}
              >
                {isFieldComplete ? (
                  <CheckCircle2 className="h-4 w-4 text-green-500 animate-scale-in flex-shrink-0" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground/40 flex-shrink-0" />
                )}
                <span className={cn(
                  "transition-colors duration-300",
                  isFieldComplete ? "text-foreground font-medium" : "text-muted-foreground"
                )}>
                  {label}
                  {isFieldComplete && data[key] && (
                    <span className="ml-2 text-muted-foreground font-normal">
                      ({data[key]})
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      <Dialog open={!!editingField} onOpenChange={() => setEditingField(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {currentField?.label}</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Input
              type={currentField?.type || 'text'}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              placeholder={`Enter ${currentField?.label}`}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingField(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveField}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
