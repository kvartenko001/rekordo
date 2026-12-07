import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { supabase } from "@/shared/api/supabase/client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { useToast } from "@/shared/hooks/use-toast";
import { StaffSelector } from "@/modules/payroll/components/shifts/StaffSelector";

const shiftSchema = z.object({
  date: z.string().min(1, "Date is required"),
  start_time: z.string().min(1, "Start time is required"),
  end_time: z.string().min(1, "End time is required"),
});

type ShiftFormData = z.infer<typeof shiftSchema>;

interface CreateShiftFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  defaultDate?: string;
}

export function CreateShiftForm({ open, onOpenChange, onSuccess, defaultDate }: CreateShiftFormProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<number[]>([]);

  const form = useForm<ShiftFormData>({
    resolver: zodResolver(shiftSchema),
    defaultValues: {
      date: defaultDate || new Date().toISOString().split('T')[0],
      start_time: "09:00",
      end_time: "17:00",
    },
  });

  const onSubmit = async (data: ShiftFormData) => {
    setIsLoading(true);
    try {
      // Update form data with selected staff
      const formDataWithStaff = { ...data, staff_ids: selectedStaff };
      
      // Create shifts for each selected staff member
      const shiftsToCreate = selectedStaff.map(staffId => ({
        shift_date: formDataWithStaff.date,
        start_time: formDataWithStaff.start_time,
        end_time: formDataWithStaff.end_time,
        staff_id: staffId,
      }));

      const { error } = await supabase
        .from('shifts')
        .insert(shiftsToCreate);

      if (error) throw error;

      toast({
        title: "Success",
        description: `Created shifts for ${selectedStaff.length} staff members`,
      });

      form.reset();
      setSelectedStaff([]);
      onSuccess();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create shifts. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create Work Shift</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label htmlFor="date">Date</Label>
            <Input
              id="date"
              type="date"
              {...form.register("date")}
              className="w-full"
            />
            {form.formState.errors.date && (
              <p className="text-sm text-destructive">{form.formState.errors.date.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="start_time">Start Time</Label>
              <Input
                id="start_time"
                type="time"
                {...form.register("start_time")}
              />
              {form.formState.errors.start_time && (
                <p className="text-sm text-destructive">{form.formState.errors.start_time.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="end_time">End Time</Label>
              <Input
                id="end_time"
                type="time"
                {...form.register("end_time")}
              />
              {form.formState.errors.end_time && (
                <p className="text-sm text-destructive">{form.formState.errors.end_time.message}</p>
              )}
            </div>
          </div>

          <div>
            <Label>Staff Members</Label>
            <StaffSelector
              selectedStaff={selectedStaff}
              onStaffChange={setSelectedStaff}
            />
            {selectedStaff.length === 0 && (
              <p className="text-sm text-destructive">At least one staff member is required</p>
            )}
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={isLoading || selectedStaff.length === 0}
            >
              {isLoading ? "Creating..." : "Create Shift"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}