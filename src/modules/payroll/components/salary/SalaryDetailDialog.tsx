import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { Separator } from "@/shared/ui/separator";
import { Calendar, Clock, DollarSign, CheckCircle, User } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { toast } from "@/shared/ui/use-toast";
import { format } from "date-fns";
import { useSaveOrgSection } from "@/shared/api/orgSettings";
import { payoutKey, usePayouts } from "@/modules/payroll/lib/payouts";

interface Shift {
  id: number;
  shift_date: string;
  start_time: string;
  end_time: string;
  staff_id: number;
  created_at: string;
}

interface Staff {
  id: number;
  name: string;
  position: string | null;
  job_position?: string | null;
  profile_photo?: string | null;
  payment_type?: string | null;
  hourly_rate?: number | null;
  daily_rate?: number | null;
  monthly_salary?: number | null;
}

interface SalaryDetailDialogProps {
  staff: Staff | null;
  month: number;
  year: number;
  isOpen: boolean;
  onClose: () => void;
  onStatusUpdate: () => void;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

// Calculate hours between two time strings (HH:MM format)
function calculateHours(startTime: string, endTime: string): number {
  const [startH, startM] = startTime.split(':').map(Number);
  const [endH, endM] = endTime.split(':').map(Number);
  
  let hours = endH - startH;
  let minutes = endM - startM;
  
  if (minutes < 0) {
    hours -= 1;
    minutes += 60;
  }
  
  // Handle overnight shifts
  if (hours < 0) {
    hours += 24;
  }
  
  return hours + minutes / 60;
}

export function SalaryDetailDialog({ 
  staff, 
  month, 
  year, 
  isOpen, 
  onClose, 
  onStatusUpdate 
}: SalaryDetailDialogProps) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const payouts = usePayouts();
  const savePayout = useSaveOrgSection();
  const payoutStatus = staff ? payouts[payoutKey(staff.id, year, month)] ?? null : null;
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (isOpen && staff) {
      fetchShiftsData();
    }
  }, [isOpen, staff, month, year]);

  const fetchShiftsData = async () => {
    if (!staff) return;

    setLoading(true);
    try {
      // Handle month overflow for December
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      
      const { data: shiftsData, error: shiftsError } = await supabase
        .from('shifts')
        .select('*')
        .eq('staff_id', staff.id)
        .gte('shift_date', `${year}-${month.toString().padStart(2, '0')}-01`)
        .lt('shift_date', `${nextYear}-${nextMonth.toString().padStart(2, '0')}-01`)
        .order('shift_date');

      if (shiftsError) throw shiftsError;

      setShifts(shiftsData || []);
    } catch (error) {
      console.error('Error fetching shifts data:', error);
      toast({
        title: "Error",
        description: "Failed to load shift details",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const updatePayoutStatus = async (newStatus: 'pending' | 'paid_out') => {
    if (!staff) return;
    setUpdating(true);
    savePayout.mutate({ key: "payouts", value: { [payoutKey(staff.id, year, month)]: newStatus } }, {
      onSuccess: () => {
        toast({ title: newStatus === "paid_out" ? "Marked as paid out" : "Marked as pending" });
        onStatusUpdate();
      },
      onError: (e) => toast({ title: "Couldn't save", description: (e as Error).message, variant: "destructive" }),
      onSettled: () => setUpdating(false),
    });
  };

  const getShiftEarnings = (shift: Shift): number => {
    const paymentType = staff?.payment_type || 'daily';
    
    if (paymentType === 'hourly' && staff?.hourly_rate) {
      const hours = calculateHours(shift.start_time, shift.end_time);
      return Math.round(hours * staff.hourly_rate * 100) / 100;
    } else if (paymentType === 'daily' && staff?.daily_rate) {
      return staff.daily_rate;
    }
    return 0;
  };

  const getTotalHours = (): number => {
    return shifts.reduce((acc, shift) => {
      return acc + calculateHours(shift.start_time, shift.end_time);
    }, 0);
  };

  const getTotalSalary = (): number => {
    const paymentType = staff?.payment_type || 'daily';
    
    if (paymentType === 'hourly' && staff?.hourly_rate) {
      return Math.round(getTotalHours() * staff.hourly_rate * 100) / 100;
    } else if (paymentType === 'daily' && staff?.daily_rate) {
      return shifts.length * staff.daily_rate;
    } else if (paymentType === 'monthly' && staff?.monthly_salary) {
      return shifts.length > 0 ? staff.monthly_salary : 0;
    }
    return 0;
  };

  const getRateDisplay = () => {
    const paymentType = staff?.payment_type || 'daily';
    
    if (paymentType === 'hourly' && staff?.hourly_rate) {
      return { label: 'Hourly Rate', value: `$${staff.hourly_rate}/hr`, type: 'hourly' };
    } else if (paymentType === 'daily' && staff?.daily_rate) {
      return { label: 'Daily Rate', value: `$${staff.daily_rate}/day`, type: 'daily' };
    } else if (paymentType === 'monthly' && staff?.monthly_salary) {
      return { label: 'Monthly Salary', value: `$${staff.monthly_salary.toLocaleString()}/mo`, type: 'monthly' };
    }
    return { label: 'Rate', value: 'Not configured', type: 'none' };
  };

  const totalHours = Math.round(getTotalHours() * 100) / 100;
  const totalSalary = getTotalSalary();
  const monthName = MONTHS[month - 1];
  const rateInfo = getRateDisplay();

  if (!staff) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <User className="h-6 w-6" />
            {staff.name} - {monthName} {year} Salary Details
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-lg">Loading salary details...</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Staff & Summary Information */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Staff Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4">
                  <Avatar className="h-16 w-16 ring-2 ring-primary/20">
                    <AvatarImage src={staff.profile_photo || undefined} className="object-cover" />
                    <AvatarFallback className="text-lg bg-primary/10 text-primary">
                      {staff.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h3 className="text-xl font-semibold">{staff.name}</h3>
                    {(staff.job_position || staff.position) && (
                      <p className="text-muted-foreground">{staff.job_position || staff.position}</p>
                    )}
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-3 bg-primary/5 rounded-lg">
                    <Calendar className="h-6 w-6 mx-auto text-primary mb-1" />
                    <p className="text-2xl font-bold text-primary">{shifts.length}</p>
                    <p className="text-xs text-muted-foreground">Total Shifts</p>
                  </div>
                  {rateInfo.type === 'hourly' && (
                    <div className="text-center p-3 bg-blue-50 rounded-lg">
                      <Clock className="h-6 w-6 mx-auto text-blue-600 mb-1" />
                      <p className="text-2xl font-bold text-blue-600">{totalHours}h</p>
                      <p className="text-xs text-muted-foreground">Total Hours</p>
                    </div>
                  )}
                  {rateInfo.type !== 'hourly' && (
                    <div className="text-center p-3 bg-green-50 rounded-lg">
                      <CheckCircle className="h-6 w-6 mx-auto text-green-600 mb-1" />
                      <p className="text-2xl font-bold text-green-600">{shifts.length}</p>
                      <p className="text-xs text-muted-foreground">Days Worked</p>
                    </div>
                  )}
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{rateInfo.label}:</span>
                    <span className="font-semibold">{rateInfo.value}</span>
                  </div>
                  {rateInfo.type === 'hourly' && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total Hours:</span>
                      <span className="font-semibold">{totalHours}h</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total Shifts:</span>
                    <span className="font-semibold">{shifts.length}</span>
                  </div>
                  <div className="flex justify-between text-lg font-bold border-t pt-3">
                    <span>Total Earned:</span>
                    <span className="text-primary">{formatMoney(Number(totalSalary) || 0)}</span>
                  </div>
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Payout Status:</span>
                    {payoutStatus === 'paid_out' ? (
                      <Badge className="bg-green-100 text-green-700 border-green-200">
                        Paid Out
                      </Badge>
                    ) : payoutStatus === 'pending' ? (
                      <Badge className="bg-yellow-100 text-yellow-700 border-yellow-200">
                        Pending
                      </Badge>
                    ) : (
                      <Badge variant="outline">No Record</Badge>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant={payoutStatus === 'pending' ? 'default' : 'outline'}
                      onClick={() => updatePayoutStatus('pending')}
                      disabled={updating || payoutStatus === 'pending'}
                      className={payoutStatus === 'pending' ? 'bg-yellow-500 hover:bg-yellow-600' : ''}
                    >
                      Mark Pending
                    </Button>
                    <Button
                      size="sm"
                      variant={payoutStatus === 'paid_out' ? 'default' : 'outline'}
                      onClick={() => updatePayoutStatus('paid_out')}
                      disabled={updating || payoutStatus === 'paid_out'}
                      className={payoutStatus === 'paid_out' ? 'bg-green-600 hover:bg-green-700' : ''}
                    >
                      Mark Paid Out
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Shifts List */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Shifts for {monthName} {year}
                  <Badge variant="secondary" className="ml-auto">
                    {shifts.length} total
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {shifts.length === 0 ? (
                  <div className="text-center py-8">
                    <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No shifts scheduled for this month</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {shifts.map((shift, index) => {
                      const hours = calculateHours(shift.start_time, shift.end_time);
                      const earnings = getShiftEarnings(shift);
                      
                      return (
                        <Card key={shift.id} className="p-3 bg-primary/5 border-primary/20">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm font-bold">
                                {index + 1}
                              </div>
                              <div>
                                <p className="font-medium">
                                  {format(new Date(shift.shift_date), 'EEEE, MMM d, yyyy')}
                                </p>
                                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                                  <span className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {shift.start_time} - {shift.end_time}
                                  </span>
                                  <span className="text-primary font-medium">
                                    ({Math.round(hours * 10) / 10}h)
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="flex items-center gap-1 text-lg font-bold text-primary">
                                <DollarSign className="h-4 w-4" />
                                {earnings.toLocaleString()}
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {rateInfo.type === 'hourly' ? `${Math.round(hours * 10) / 10}h × $${staff?.hourly_rate}` : 'per shift'}
                              </span>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                    
                    {/* Summary Footer */}
                    <div className="border-t pt-3 mt-3">
                      <div className="flex justify-between items-center font-bold">
                        <span>Month Total:</span>
                        <span className="text-xl text-primary">{formatMoney(Number(totalSalary) || 0)}</span>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
