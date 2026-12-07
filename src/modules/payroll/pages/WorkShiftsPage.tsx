import { Link } from "react-router-dom";
import { MonitorSmartphone } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Calendar, Clock, Users } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { CreateShiftForm } from "@/modules/payroll/components/shifts/CreateShiftForm";
import { ShiftsList } from "@/modules/payroll/components/shifts/ShiftsList";

export default function WorkShiftsPage() {
  const { t } = useTranslation();
  const [isCreateFormOpen, setIsCreateFormOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  const handleShiftCreated = () => {
    setRefreshTrigger(prev => prev + 1);
    setIsCreateFormOpen(false);
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex items-start gap-3">
          <Clock className="h-6 w-6 sm:h-8 sm:w-8 text-primary flex-shrink-0 mt-1" />
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t("pages.shifts.title")}</h1>
            <p className="text-sm sm:text-base text-muted-foreground">{t("pages.shifts.subtitle")}</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <Button asChild variant="outline" size="sm" className="gap-2 w-fit">
            <Link to="/kiosk"><MonitorSmartphone className="h-4 w-4" />{t("kiosk.open")}</Link>
          </Button>
          <Badge variant="outline" className="text-xs sm:text-sm w-fit">
            {new Date(selectedDate).toLocaleDateString('en-US', { 
              weekday: 'short',
              year: 'numeric', 
              month: 'short', 
              day: 'numeric' 
            })}
          </Badge>
          <Button onClick={() => setIsCreateFormOpen(true)} className="w-full sm:w-auto">
            <Users className="h-4 w-4 mr-2" />
            Create Shift
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">Today's Shifts</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold">5</div>
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              Active now
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">This Week</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold">28</div>
            <div className="text-xs text-muted-foreground">Total shifts</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">Attendance Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold">92%</div>
            <div className="text-xs text-muted-foreground">This month</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">Active Staff</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold">8</div>
            <div className="text-xs text-muted-foreground">Currently working</div>
          </CardContent>
        </Card>
      </div>

      <ShiftsList 
        refreshTrigger={refreshTrigger} 
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
      />

      <CreateShiftForm 
        open={isCreateFormOpen}
        onOpenChange={setIsCreateFormOpen}
        onSuccess={handleShiftCreated}
        defaultDate={selectedDate}
      />
    </div>
  );
}