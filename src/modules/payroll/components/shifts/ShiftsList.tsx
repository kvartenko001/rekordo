import { useState, useEffect } from "react";
import { supabase } from "@/shared/api/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { Clock, CheckCircle, XCircle, Calendar } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

interface Shift {
  id: number;
  shift_date: string;
  start_time: string;
  end_time: string;
  staff: {
    id: number;
    name: string;
    position: string | null;
  } | null;
}

interface ShiftsListProps {
  refreshTrigger: number;
  selectedDate: string;
  onDateChange: (date: string) => void;
}

export function ShiftsList({ refreshTrigger, selectedDate, onDateChange }: ShiftsListProps) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchShifts();
  }, [refreshTrigger, selectedDate]);

  const fetchShifts = async () => {
    try {
      const { data, error } = await supabase
        .from('shifts')
        .select(`
          id,
          shift_date,
          start_time,
          end_time,
          staff:staff_id (
            id,
            name,
            position
          )
        `)
        .eq('shift_date', selectedDate)
        .order('start_time');

      if (error) throw error;
      setShifts(data || []);
    } catch (error) {
      console.error('Error fetching shifts:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleAttendance = async (shiftId: number, currentAttended: boolean) => {
    try {
      const { error } = await supabase
        .from('shifts')
        .update({ start_time: '00:00:00' })
        .eq('id', shiftId);

      if (error) throw error;
      fetchShifts(); // Refresh the list
    } catch (error) {
      console.error('Error updating attendance:', error);
    }
  };

  if (loading) {
    return <div className="text-center py-8">Loading shifts...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 mb-6">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <label htmlFor="date-picker" className="text-sm font-medium">Select Date:</label>
        </div>
        <Input
          id="date-picker"
          type="date"
          value={selectedDate}
          onChange={(e) => onDateChange(e.target.value)}
          className="w-auto"
        />
      </div>

      {shifts.length === 0 ? (
        <Card>
          <CardContent className="text-center py-8">
            <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-2">No shifts scheduled</h3>
            <p className="text-muted-foreground">No work shifts found for {new Date(selectedDate).toLocaleDateString()}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          <h2 className="text-xl font-semibold text-foreground">
            Shifts for {new Date(selectedDate).toLocaleDateString('en-US', { 
              weekday: 'long',
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}
          </h2>
          
          {shifts.map((shift) => (
            <Card key={shift.id} className="transition-all hover:shadow-md">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <Avatar className="h-12 w-12">
                      <AvatarFallback>{shift.staff?.name?.charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    
                    <div>
                      <h3 className="font-medium text-foreground">{shift.staff?.name}</h3>
                      {shift.staff?.position && (
                        <p className="text-sm text-muted-foreground">{shift.staff.position}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center space-x-4">
                    <div className="text-right">
                      <div className="text-sm font-medium text-foreground">
                        {shift.start_time} - {shift.end_time}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {(() => {
                          const start = new Date(`2000-01-01T${shift.start_time}`);
                          const end = new Date(`2000-01-01T${shift.end_time}`);
                          const diff = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
                          return `${diff.toFixed(1)} hours`;
                        })()}
                      </div>
                    </div>

                    <Badge variant="secondary">Scheduled</Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}