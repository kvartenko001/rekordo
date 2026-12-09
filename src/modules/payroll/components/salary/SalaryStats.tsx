import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { supabase } from "@/shared/api/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { DollarSign, TrendingUp, Users, Calendar } from "lucide-react";

interface SalaryStatsProps {
  year: number;
}

interface Stats {
  totalPayroll: number;
  activeEmployees: number;
  avgMonthlySalary: number;
  totalShifts: number;
}

export function SalaryStats({ year }: SalaryStatsProps) {
  const [stats, setStats] = useState<Stats>({
    totalPayroll: 0,
    activeEmployees: 0,
    avgMonthlySalary: 0,
    totalShifts: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, [year]);

  const fetchStats = async () => {
    try {
      // Fetch active staff count
      const { data: staffData } = await supabase
        .from('staff')
        .select('id');

      // Fetch shifts for the year
      const { data: shiftsData } = await supabase
        .from('shifts')
        .select('id')
        .gte('shift_date', `${year}-01-01`)
        .lt('shift_date', `${year + 1}-01-01`);

      const totalPayroll = (shiftsData?.length || 0) * 100; // $100 per shift
      const activeEmployees = staffData?.length || 0;
      const avgMonthlySalary = activeEmployees > 0 ? totalPayroll / (activeEmployees * 12) : 0;
      const totalShifts = shiftsData?.length || 0;

      setStats({
        totalPayroll,
        activeEmployees,
        avgMonthlySalary,
        totalShifts,
      });
    } catch (error) {
      console.error('Error fetching salary stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-4">Loading statistics...</div>;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs sm:text-sm font-medium">Total Payroll</CardTitle>
          <DollarSign className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-xl sm:text-2xl font-bold">{formatMoney(Number(stats.totalPayroll) || 0)}</div>
          <p className="text-xs text-muted-foreground">
            Year {year}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs sm:text-sm font-medium">Active Employees</CardTitle>
          <Users className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-xl sm:text-2xl font-bold">{stats.activeEmployees}</div>
          <p className="text-xs text-muted-foreground">
            Current staff count
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs sm:text-sm font-medium">Avg Monthly Salary</CardTitle>
          <TrendingUp className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-xl sm:text-2xl font-bold">{formatMoney(Number(stats.avgMonthlySalary) || 0)}</div>
          <p className="text-xs text-muted-foreground">
            Per employee average
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs sm:text-sm font-medium">Total Shifts</CardTitle>
          <Calendar className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-xl sm:text-2xl font-bold">{stats.totalShifts.toLocaleString()}</div>
          <p className="text-xs text-muted-foreground">
            Attended shifts in {year}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}