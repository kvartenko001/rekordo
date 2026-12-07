import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Calendar, Car, Users, DollarSign, TrendingUp, Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/shared/api/supabase/client";

interface DashboardStats {
  totalClients: number;
  totalVehicles: number;
  todayAppointments: number;
  monthlyRevenue: number;
  pendingPayments: number;
  completedToday: number;
}

export default function Dashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats>({
    totalClients: 0,
    totalVehicles: 0,
    todayAppointments: 0,
    monthlyRevenue: 0,
    pendingPayments: 0,
    completedToday: 0,
  });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        // Get total clients
        const { count: clientsCount } = await supabase
          .from('clients')
          .select('*', { count: 'exact', head: true });

        // Get total vehicles
        const { count: vehiclesCount } = await supabase
          .from('vehicles')
          .select('*', { count: 'exact', head: true });

        // Get today's appointments
        const today = new Date().toISOString().split('T')[0];
        const { count: todayAppointments } = await supabase
          .from('appointments')
          .select('*', { count: 'exact', head: true })
          .gte('start_time', `${today}T00:00:00`)
          .lt('start_time', `${today}T23:59:59`);

        // Get completed appointments today
        const { count: completedToday } = await supabase
          .from('appointments')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'completed')
          .gte('start_time', `${today}T00:00:00`)
          .lt('start_time', `${today}T23:59:59`);

        // Get monthly revenue (current month)
        const firstDayOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
        const { data: paymentsData } = await supabase
          .from('payments')
          .select('amount')
          .gte('paid_at', firstDayOfMonth);

        const monthlyRevenue = paymentsData?.reduce((sum, payment) => sum + Number(payment.amount), 0) || 0;

        setStats({
          totalClients: clientsCount || 0,
          totalVehicles: vehiclesCount || 0,
          todayAppointments: todayAppointments || 0,
          monthlyRevenue,
          pendingPayments: 0,
          completedToday: completedToday || 0,
        });
      } catch (error) {
        console.error('Error fetching dashboard stats:', error);
      }
    };

    fetchStats();
  }, []);

  const statCards = [
    {
      title: "Total Clients",
      value: stats.totalClients,
      description: "Active customers",
      icon: Users,
      color: "text-accent",
    },
    {
      title: "Vehicles",
      value: stats.totalVehicles,
      description: "Registered vehicles",
      icon: Car,
      color: "text-accent",
    },
    {
      title: "Today's Appointments",
      value: stats.todayAppointments,
      description: "Scheduled for today",
      icon: Calendar,
      color: "text-accent",
    },
    {
      title: "Completed Today",
      value: stats.completedToday,
      description: "Finished services",
      icon: Clock,
      color: "text-success",
    },
    {
      title: "Monthly Revenue",
      value: `$${stats.monthlyRevenue.toFixed(2)}`,
      description: "This month's earnings",
      icon: DollarSign,
      color: "text-accent",
    },
    {
      title: "Pending Payments",
      value: stats.pendingPayments,
      description: "Awaiting payment",
      icon: TrendingUp,
      color: "text-warning",
    },
  ];

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl md:text-3xl font-bold text-foreground">{t("pages.dashboard.title")}</h1>
        <p className="text-sm md:text-base text-muted-foreground">{t("pages.dashboard.subtitle")}</p>
      </div>

      {/* Stats Grid - 2 cols on mobile, 3 on desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6">
        {statCards.map((stat, index) => (
          <Card key={index} className="relative overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1 md:pb-2 p-3 md:p-6">
              <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground truncate pr-2">
                {stat.title}
              </CardTitle>
              <stat.icon className={`h-3 w-3 md:h-4 md:w-4 ${stat.color} flex-shrink-0`} />
            </CardHeader>
            <CardContent className="p-3 pt-0 md:p-6 md:pt-0">
              <div className="text-lg md:text-2xl font-bold text-foreground truncate">{stat.value}</div>
              <p className="text-xs text-muted-foreground hidden sm:block">
                {stat.description}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Activity and Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        <Card>
          <CardHeader className="p-4 md:p-6 pb-2 md:pb-4">
            <CardTitle className="text-base md:text-lg text-foreground">Recent Activity</CardTitle>
            <CardDescription className="text-xs md:text-sm">Latest appointments and updates</CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
            <div className="space-y-3">
              <div className="flex items-center justify-between p-2 md:p-3 bg-muted rounded-lg">
                <div className="min-w-0 flex-1">
                  <p className="text-xs md:text-sm font-medium text-foreground truncate">John Smith - Toyota Camry</p>
                  <p className="text-xs text-muted-foreground">Full Detail - Completed</p>
                </div>
                <span className="text-xs text-accent font-medium ml-2">$150</span>
              </div>
              <div className="flex items-center justify-between p-2 md:p-3 bg-muted rounded-lg">
                <div className="min-w-0 flex-1">
                  <p className="text-xs md:text-sm font-medium text-foreground truncate">Sarah Johnson - BMW X5</p>
                  <p className="text-xs text-muted-foreground">Interior Cleaning - Scheduled</p>
                </div>
                <span className="text-xs text-warning font-medium ml-2">Pending</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 md:p-6 pb-2 md:pb-4">
            <CardTitle className="text-base md:text-lg text-foreground">Quick Actions</CardTitle>
            <CardDescription className="text-xs md:text-sm">Common tasks and shortcuts</CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
            <div className="grid grid-cols-2 gap-2 md:gap-3">
              <button 
                onClick={() => navigate('/calendar')}
                className="p-3 text-left bg-accent text-accent-foreground rounded-lg hover:bg-accent/90 transition-colors"
              >
                <Calendar className="h-4 w-4 md:h-5 md:w-5 mb-1 md:mb-2" />
                <p className="text-xs md:text-sm font-medium">New Appointment</p>
              </button>
              <button 
                onClick={() => navigate('/clients')}
                className="p-3 text-left bg-muted text-foreground rounded-lg hover:bg-muted/80 transition-colors"
              >
                <Users className="h-4 w-4 md:h-5 md:w-5 mb-1 md:mb-2" />
                <p className="text-xs md:text-sm font-medium">Add Client</p>
              </button>
              <button 
                onClick={() => navigate('/vehicles')}
                className="p-3 text-left bg-muted text-foreground rounded-lg hover:bg-muted/80 transition-colors"
              >
                <Car className="h-4 w-4 md:h-5 md:w-5 mb-1 md:mb-2" />
                <p className="text-xs md:text-sm font-medium">Register Vehicle</p>
              </button>
              <button 
                onClick={() => navigate('/payments')}
                className="p-3 text-left bg-muted text-foreground rounded-lg hover:bg-muted/80 transition-colors"
              >
                <DollarSign className="h-4 w-4 md:h-5 md:w-5 mb-1 md:mb-2" />
                <p className="text-xs md:text-sm font-medium">Process Payment</p>
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
