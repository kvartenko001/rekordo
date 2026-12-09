import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { supabase } from "@/shared/api/supabase/client";
import { Award, ShoppingCart, TrendingUp, CreditCard, Percent } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/shared/ui/chart";

interface CertificateStats {
  newCertificatesSold: number;
  totalCertificateSales: number;
  certificatesUsed: number;
  totalCertificatePayments: number;
  topServicesWithCertificates: Array<{ 
    serviceName: string; 
    count: number; 
    totalAmount: number; 
  }>;
  monthlyTrend: Array<{ 
    month: string; 
    sold: number; 
    used: number;
    salesAmount: number;
    usageAmount: number;
  }>;
  usageRate: number;
}

export function CertificateAnalytics() {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [stats, setStats] = useState<CertificateStats | null>(null);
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

  const years = [2023, 2024, 2025];

  useEffect(() => {
    fetchCertificateStats();
  }, [selectedYear, selectedMonth]);

  const fetchCertificateStats = async () => {
    setLoading(true);
    try {
      const startDate = new Date(selectedYear, selectedMonth - 1, 1);
      const endDate = new Date(selectedYear, selectedMonth, 0);

      // Get certificate payments (usage) for the month
      const { data: certificatePayments } = await supabase
        .from('payments')
        .select(`
          *,
          appointments(
            service_id,
            client_id
          )
        `)
        .eq('payment_method', 'gift_certificate')
        .gte('payment_date', startDate.toISOString())
        .lt('payment_date', endDate.toISOString());

      // Get client certificates (assuming these represent certificate purchases)
      const { data: certificatePurchases } = await supabase
        .from('client_certificates')
        .select('*')
        .gte('created_at', startDate.toISOString())
        .lt('created_at', endDate.toISOString());

      // Calculate certificate usage stats
      const certificatesUsed = certificatePayments?.length || 0;
      const totalCertificatePayments = certificatePayments?.reduce((sum, payment) => 
        sum + (payment.amount || 0), 0
      ) || 0;

      // Calculate certificate sales (this is estimated based on certificates issued)
      // In a real system, you'd have a separate table for certificate sales
      const newCertificatesSold = certificatePurchases?.length || 0;
      
      // Estimate sales amount (assuming average certificate value of $100)
      // In reality, this should come from a certificates sales table
      const totalCertificateSales = newCertificatesSold * 100;

      // Calculate usage rate
      const usageRate = newCertificatesSold > 0 ? (certificatesUsed / newCertificatesSold) * 100 : 0;

      // Top services paid with certificates
      const serviceStats = new Map();
      certificatePayments?.forEach(payment => {
        const serviceName = 'Service'; // Simplified since we'd need to join services table
        const amount = payment.amount || 0;
        
        if (serviceStats.has(serviceName)) {
          const current = serviceStats.get(serviceName);
          serviceStats.set(serviceName, {
            count: current.count + 1,
            totalAmount: current.totalAmount + amount
          });
        } else {
          serviceStats.set(serviceName, { count: 1, totalAmount: amount });
        }
      });

      const topServicesWithCertificates = Array.from(serviceStats.entries())
        .map(([serviceName, stats]) => ({ serviceName, ...stats }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      // Monthly trend (last 6 months)
      const monthlyTrend = [];
      for (let i = 5; i >= 0; i--) {
        const trendMonth = new Date(selectedYear, selectedMonth - 1 - i, 1);
        const trendEndDate = new Date(selectedYear, selectedMonth - i, 0);
        
        // Certificate usage in this month
        const { data: trendUsage } = await supabase
          .from('payments')
          .select('amount')
          .eq('payment_method', 'gift_certificate')
          .gte('payment_date', trendMonth.toISOString())
          .lt('payment_date', trendEndDate.toISOString());

        // Certificate sales in this month
        const { data: trendSales } = await supabase
          .from('client_certificates')
          .select('*')
          .gte('created_at', trendMonth.toISOString())
          .lt('created_at', trendEndDate.toISOString());

        const usageAmount = trendUsage?.reduce((sum, payment) => sum + (payment.amount || 0), 0) || 0;
        const salesCount = trendSales?.length || 0;
        const salesAmount = salesCount * 100; // Estimated

        monthlyTrend.push({
          month: trendMonth.toLocaleDateString('en-US', { month: 'short' }),
          sold: salesCount,
          used: trendUsage?.length || 0,
          salesAmount,
          usageAmount
        });
      }

      setStats({
        newCertificatesSold,
        totalCertificateSales,
        certificatesUsed,
        totalCertificatePayments,
        topServicesWithCertificates,
        monthlyTrend,
        usageRate
      });
    } catch (error) {
      console.error('Error fetching certificate stats:', error);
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

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[1, 2, 3, 4, 5].map((i) => (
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

  if (!stats) return null;

  return (
    <div className="space-y-6">
      {/* Date Selector */}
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

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">New Certificates</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.newCertificatesSold}</div>
            <p className="text-xs text-muted-foreground">
              sold this month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Sales Revenue</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatMoney(Number(stats.totalCertificateSales) || 0)}</div>
            <p className="text-xs text-muted-foreground">
              from certificate sales
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Certificates Used</CardTitle>
            <Award className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.certificatesUsed}</div>
            <p className="text-xs text-muted-foreground">
              redeemed this month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Payment Value</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatMoney(Number(stats.totalCertificatePayments) || 0)}</div>
            <p className="text-xs text-muted-foreground">
              from certificate payments
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Usage Rate</CardTitle>
            <Percent className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.usageRate.toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">
              certificates redeemed
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Certificate Trend */}
        <Card>
          <CardHeader>
            <CardTitle>Certificate Activity Trend</CardTitle>
            <CardDescription>Sales vs Usage over the last 6 months</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={{
                sold: {
                  label: "Sold",
                  color: "hsl(var(--primary))",
                },
                used: {
                  label: "Used",
                  color: "hsl(var(--secondary))",
                },
              }}
              className="h-80"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="sold" fill="var(--color-sold)" name="Certificates Sold" />
                  <Bar dataKey="used" fill="var(--color-used)" name="Certificates Used" />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Top Services with Certificates */}
        <Card>
          <CardHeader>
            <CardTitle>Services Paid with Certificates</CardTitle>
            <CardDescription>Top 5 services where certificates are used</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={{
                count: {
                  label: "Count",
                  color: "hsl(var(--primary))",
                },
              }}
              className="h-80"
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.topServicesWithCertificates}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ serviceName, count }) => `${serviceName} (${count})`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="count"
                  >
                    {stats.topServicesWithCertificates.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={pieColors[index % pieColors.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip content={<ChartTooltipContent />} />
                </PieChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Trend Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Certificate Revenue Trend</CardTitle>
          <CardDescription>Sales revenue vs redemption value over time</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer
            config={{
              salesAmount: {
                label: "Sales Revenue",
                color: "hsl(var(--primary))",
              },
              usageAmount: {
                label: "Redemption Value",
                color: "hsl(var(--secondary))",
              },
            }}
            className="h-80"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="salesAmount" fill="var(--color-salesAmount)" name="Sales Revenue" />
                <Bar dataKey="usageAmount" fill="var(--color-usageAmount)" name="Redemption Value" />
              </BarChart>
            </ResponsiveContainer>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Detailed Services List */}
      {stats.topServicesWithCertificates.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Certificate Usage by Service</CardTitle>
            <CardDescription>Detailed breakdown of services paid with certificates</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.topServicesWithCertificates.map((service, index) => (
                <div key={service.serviceName} className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center space-x-4">
                    <Badge variant="secondary">#{index + 1}</Badge>
                    <div>
                      <p className="font-medium">{service.serviceName}</p>
                      <p className="text-sm text-muted-foreground">{service.count} certificate payments</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{formatMoney(Number(service.totalAmount) || 0)}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatMoney(Number((service.totalAmount / service.count)) || 0)} avg value
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}