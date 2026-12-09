import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { supabase } from "@/shared/api/supabase/client";
import { 
  Car, 
  DollarSign, 
  Banknote, 
  CreditCard, 
  Award, 
  Zap 
} from "lucide-react";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  ResponsiveContainer, 
  Tooltip
} from "recharts";
import { ChartContainer } from "@/shared/ui/chart";
import { InteractivePieChart } from "@/core/reports/components/InteractivePieChart";
import { format, getDaysInMonth } from "date-fns";
import { ExportButtons } from "@/core/reports/components/ExportButtons";
import { exportToCSV, exportToPDF, captureChartAsImage, getMethodDisplayName as getExportMethodName } from "@/core/reports/lib/reportExport";
import { toast } from "sonner";

interface MonthlyStats {
  totalIncome: number;
  carsServiced: number;
  cashPayments: number;
  cardPayments: number;
  cryptoPayments: number;
  certificatePayments: number;
  paymentBreakdown: Array<{ method: string; amount: number; count: number }>;
  dailyTrend: Array<{ day: string; date: string; income: number }>;
  topServices: Array<{ name: string; count: number; revenue: number }>;
}

export function MonthlyAnalytics() {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [stats, setStats] = useState<MonthlyStats | null>(null);
  const [loading, setLoading] = useState(true);

  const months = [
    { value: 1, label: "January" },
    { value: 2, label: "February" },
    { value: 3, label: "March" },
    { value: 4, label: "April" },
    { value: 5, label: "May" },
    { value: 6, label: "June" },
    { value: 7, label: "July" },
    { value: 8, label: "August" },
    { value: 9, label: "September" },
    { value: 10, label: "October" },
    { value: 11, label: "November" },
    { value: 12, label: "December" }
  ];

  const years = [2023, 2024, 2025, 2026];

  useEffect(() => {
    fetchMonthlyStats();
  }, [selectedYear, selectedMonth]);

  const fetchMonthlyStats = async () => {
    setLoading(true);
    try {
      const startDate = new Date(selectedYear, selectedMonth - 1, 1);
      const endDate = new Date(selectedYear, selectedMonth, 0, 23, 59, 59);

      const { data: appointments } = await supabase
        .from('appointments')
        .select(`
          *,
          services(name, category, price),
          payments(amount, payment_method)
        `)
        .gte('start_time', startDate.toISOString())
        .lte('start_time', endDate.toISOString());

      if (!appointments) {
        setStats(null);
        return;
      }

      // Calculate payment breakdown
      const paymentStats = new Map();
      let totalIncome = 0;

      appointments.forEach(apt => {
        const amount = apt.actual_cost || apt.estimated_cost || 0;
        totalIncome += amount;

        if (apt.payments && apt.payments.length > 0) {
          apt.payments.forEach((payment: any) => {
            const method = payment.payment_method || 'cash';
            if (paymentStats.has(method)) {
              const current = paymentStats.get(method);
              paymentStats.set(method, {
                amount: current.amount + (payment.amount || 0),
                count: current.count + 1
              });
            } else {
              paymentStats.set(method, { amount: payment.amount || 0, count: 1 });
            }
          });
        } else {
          const method = apt.payment_method || 'cash';
          if (paymentStats.has(method)) {
            const current = paymentStats.get(method);
            paymentStats.set(method, {
              amount: current.amount + amount,
              count: current.count + 1
            });
          } else {
            paymentStats.set(method, { amount, count: 1 });
          }
        }
      });

      const paymentBreakdown = Array.from(paymentStats.entries()).map(([method, stats]) => ({
        method,
        amount: stats.amount,
        count: stats.count
      }));

      const cashPayments = paymentStats.get('cash')?.amount || 0;
      const cardPayments = (paymentStats.get('card')?.amount || 0) + 
                          (paymentStats.get('credit_card')?.amount || 0) + 
                          (paymentStats.get('debit_card')?.amount || 0);
      const certificatePayments = paymentStats.get('gift_certificate')?.amount || 0;
      const cryptoPayments = paymentStats.get('crypto')?.amount || 0;

      // Calculate daily trend
      const daysInMonth = getDaysInMonth(new Date(selectedYear, selectedMonth - 1));
      const dailyTrend = [];

      for (let day = 1; day <= daysInMonth; day++) {
        const dayStart = new Date(selectedYear, selectedMonth - 1, day);
        const dayEnd = new Date(selectedYear, selectedMonth - 1, day, 23, 59, 59);

        const dayAppointments = appointments.filter(apt => {
          const aptDate = new Date(apt.start_time);
          return aptDate >= dayStart && aptDate <= dayEnd;
        });

        const dayIncome = dayAppointments.reduce((sum, apt) => 
          sum + (apt.actual_cost || apt.estimated_cost || 0), 0
        );

        dailyTrend.push({
          day: day.toString(),
          date: format(dayStart, 'MMM d'),
          income: dayIncome
        });
      }

      // Top services
      const serviceStats = new Map();
      appointments.forEach(apt => {
        if (apt.services) {
          const serviceName = apt.services.name;
          const revenue = apt.actual_cost || apt.estimated_cost || 0;
          if (serviceStats.has(serviceName)) {
            const current = serviceStats.get(serviceName);
            serviceStats.set(serviceName, {
              count: current.count + 1,
              revenue: current.revenue + revenue
            });
          } else {
            serviceStats.set(serviceName, { count: 1, revenue });
          }
        }
      });

      const topServices = Array.from(serviceStats.entries())
        .map(([name, stats]) => ({ name, ...stats }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      setStats({
        totalIncome,
        carsServiced: appointments.length,
        cashPayments,
        cardPayments,
        cryptoPayments,
        certificatePayments,
        paymentBreakdown,
        dailyTrend,
        topServices
      });
    } catch (error) {
      console.error('Error fetching monthly stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const pieColors = [
    'hsl(var(--primary))', 
    'hsl(var(--foreground))', 
    'hsl(var(--muted-foreground))', 
    'hsl(var(--muted))',
    'hsl(var(--border))'
  ];

  const getMethodDisplayName = (method: string) => {
    switch (method.toLowerCase()) {
      case 'cash': return 'Cash';
      case 'card':
      case 'credit_card': return 'Card';
      case 'debit_card': return 'Debit Card';
      case 'gift_certificate': return 'Gift Certificate';
      case 'crypto': return 'Crypto';
      default: return method;
    }
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dataPoint = stats?.dailyTrend.find(d => d.day === label);
      return (
        <div className="bg-card border border-border rounded-lg p-3 shadow-lg">
          <p className="font-semibold text-foreground">{dataPoint?.date || label}</p>
          <p className="text-primary">
            Income: <span className="font-bold">{formatMoney(Number(payload[0].value) || 0)}</span>
          </p>
        </div>
      );
    }
    return null;
  };

  const handleExport = async (type: 'csv' | 'pdf') => {
    if (!stats) return;
    
    const monthName = months.find(m => m.value === selectedMonth)?.label || '';
    
    // Capture chart images for PDF
    let chartImages: Array<{ title: string; dataUrl: string }> = [];
    if (type === 'pdf') {
      toast.loading('Capturing charts...', { id: 'capture-charts' });
      
      const lineChartImage = await captureChartAsImage('monthly-line-chart');
      const pieChartImage = await captureChartAsImage('monthly-pie-chart');
      
      if (lineChartImage) {
        chartImages.push({ title: 'Daily Income Trend', dataUrl: lineChartImage });
      }
      if (pieChartImage) {
        chartImages.push({ title: 'Payment Methods Distribution', dataUrl: pieChartImage });
      }
      
      toast.dismiss('capture-charts');
    }
    
    const exportData = {
      title: 'Monthly Report',
      subtitle: `${monthName} ${selectedYear}`,
      metrics: [
        { label: 'Total Income', value: `$${stats.totalIncome.toLocaleString()}` },
        { label: 'Cars Serviced', value: stats.carsServiced.toString() },
        { label: 'Daily Average', value: `$${((stats.totalIncome || 0) / (stats.dailyTrend.length || 1)).toLocaleString(undefined, { maximumFractionDigits: 0 })}` },
        { label: 'Cash Payments', value: `$${stats.cashPayments.toLocaleString()}` },
        { label: 'Card Payments', value: `$${stats.cardPayments.toLocaleString()}` },
        { label: 'Gift Certificates', value: `$${stats.certificatePayments.toLocaleString()}` },
        { label: 'Crypto Payments', value: `$${stats.cryptoPayments.toLocaleString()}` },
      ],
      paymentBreakdown: stats.paymentBreakdown.map(p => ({
        ...p,
        method: getExportMethodName(p.method)
      })),
      additionalData: [
        {
          headers: ['Day', 'Income'],
          rows: stats.dailyTrend.map(d => [d.date, `$${d.income.toLocaleString()}`])
        },
        ...(stats.topServices.length > 0 ? [{
          headers: ['Service', 'Count', 'Revenue'],
          rows: stats.topServices.map(s => [s.name, s.count.toString(), `$${s.revenue.toLocaleString()}`])
        }] : [])
      ],
      chartImages
    };

    const filename = `monthly-report-${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    
    if (type === 'csv') {
      exportToCSV(exportData, filename);
      toast.success('CSV exported successfully');
    } else {
      exportToPDF(exportData, filename);
      toast.success('PDF exported successfully');
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Card key={i}>
            <CardHeader className="animate-pulse">
              <div className="h-4 bg-muted rounded w-3/4"></div>
              <div className="h-8 bg-muted rounded w-1/2"></div>
            </CardHeader>
          </Card>
        ))}
      </div>
    );
  }

  const selectedMonthName = months.find(m => m.value === selectedMonth)?.label || '';

  return (
    <div className="space-y-6">
      {/* Date Selector */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex gap-4">
          <Select value={selectedYear.toString()} onValueChange={(value) => setSelectedYear(parseInt(value))}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map(year => (
                <SelectItem key={year} value={year.toString()}>{year}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <Select value={selectedMonth.toString()} onValueChange={(value) => setSelectedMonth(parseInt(value))}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {months.map(month => (
                <SelectItem key={month.value} value={month.value.toString()}>{month.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        <ExportButtons 
          onExportCSV={() => handleExport('csv')}
          onExportPDF={() => handleExport('pdf')}
          disabled={!stats || loading}
        />
      </div>

      {/* Main Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Income</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatMoney(Number(stats?.totalIncome) || 0)}</div>
            <p className="text-xs text-muted-foreground">for {selectedMonthName} {selectedYear}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cars Serviced</CardTitle>
            <Car className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.carsServiced}</div>
            <p className="text-xs text-muted-foreground">vehicles this month</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Daily Average</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMoney((stats?.totalIncome || 0) / (stats?.dailyTrend.length || 1), undefined, 0)}
            </div>
            <p className="text-xs text-muted-foreground">average per day</p>
          </CardContent>
        </Card>
      </div>

      {/* Payment Breakdown Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cash Payments</CardTitle>
            <Banknote className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{formatMoney(Number(stats?.cashPayments) || 0)}</div>
            <p className="text-xs text-muted-foreground">cash transactions</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Card Payments</CardTitle>
            <CreditCard className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{formatMoney(Number(stats?.cardPayments) || 0)}</div>
            <p className="text-xs text-muted-foreground">card transactions</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Gift Certificates</CardTitle>
            <Award className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{formatMoney(Number(stats?.certificatePayments) || 0)}</div>
            <p className="text-xs text-muted-foreground">certificate payments</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Crypto Payments</CardTitle>
            <Zap className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{formatMoney(Number(stats?.cryptoPayments) || 0)}</div>
            <p className="text-xs text-muted-foreground">crypto transactions</p>
          </CardContent>
        </Card>
      </div>

      {/* Daily Income Trend - Neon Line Chart */}
      <Card id="monthly-line-chart">
        <CardHeader>
          <CardTitle>Daily Income Trend</CardTitle>
          <CardDescription>Income by day for {selectedMonthName} {selectedYear}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer
            config={{
              income: {
                label: "Income",
                color: "hsl(var(--primary))",
              },
            }}
            className="h-48 sm:h-80"
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats?.dailyTrend || []} margin={{ left: 0, right: 10 }}>
                <defs>
                  <filter id="neonGlow" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                    <feMerge>
                      <feMergeNode in="coloredBlur"/>
                      <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                  </filter>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis 
                  dataKey="day" 
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  tick={{ fontSize: 10 }}
                  interval="preserveStartEnd"
                />
                <YAxis 
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickFormatter={(value) => `$${value >= 1000 ? (value/1000).toFixed(0) + 'k' : value}`}
                  width={45}
                />
                <Tooltip content={<CustomTooltip />} />
                <Line
                  type="monotone"
                  dataKey="income"
                  stroke="hsl(var(--primary))"
                  strokeWidth={3}
                  dot={{ 
                    fill: "hsl(var(--primary))", 
                    strokeWidth: 2,
                    r: 4,
                    stroke: "hsl(var(--background))"
                  }}
                  activeDot={{ 
                    r: 8, 
                    fill: "hsl(var(--primary))",
                    stroke: "hsl(var(--primary))",
                    strokeWidth: 2,
                    filter: "url(#neonGlow)"
                  }}
                  filter="url(#neonGlow)"
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Payment Methods Pie Chart */}
        <Card id="monthly-pie-chart">
          <CardHeader>
            <CardTitle>Payment Methods</CardTitle>
            <CardDescription>Distribution of payment methods</CardDescription>
          </CardHeader>
          <CardContent>
            <InteractivePieChart
              data={stats?.paymentBreakdown.map(p => ({
                ...p,
                name: getMethodDisplayName(p.method)
              })) || []}
              colors={pieColors}
            />
          </CardContent>
        </Card>

        {/* Top Services */}
        <Card>
          <CardHeader>
            <CardTitle>Top Services</CardTitle>
            <CardDescription>Most requested services this month</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats?.topServices.map((service, index) => (
                <div key={service.name} className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center space-x-4">
                    <Badge variant="secondary">#{index + 1}</Badge>
                    <div>
                      <p className="font-medium">{service.name}</p>
                      <p className="text-sm text-muted-foreground">{service.count} services</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{formatMoney(Number(service.revenue) || 0)}</p>
                    <p className="text-sm text-muted-foreground">revenue</p>
                  </div>
                </div>
              ))}
              {(!stats?.topServices || stats.topServices.length === 0) && (
                <p className="text-muted-foreground text-center py-8">No services data available</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
