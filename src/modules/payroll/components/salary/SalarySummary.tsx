import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { DollarSign, Users, Calendar, CheckCircle, Clock, TrendingUp } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { formatMoney } from "@/shared/lib/money";
import { payFor, payoutKey, usePayouts } from "@/modules/payroll/lib/payouts";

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


export function SalarySummary({ year }: SalarySummaryProps) {
  const [stats, setStats] = useState<SummaryStats | null>(null);
  const [loading, setLoading] = useState(true);

  const payouts = usePayouts();
  useEffect(() => {
    fetchSummaryStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, JSON.stringify(payouts)]);

  const fetchSummaryStats = async () => {
    try {
      setLoading(true);
      const [{ data: staffData }, { data: shiftsData }] = await Promise.all([
        supabase.from('staff').select('id, payment_type, hourly_rate, daily_rate, monthly_salary'),
        supabase.from('shifts').select('staff_id, shift_date, start_time, end_time')
          .gte('shift_date', `${year}-01-01`).lt('shift_date', `${year + 1}-01-01`),
      ]);
      const staffList = (staffData || []) as { id: number; payment_type: string | null; hourly_rate: number | null; daily_rate: number | null; monthly_salary: number | null }[];
      const shifts = (shiftsData || []) as { staff_id: number; shift_date: string; start_time: string; end_time: string }[];
      const totalShiftsCount = shifts.length;

      // Each person's pay from their own rate, month by month; paid or pending from the payout marks.
      const monthlyBreakdown = MONTHS.map((monthName, index) => {
        const m = index + 1;
        let total = 0, paid = 0, pending = 0;
        for (const st of staffList) {
          const own = shifts.filter((x) => x.staff_id === st.id && Number(x.shift_date.slice(5, 7)) === m);
          const pay = Math.round(payFor(st, own) * 100) / 100;
          total += pay;
          const status = payouts[payoutKey(st.id, year, m)];
          if (status === 'paid_out') paid += pay; else if (pay > 0) pending += pay;
        }
        return { month: monthName, totalSalary: total, paidOut: paid, pending };
      });
      const totalPayroll = monthlyBreakdown.reduce((a, x) => a + x.totalSalary, 0);
      const totalPaidOut = monthlyBreakdown.reduce((a, x) => a + x.paidOut, 0);
      const totalPending = monthlyBreakdown.reduce((a, x) => a + x.pending, 0);
      const staffCount = staffList.length;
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
            <div className="text-2xl font-bold">{formatMoney(stats.totalPayroll, undefined, 0)}</div>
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
            <div className="text-2xl font-bold">{formatMoney(Math.round(stats.averageSalaryPerStaff), undefined, 0)}</div>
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
              {formatMoney(stats.totalPaidOut, undefined, 0)}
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
              {formatMoney(stats.totalPending, undefined, 0)}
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
              {formatMoney((stats.totalPayroll - stats.totalPaidOut - stats.totalPending), undefined, 0)}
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
                      <span className="font-medium">{formatMoney(monthData.totalSalary, undefined, 0)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-green-600">Paid:</span>
                      <span className="text-green-600 font-medium">{formatMoney(Number(monthData.paidOut) || 0)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-yellow-600">Pending:</span>
                      <span className="text-yellow-600 font-medium">{formatMoney(Number(monthData.pending) || 0)}</span>
                    </div>
                    <div className="flex justify-between text-sm border-t pt-2">
                      <span className="text-muted-foreground">Unpaid:</span>
                      <span className="font-medium">{formatMoney(Number(monthData.totalSalary - monthData.paidOut - monthData.pending) || 0)}</span>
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