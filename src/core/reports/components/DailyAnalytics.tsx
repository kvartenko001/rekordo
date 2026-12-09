import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Calendar } from "@/shared/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Button } from "@/shared/ui/button";
import { supabase } from "@/shared/api/supabase/client";
import { 
  DollarSign, 
  Car, 
  CreditCard, 
  Banknote, 
  Award, 
  Zap, 
  Users, 
  Calendar as CalendarIcon,
  Phone,
  MessageCircle
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/shared/lib/utils";
import { InteractivePieChart } from "@/core/reports/components/InteractivePieChart";
import { ExportButtons } from "@/core/reports/components/ExportButtons";
import { exportToCSV, exportToPDF, getMethodDisplayName as getExportMethodName } from "@/core/reports/lib/reportExport";
import { toast } from "sonner";

interface DailyStats {
  totalIncome: number;
  cashPayments: number;
  cardPayments: number;
  certificatePayments: number;
  cryptoPayments: number;
  carsServiced: number;
  workersOnShift: Array<{
    id: number;
    name: string;
    phone?: string;
    messenger_username?: string;
    messenger_app?: string;
    job_position?: string;
  }>;
  paymentBreakdown: Array<{ method: string; amount: number; count: number }>;
}

export function DailyAnalytics() {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [stats, setStats] = useState<DailyStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDailyStats();
  }, [selectedDate]);

  const fetchDailyStats = async () => {
    setLoading(true);
    try {
      const startOfDay = new Date(selectedDate);
      startOfDay.setHours(0, 0, 0, 0);
      
      const endOfDay = new Date(selectedDate);
      endOfDay.setHours(23, 59, 59, 999);

      // Get appointments for the selected date
      const { data: appointments } = await supabase
        .from('appointments')
        .select(`
          *,
          payments(amount, payment_method),
          services(name, category)
        `)
        .gte('start_time', startOfDay.toISOString())
        .lte('start_time', endOfDay.toISOString());

      // Get staff on shift for the selected date
      const { data: shifts } = await supabase
        .from('shifts')
        .select(`
          *,
          staff(
            id,
            name,
            phone,
            position,
            email
          )
        `)
        .eq('shift_date', format(selectedDate, 'yyyy-MM-dd'));

      // Get clients data to check for messenger info (since it's stored in clients table)
      const clientIds = appointments?.map(apt => apt.client_id).filter(Boolean) || [];
      const { data: clients } = await supabase
        .from('clients')
        .select('id, messenger_app, messenger_username')
        .in('id', clientIds);

      const clientMessengerMap = new Map();
      clients?.forEach(client => {
        clientMessengerMap.set(client.id, {
          messenger_app: client.messenger_app,
          messenger_username: client.messenger_username
        });
      });

      if (!appointments) return;

      // Calculate payment breakdown
      const paymentStats = new Map();
      let totalIncome = 0;
      
      appointments.forEach(apt => {
        const amount = apt.actual_cost || apt.estimated_cost || 0;
        totalIncome += amount;
        
        // If there are actual payments recorded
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
          // Fallback to appointment payment method or assume cash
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

      // Extract individual payment amounts
      const cashPayments = paymentStats.get('cash')?.amount || 0;
      const cardPayments = (paymentStats.get('card')?.amount || 0) + 
                          (paymentStats.get('credit_card')?.amount || 0) + 
                          (paymentStats.get('debit_card')?.amount || 0);
      const certificatePayments = paymentStats.get('gift_certificate')?.amount || 0;
      const cryptoPayments = paymentStats.get('crypto')?.amount || 0;

      // Process staff on shift
      const workersOnShift = shifts?.map(shift => ({
        id: shift.staff?.id || 0,
        name: shift.staff?.name || 'Unknown',
        phone: shift.staff?.phone,
        job_position: shift.staff?.position,
        // For messenger info, we'd need to link through appointments to clients
        // This is a simplified approach - in real implementation you might want to store this on staff
        messenger_username: undefined,
        messenger_app: undefined
      })) || [];

      setStats({
        totalIncome,
        cashPayments,
        cardPayments,
        certificatePayments,
        cryptoPayments,
        carsServiced: appointments.length,
        workersOnShift,
        paymentBreakdown
      });
    } catch (error) {
      console.error('Error fetching daily stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const getPaymentIcon = (method: string) => {
    switch (method.toLowerCase()) {
      case 'cash':
        return <Banknote className="h-4 w-4" />;
      case 'card':
      case 'credit_card':
      case 'debit_card':
        return <CreditCard className="h-4 w-4" />;
      case 'gift_certificate':
        return <Award className="h-4 w-4" />;
      case 'crypto':
        return <Zap className="h-4 w-4" />;
      default:
        return <DollarSign className="h-4 w-4" />;
    }
  };

  const getMethodDisplayName = (method: string) => {
    switch (method.toLowerCase()) {
      case 'cash':
        return 'Cash';
      case 'card':
      case 'credit_card':
        return 'Card';
      case 'debit_card':
        return 'Debit Card';
      case 'gift_certificate':
        return 'Gift Certificate';
      case 'crypto':
        return 'Crypto';
      default:
        return method;
    }
  };

  const pieColors = [
    'hsl(var(--primary))', 
    'hsl(var(--foreground))', 
    'hsl(var(--muted-foreground))', 
    'hsl(var(--muted))',
    'hsl(var(--border))'
  ];

  const handleExport = (type: 'csv' | 'pdf') => {
    if (!stats) return;
    
    const dateStr = format(selectedDate, "MMMM d, yyyy");
    const exportData = {
      title: 'Daily Report',
      subtitle: dateStr,
      metrics: [
        { label: 'Total Income', value: `$${stats.totalIncome.toLocaleString()}` },
        { label: 'Cars Serviced', value: stats.carsServiced.toString() },
        { label: 'Staff on Duty', value: (stats.workersOnShift?.length || 0).toString() },
        { label: 'Cash Payments', value: `$${stats.cashPayments.toLocaleString()}` },
        { label: 'Card Payments', value: `$${stats.cardPayments.toLocaleString()}` },
        { label: 'Gift Certificates', value: `$${stats.certificatePayments.toLocaleString()}` },
        { label: 'Crypto Payments', value: `$${stats.cryptoPayments.toLocaleString()}` },
      ],
      paymentBreakdown: stats.paymentBreakdown.map(p => ({
        ...p,
        method: getExportMethodName(p.method)
      })),
      additionalData: stats.workersOnShift.length > 0 ? [{
        headers: ['Staff Name', 'Position', 'Phone'],
        rows: stats.workersOnShift.map(w => [
          w.name,
          w.job_position || 'N/A',
          w.phone || 'N/A'
        ])
      }] : undefined
    };

    const filename = `daily-report-${format(selectedDate, 'yyyy-MM-dd')}`;
    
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

  return (
    <div className="space-y-6">
      {/* Date Selector */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-64 justify-start text-left font-normal",
                  !selectedDate && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
              {selectedDate ? format(selectedDate, "PPP") : "Pick a date"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={(date) => date && setSelectedDate(date)}
              initialFocus
            />
          </PopoverContent>
          </Popover>
          
          <Button 
            variant="outline" 
            onClick={() => setSelectedDate(new Date())}
          >
            Today
          </Button>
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
            <p className="text-xs text-muted-foreground">
              for {format(selectedDate, "MMMM d, yyyy")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cars Serviced</CardTitle>
            <Car className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.carsServiced}</div>
            <p className="text-xs text-muted-foreground">
              vehicles today
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Staff on Duty</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.workersOnShift.length || 0}</div>
            <p className="text-xs text-muted-foreground">
              workers today
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Payment Breakdown */}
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

      {/* Payment Methods Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pie Chart */}
        {stats?.paymentBreakdown && stats.paymentBreakdown.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Payment Methods Distribution</CardTitle>
              <CardDescription>Visual breakdown of payment methods</CardDescription>
            </CardHeader>
            <CardContent>
              <InteractivePieChart
                data={stats.paymentBreakdown.map(p => ({
                  ...p,
                  name: getMethodDisplayName(p.method)
                }))}
                colors={pieColors}
              />
            </CardContent>
          </Card>
        )}

        {/* Detailed Payment Breakdown */}
        {stats?.paymentBreakdown && stats.paymentBreakdown.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Payment Methods Breakdown</CardTitle>
              <CardDescription>Detailed view of all payment methods used today</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {stats.paymentBreakdown.map((payment) => (
                  <div key={payment.method} className="flex items-center justify-between p-4 border rounded-lg">
                    <div className="flex items-center space-x-3">
                      {getPaymentIcon(payment.method)}
                      <div>
                        <p className="font-medium">{getMethodDisplayName(payment.method)}</p>
                        <p className="text-sm text-muted-foreground">{payment.count} transactions</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{formatMoney(Number(payment.amount) || 0)}</p>
                      <p className="text-sm text-muted-foreground">
                        {stats.totalIncome > 0 ? ((payment.amount / stats.totalIncome) * 100).toFixed(1) : 0}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Staff on Duty */}
      <Card>
        <CardHeader>
          <CardTitle>Staff on Duty Today</CardTitle>
          <CardDescription>Workers scheduled for {format(selectedDate, "MMMM d, yyyy")}</CardDescription>
        </CardHeader>
        <CardContent>
          {stats?.workersOnShift && stats.workersOnShift.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {stats.workersOnShift.map((worker) => (
                <div key={worker.id} className="p-4 border rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold">{worker.name}</h3>
                    <Badge variant="secondary">ID: {worker.id}</Badge>
                  </div>
                  
                  <div className="space-y-2 text-sm">
                    {worker.job_position && (
                      <p className="text-muted-foreground">{worker.job_position}</p>
                    )}
                    
                    {worker.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-3 w-3" />
                        <span>{worker.phone}</span>
                      </div>
                    )}
                    
                    {worker.messenger_app && worker.messenger_username && (
                      <div className="flex items-center gap-2">
                        <MessageCircle className="h-3 w-3" />
                        <span>{worker.messenger_app}: {worker.messenger_username}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">
              No staff scheduled for this date
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
