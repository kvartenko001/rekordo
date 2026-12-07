import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { DollarSign, Users, Calendar, CheckCircle, Clock, TrendingUp } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";

interface SalarySummaryProps {
  year: number;
}

interface SummaryStats {
  totalStaff: number;
  totalShifts: number;
  totalPayroll: number;
  totalPaidOut: number;
  totalPending: number;
  averageSalaryPerStaff: number;
  monthlyBreakdown: {
    month: string;
    totalSalary: number;
    paidOut: number;
    pending: number;
  }[];
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DEFAULT_DAILY_RATE = 100;

export function SalarySummary({ year }: SalarySummaryProps) {
  const [stats, setStats] = useState<SummaryStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSummaryStats();
  }, [year]);

  const fetchSummaryStats = async () => {
    try {
      setLoading(true);

      // Fetch staff count
      const { count: staffCount } = await supabase
        .from('staff')
        .select('id', { count: 'exact' });

      // Fetch shifts count for the year
      const { count: shiftsCount } = await supabase
        .from('shifts')
        .select('id', { count: 'exact' })
        .gte('shift_date', `${year}-01-01`)
        .lt('shift_date', `${year + 1}-01-01`);

      // Fetch shifts data with staff_id for calculations
      const { data: shiftsData } = await supabase
        .from('shifts')
        .select('staff_id, shift_date')
        .gte('shift_date', `${year}-01-01`)
        .lt('shift_date', `${year + 1}-01-01`);

      // Calculate total payroll based on shifts
      const totalShiftsCount = shiftsCount || 0;
      const totalPayroll = totalShiftsCount * DEFAULT_DAILY_RATE;

      // No payroll tracking - all unpaid
      const totalPaidOut = 0;
      const totalPending = 0;

      // Calculate monthly breakdown
      const monthlyBreakdown = MONTHS.map((monthName, index) => {
        const monthNumber = index + 1;
        
        // Count shifts for this month
        const monthShifts = (shiftsData || []).filter(shift => {
          const shiftDate = new Date(shift.shift_date);
          return shiftDate.getMonth() + 1 === monthNumber && shiftDate.getFullYear() === year;
        });

        const monthTotalSalary = monthShifts.length * DEFAULT_DAILY_RATE;

        // No payroll tracking
        const monthPaidOut = 0;
        const monthPending = 0;

        return {
          month: monthName,
          totalSalary: monthTotalSalary,
          paidOut: monthPaidOut,
          pending: monthPending,
        };
      });

      const averageSalaryPerStaff = staffCount ? totalPayroll / staffCount : 0;

      setStats({
        totalStaff: staffCount || 0,
        totalShifts: totalShiftsCount,
        totalPayroll,
        totalPaidOut,
        totalPending,
        averageSalaryPerStaff,
        monthlyBreakdown,
      });
    } catch (error) {
      console.error('Error fetching summary stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {[1, 2, 3, 4].map(i => (
          <Card key={i} className="animate-pulse">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <div className="h-4 bg-gray-200 rounded w-24"></div>
              <div className="h-4 w-4 bg-gray-200 rounded"></div>
            </CardHeader>
            <CardContent>
              <div className="h-8 bg-gray-200 rounded w-20 mb-2"></div>
              <div className="h-3 bg-gray-200 rounded w-32"></div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!stats) {
    return <div>Failed to load summary statistics</div>;
  }

  const payoutPercentage = stats.totalPayroll > 0 ? (stats.totalPaidOut / stats.totalPayroll) * 100 : 0;

  return (
    <div className="space-y-8">
      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Staff</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalStaff}</div>
            <p className="text-xs text-muted-foreground">
              Active employees in {year}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Shifts</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalShifts}</div>
            <p className="text-xs text-muted-foreground">
              Attended shifts this year
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Payroll</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${stats.totalPayroll.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              Total salary calculation for {year}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average per Staff</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${Math.round(stats.averageSalaryPerStaff).toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              Average yearly salary
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Payout Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Paid Out</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              ${stats.totalPaidOut.toLocaleString()}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Badge className="bg-green-100 text-green-700 border-green-200">
                {payoutPercentage.toFixed(1)}% of total
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending</CardTitle>
            <Clock className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">
              ${stats.totalPending.toLocaleString()}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Badge className="bg-yellow-100 text-yellow-700 border-yellow-200">
                {stats.totalPayroll > 0 ? ((stats.totalPending / stats.totalPayroll) * 100).toFixed(1) : 0}% of total
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Unpaid</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-muted-foreground">
              ${(stats.totalPayroll - stats.totalPaidOut - stats.totalPending).toLocaleString()}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant="outline">
                {stats.totalPayroll > 0 ? (((stats.totalPayroll - stats.totalPaidOut - stats.totalPending) / stats.totalPayroll) * 100).toFixed(1) : 0}% of total
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Monthly Payroll Breakdown - {year}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {stats.monthlyBreakdown.map((monthData) => (
              <Card key={monthData.month} className="border-l-4 border-l-primary">
                <CardContent className="pt-4">
                  <h4 className="font-medium text-sm mb-3">{monthData.month}</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Total:</span>
                      <span className="font-medium">${monthData.totalSalary}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-green-600">Paid:</span>
                      <span className="text-green-600 font-medium">${monthData.paidOut}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-yellow-600">Pending:</span>
                      <span className="text-yellow-600 font-medium">${monthData.pending}</span>
                    </div>
                    <div className="flex justify-between text-sm border-t pt-2">
                      <span className="text-muted-foreground">Unpaid:</span>
                      <span className="font-medium">${monthData.totalSalary - monthData.paidOut - monthData.pending}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}