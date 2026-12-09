import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { supabase } from "@/shared/api/supabase/client";
import { Car, DollarSign, Banknote, CreditCard, Award, Zap } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from "recharts";
import { ChartContainer } from "@/shared/ui/chart";
import { InteractivePieChart } from "@/core/reports/components/InteractivePieChart";
import { ExportButtons } from "@/core/reports/components/ExportButtons";
import { exportToCSV, exportToPDF, getMethodDisplayName as getExportMethodName } from "@/core/reports/lib/reportExport";
import { toast } from "sonner";

interface YearlyStats {
  totalIncome: number;
  carsServiced: number;
  cashPayments: number;
  cardPayments: number;
  cryptoPayments: number;
  certificatePayments: number;
  paymentBreakdown: Array<{ method: string; amount: number; count: number }>;
  monthlyTrend: Array<{ month: string; income: number; cars: number }>;
}

export function YearlyAnalytics() {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [stats, setStats] = useState<YearlyStats | null>(null);
  const [loading, setLoading] = useState(true);
  const years = [2023, 2024, 2025, 2026];

  useEffect(() => { fetchYearlyStats(); }, [selectedYear]);

  const fetchYearlyStats = async () => {
    setLoading(true);
    try {
      const startDate = new Date(selectedYear, 0, 1);
      const endDate = new Date(selectedYear, 11, 31, 23, 59, 59);
      const { data: appointments } = await supabase.from('appointments').select(`*, payments(amount, payment_method)`).gte('start_time', startDate.toISOString()).lte('start_time', endDate.toISOString());
      if (!appointments) { setStats(null); return; }

      const paymentStats = new Map();
      let totalIncome = 0;
      appointments.forEach(apt => {
        const amount = apt.actual_cost || apt.estimated_cost || 0;
        totalIncome += amount;
        if (apt.payments && apt.payments.length > 0) {
          apt.payments.forEach((payment: any) => {
            const method = payment.payment_method || 'cash';
            const current = paymentStats.get(method) || { amount: 0, count: 0 };
            paymentStats.set(method, { amount: current.amount + (payment.amount || 0), count: current.count + 1 });
          });
        } else {
          const method = apt.payment_method || 'cash';
          const current = paymentStats.get(method) || { amount: 0, count: 0 };
          paymentStats.set(method, { amount: current.amount + amount, count: current.count + 1 });
        }
      });

      const paymentBreakdown = Array.from(paymentStats.entries()).map(([method, s]) => ({ method, amount: s.amount, count: s.count }));
      const cashPayments = paymentStats.get('cash')?.amount || 0;
      const cardPayments = (paymentStats.get('card')?.amount || 0) + (paymentStats.get('credit_card')?.amount || 0) + (paymentStats.get('debit_card')?.amount || 0);
      const certificatePayments = paymentStats.get('gift_certificate')?.amount || 0;
      const cryptoPayments = paymentStats.get('crypto')?.amount || 0;

      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const monthlyTrend = monthNames.map((month, i) => {
        const monthStart = new Date(selectedYear, i, 1);
        const monthEnd = new Date(selectedYear, i + 1, 0, 23, 59, 59);
        const monthAppts = appointments.filter(apt => { const d = new Date(apt.start_time); return d >= monthStart && d <= monthEnd; });
        return { month, income: monthAppts.reduce((sum, apt) => sum + (apt.actual_cost || apt.estimated_cost || 0), 0), cars: monthAppts.length };
      });

      setStats({ totalIncome, carsServiced: appointments.length, cashPayments, cardPayments, cryptoPayments, certificatePayments, paymentBreakdown, monthlyTrend });
    } catch (error) { console.error('Error fetching yearly stats:', error); } finally { setLoading(false); }
  };

  const pieColors = ['hsl(var(--primary))', 'hsl(var(--foreground))', 'hsl(var(--muted-foreground))', 'hsl(var(--muted))', 'hsl(var(--border))'];
  const getMethodDisplayName = (method: string) => { switch (method.toLowerCase()) { case 'cash': return 'Cash'; case 'card': case 'credit_card': return 'Card'; case 'debit_card': return 'Debit Card'; case 'gift_certificate': return 'Gift Certificate'; case 'crypto': return 'Crypto'; default: return method; } };
  const CustomTooltip = ({ active, payload, label }: any) => { if (active && payload && payload.length) { return (<div className="bg-card border border-border rounded-lg p-3 shadow-lg"><p className="font-semibold text-foreground">{label} {selectedYear}</p><p className="text-primary">Income: <span className="font-bold">{formatMoney(Number(payload[0].value) || 0)}</span></p></div>); } return null; };

  const handleExport = (type: 'csv' | 'pdf') => {
    if (!stats) return;
    const exportData = {
      title: 'Yearly Report', subtitle: `${selectedYear}`,
      metrics: [
        { label: 'Total Income', value: `$${stats.totalIncome.toLocaleString()}` },
        { label: 'Cars Serviced', value: stats.carsServiced.toString() },
        { label: 'Average Monthly', value: `$${(stats.totalIncome / 12).toLocaleString(undefined, { maximumFractionDigits: 0 })}` },
        { label: 'Cash Payments', value: `$${stats.cashPayments.toLocaleString()}` },
        { label: 'Card Payments', value: `$${stats.cardPayments.toLocaleString()}` },
        { label: 'Gift Certificates', value: `$${stats.certificatePayments.toLocaleString()}` },
        { label: 'Crypto Payments', value: `$${stats.cryptoPayments.toLocaleString()}` },
      ],
      paymentBreakdown: stats.paymentBreakdown.map(p => ({ ...p, method: getExportMethodName(p.method) })),
      additionalData: [{ headers: ['Month', 'Income', 'Cars'], rows: stats.monthlyTrend.map(m => [m.month, `$${m.income.toLocaleString()}`, m.cars.toString()]) }]
    };
    if (type === 'csv') { exportToCSV(exportData, `yearly-report-${selectedYear}`); toast.success('CSV exported'); } else { exportToPDF(exportData, `yearly-report-${selectedYear}`); toast.success('PDF exported'); }
  };

  if (loading) return (<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{[1,2,3,4,5,6].map(i => (<Card key={i}><CardHeader className="animate-pulse"><div className="h-4 bg-muted rounded w-3/4"></div><div className="h-8 bg-muted rounded w-1/2"></div></CardHeader></Card>))}</div>);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}><SelectTrigger className="w-32"><SelectValue /></SelectTrigger><SelectContent>{years.map(y => (<SelectItem key={y} value={y.toString()}>{y}</SelectItem>))}</SelectContent></Select>
        <ExportButtons onExportCSV={() => handleExport('csv')} onExportPDF={() => handleExport('pdf')} disabled={!stats || loading} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Income</CardTitle><DollarSign className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatMoney(Number(stats?.totalIncome) || 0)}</div><p className="text-xs text-muted-foreground">for {selectedYear}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Cars Serviced</CardTitle><Car className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{stats?.carsServiced}</div><p className="text-xs text-muted-foreground">vehicles this year</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Average Monthly</CardTitle><DollarSign className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatMoney(Number(((stats?.totalIncome || 0) / 12).toLocaleString(undefined, { maximumFractionDigits: 0 })) || 0)}</div><p className="text-xs text-muted-foreground">average per month</p></CardContent></Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Cash Payments</CardTitle><Banknote className="h-4 w-4 text-primary" /></CardHeader><CardContent><div className="text-2xl font-bold text-foreground">{formatMoney(Number(stats?.cashPayments) || 0)}</div><p className="text-xs text-muted-foreground">cash transactions</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Card Payments</CardTitle><CreditCard className="h-4 w-4 text-primary" /></CardHeader><CardContent><div className="text-2xl font-bold text-foreground">{formatMoney(Number(stats?.cardPayments) || 0)}</div><p className="text-xs text-muted-foreground">card transactions</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Gift Certificates</CardTitle><Award className="h-4 w-4 text-primary" /></CardHeader><CardContent><div className="text-2xl font-bold text-foreground">{formatMoney(Number(stats?.certificatePayments) || 0)}</div><p className="text-xs text-muted-foreground">certificate payments</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Crypto Payments</CardTitle><Zap className="h-4 w-4 text-primary" /></CardHeader><CardContent><div className="text-2xl font-bold text-foreground">{formatMoney(Number(stats?.cryptoPayments) || 0)}</div><p className="text-xs text-muted-foreground">crypto transactions</p></CardContent></Card>
      </div>

      <Card className="lg:col-span-2"><CardHeader><CardTitle>Monthly Income Trend</CardTitle><CardDescription>Income by month for {selectedYear}</CardDescription></CardHeader><CardContent><ChartContainer config={{ income: { label: "Income", color: "hsl(var(--primary))" } }} className="h-48 sm:h-80"><ResponsiveContainer width="100%" height="100%"><LineChart data={stats?.monthlyTrend || []} margin={{ left: 0, right: 10 }}><defs><filter id="neonGlowYearly" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="coloredBlur"/><feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={10} tick={{ fontSize: 10 }} /><YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickFormatter={(v) => `$${(v/1000).toFixed(0)}k`} width={40} /><Tooltip content={<CustomTooltip />} /><Line type="monotone" dataKey="income" stroke="hsl(var(--primary))" strokeWidth={3} dot={{ fill: "hsl(var(--primary))", strokeWidth: 2, r: 3, stroke: "hsl(var(--background))" }} activeDot={{ r: 5, fill: "hsl(var(--primary))", stroke: "hsl(var(--primary))", strokeWidth: 2, filter: "url(#neonGlowYearly)" }} filter="url(#neonGlowYearly)" /></LineChart></ResponsiveContainer></ChartContainer></CardContent></Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card><CardHeader><CardTitle>Payment Methods</CardTitle><CardDescription>Distribution of payment methods</CardDescription></CardHeader><CardContent><InteractivePieChart data={stats?.paymentBreakdown.map(p => ({ ...p, name: getMethodDisplayName(p.method) })) || []} colors={pieColors} /></CardContent></Card>
        <Card><CardHeader><CardTitle>Payment Breakdown Details</CardTitle><CardDescription>Detailed view of all payment methods</CardDescription></CardHeader><CardContent><div className="space-y-4">{stats?.paymentBreakdown.map((p) => (<div key={p.method} className="flex items-center justify-between p-4 border rounded-lg"><div><p className="font-medium">{getMethodDisplayName(p.method)}</p><p className="text-sm text-muted-foreground">{p.count} transactions</p></div><div className="text-right"><p className="font-semibold">{formatMoney(Number(p.amount) || 0)}</p><p className="text-sm text-muted-foreground">{stats.totalIncome > 0 ? ((p.amount / stats.totalIncome) * 100).toFixed(1) : 0}%</p></div></div>))}</div></CardContent></Card>
      </div>
    </div>
  );
}
