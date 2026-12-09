import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { payoutKey, usePayouts } from "@/modules/payroll/lib/payouts";
import { supabase } from "@/shared/api/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { DollarSign, Calendar, Clock } from "lucide-react";
import { SalaryDetailDialog } from "@/modules/payroll/components/salary/SalaryDetailDialog";

interface Staff {
  id: number;
  name: string;
  position: string | null;
  job_position: string | null;
  profile_photo: string | null;
  payment_type: string | null;
  hourly_rate: number | null;
  daily_rate: number | null;
  monthly_salary: number | null;
}

interface Shift {
  id: number;
  staff_id: number;
  shift_date: string;
  start_time: string;
  end_time: string;
}

interface SalaryData {
  staffId: number;
  month: number;
  year: number;
  shiftsCount: number;
  totalSalary: number;
  totalHours: number;
  payoutStatus: 'pending' | 'paid_out' | null;
  shifts: Shift[];
}

interface SalaryGridProps {
  year: number;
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

export function SalaryGrid({ year }: SalaryGridProps) {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [salaryData, setSalaryData] = useState<SalaryData[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number>(0);
  const [isDetailDialogOpen, setIsDetailDialogOpen] = useState(false);

  useEffect(() => {
    fetchData();
  }, [year]);

  const fetchData = async () => {
    try {
      // Fetch staff with all salary-related fields
      const { data: staffData, error: staffError } = await supabase
        .from('staff')
        .select('id, name, position, job_position, profile_photo, payment_type, hourly_rate, daily_rate, monthly_salary')
        .order('name');

      if (staffError) throw staffError;

      // Fetch shifts data for the year
      const { data: shiftsData, error: shiftsError } = await supabase
        .from('shifts')
        .select('id, staff_id, shift_date, start_time, end_time')
        .gte('shift_date', `${year}-01-01`)
        .lt('shift_date', `${year + 1}-01-01`)
        .order('shift_date');

      if (shiftsError) throw shiftsError;

      setStaff((staffData as Staff[]) || []);

      // Calculate salary data for each staff member and month
      const calculatedSalaryData: SalaryData[] = [];
      
      ((staffData as Staff[]) || []).forEach(staffMember => {
        for (let month = 1; month <= 12; month++) {
          const monthShifts = (shiftsData || []).filter(shift => {
            const shiftDate = new Date(shift.shift_date);
            return shift.staff_id === staffMember.id && 
                   shiftDate.getMonth() + 1 === month &&
                   shiftDate.getFullYear() === year;
          });

          const shiftsCount = monthShifts.length;
          
          // Calculate total hours for the month
          const totalHours = monthShifts.reduce((acc, shift) => {
            return acc + calculateHours(shift.start_time, shift.end_time);
          }, 0);

          // Calculate salary based on payment type
          let totalSalary = 0;
          const paymentType = staffMember.payment_type || 'daily';
          
          if (paymentType === 'hourly' && staffMember.hourly_rate) {
            totalSalary = totalHours * staffMember.hourly_rate;
          } else if (paymentType === 'daily' && staffMember.daily_rate) {
            totalSalary = shiftsCount * staffMember.daily_rate;
          } else if (paymentType === 'monthly' && staffMember.monthly_salary) {
            // For monthly salary, prorate based on whether they worked that month
            totalSalary = shiftsCount > 0 ? staffMember.monthly_salary : 0;
          }

          calculatedSalaryData.push({
            staffId: staffMember.id,
            month,
            year,
            shiftsCount,
            totalSalary: Math.round(totalSalary * 100) / 100,
            totalHours: Math.round(totalHours * 100) / 100,
            payoutStatus: null,
            shifts: monthShifts,
          });
        }
      });

      setSalaryData(calculatedSalaryData);
    } catch (error) {
      console.error('Error fetching salary data:', error);
    } finally {
      setLoading(false);
    }
  };

  const payouts = usePayouts();
  const getSalaryDataForStaffAndMonth = (staffId: number, month: number) => {
    const d = salaryData.find(data => data.staffId === staffId && data.month === month);
    return d ? { ...d, payoutStatus: payouts[payoutKey(staffId, d.year, month)] ?? null } : d;
  };

  const getStaffById = (staffId: number) => {
    return staff.find(s => s.id === staffId);
  };

  const getRateDisplay = (staffMember: Staff) => {
    const paymentType = staffMember.payment_type || 'daily';
    
    if (paymentType === 'hourly' && staffMember.hourly_rate) {
      return { label: 'Hourly Rate', value: `$${staffMember.hourly_rate}/hr` };
    } else if (paymentType === 'daily' && staffMember.daily_rate) {
      return { label: 'Daily Rate', value: `$${staffMember.daily_rate}/day` };
    } else if (paymentType === 'monthly' && staffMember.monthly_salary) {
      return { label: 'Monthly Salary', value: `$${staffMember.monthly_salary.toLocaleString()}/mo` };
    }
    return { label: 'Rate', value: 'Not set' };
  };

  const handleCardClick = (staffMember: Staff, month: number) => {
    setSelectedStaff(staffMember);
    setSelectedMonth(month);
    setIsDetailDialogOpen(true);
  };

  const handleDetailDialogClose = () => {
    setIsDetailDialogOpen(false);
    setSelectedStaff(null);
    setSelectedMonth(0);
  };

  const handleStatusUpdate = () => {
    fetchData();
  };

  if (loading) {
    return <div className="text-center py-8">Loading salary calculations...</div>;
  }

  return (
    <div className="space-y-8">
      {staff.map(staffMember => {
        const rateInfo = getRateDisplay(staffMember);
        
        return (
          <Card key={staffMember.id} className="w-full">
            <CardHeader>
              <div className="flex items-center gap-4">
                <Avatar className="h-16 w-16 ring-2 ring-primary/20">
                  <AvatarImage src={staffMember.profile_photo || undefined} className="object-cover" />
                  <AvatarFallback className="text-lg bg-primary/10 text-primary">
                    {staffMember.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <CardTitle className="text-xl">{staffMember.name}</CardTitle>
                  {(staffMember.job_position || staffMember.position) && (
                    <p className="text-muted-foreground">{staffMember.job_position || staffMember.position}</p>
                  )}
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className="text-xs">
                      <DollarSign className="h-3 w-3 mr-1" />
                      {rateInfo.label}: {rateInfo.value}
                    </Badge>
                  </div>
                </div>
              </div>
            </CardHeader>
            
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {MONTHS.map((monthName, index) => {
                  const monthNumber = index + 1;
                  const salaryInfo = getSalaryDataForStaffAndMonth(staffMember.id, monthNumber);
                  const paymentType = staffMember.payment_type || 'daily';
                  
                  const getPayoutBadge = () => {
                    if (!salaryInfo?.payoutStatus) {
                      return (
                        <Badge variant="outline" className="text-xs bg-muted/50">
                          No Record
                        </Badge>
                      );
                    }
                    
                    if (salaryInfo.payoutStatus === 'paid_out') {
                      return (
                        <Badge className="text-xs bg-green-100 text-green-700 border-green-200 hover:bg-green-100">
                          Paid Out
                        </Badge>
                      );
                    }
                    
                    return (
                      <Badge className="text-xs bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-100">
                        Pending
                      </Badge>
                    );
                  };

                  return (
                    <Card 
                      key={monthName} 
                      className="border-2 cursor-pointer hover:border-primary/50 transition-colors"
                      onClick={() => handleCardClick(staffMember, monthNumber)}
                    >
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-medium">{monthName} {year}</h4>
                          <div className="flex flex-col gap-1 items-end">
                            <Badge variant={salaryInfo?.shiftsCount ? "default" : "secondary"} className="text-xs">
                              {salaryInfo?.shiftsCount || 0} shifts
                            </Badge>
                            {getPayoutBadge()}
                          </div>
                        </div>
                      </CardHeader>
                      
                      <CardContent className="pt-2">
                        <div className="space-y-3">
                          {paymentType === 'hourly' && (
                            <div className="flex items-center gap-2 text-sm">
                              <Clock className="h-4 w-4 text-primary" />
                              <span className="text-muted-foreground">Hours:</span>
                              <span className="font-medium">{salaryInfo?.totalHours || 0}h</span>
                            </div>
                          )}
                          
                          <div className="flex items-center gap-2 text-sm">
                            <Calendar className="h-4 w-4 text-primary" />
                            <span className="text-muted-foreground">Shifts:</span>
                            <span className="font-medium">{salaryInfo?.shiftsCount || 0}</span>
                          </div>
                          
                          <div className="border-t pt-2">
                            <div className="flex items-center gap-2">
                              <DollarSign className="h-4 w-4 text-primary" />
                              <span className="text-sm font-medium">Earned:</span>
                            </div>
                            <div className="text-xl font-bold text-primary mt-1">
                              {formatMoney(salaryInfo?.totalSalary || 0, undefined, 0)}
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        );
      })}
      
      <SalaryDetailDialog
        staff={selectedStaff}
        month={selectedMonth}
        year={year}
        isOpen={isDetailDialogOpen}
        onClose={handleDetailDialogClose}
        onStatusUpdate={handleStatusUpdate}
      />
    </div>
  );
}
