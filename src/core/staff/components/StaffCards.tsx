import { cn } from "@/shared/lib/utils";
import { formatMoney } from "@/shared/lib/money";
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Separator } from "@/shared/ui/separator";
import { Calendar, Mail, MapPin, Phone, User, Eye, Pencil, DollarSign } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { orderStaff, isOwnerStaff } from "@/core/staff/lib/order";
import { Crown } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { StaffProfileDialog } from "@/core/staff/components/StaffProfileDialog";
import { EditStaffDialog } from "@/core/staff/components/EditStaffDialog";

interface StaffMember {
  id: number;
  staff_code?: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  id_number: string | null;
  job_position: string | null;
  skills: string[] | null;
  date_of_employment: string | null;
  address: string | null;
  personality_traits_positive: string[] | null;
  personality_traits_negative: string[] | null;
  ambitions: string | null;
  admin_comments: string | null;
  profile_photo: string | null;
  hourly_rate: number | null;
  daily_rate: number | null;
  monthly_salary: number | null;
  payment_type: string | null;
  created_at: string;
}

interface StaffCardsProps {
  refreshTrigger: number;
}

export function StaffCards({ refreshTrigger }: StaffCardsProps) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const fetchStaff = async () => {
    try {
      const { data, error } = await supabase
        .from('staff')
        .select('*')
        .order('name');

      if (error) throw error;
      setStaff(orderStaff((data as unknown as StaffMember[]) || []));
    } catch (error) {
      console.error('Error fetching staff:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStaff();
  }, [refreshTrigger]);

  // Other screens link here with ?open=<staff id> to show that person's card.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const id = Number(params.get("open"));
    if (!id || !staff.length) return;
    const m = staff.find((x) => x.id === id);
    if (m) setSelectedStaff(m);
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, params]);

  if (loading) {
    return <div className="text-center py-8">Loading staff...</div>;
  }

  if (staff.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">No staff members found. Add your first employee to get started.</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {staff.map((member) => (
          <Card
            key={member.id}
            className={cn("hover:shadow-lg transition-shadow group", isOwnerStaff(member) && "border-accent/70")}
            style={isOwnerStaff(member) ? { boxShadow: "0 0 0 1px hsl(var(--accent) / .5), 0 0 28px -10px hsl(var(--accent))" } : undefined}
          >
            <CardHeader className="pb-4">
              <div className="flex items-center space-x-4">
                <Avatar className="h-14 w-14 ring-2 ring-primary/20 ring-offset-2 ring-offset-background">
                  <AvatarImage src={member.profile_photo || undefined} className="object-cover" />
                  <AvatarFallback className="text-lg font-semibold bg-primary/10 text-primary">
                    {member.name.split(' ').map(n => n[0]).join('')}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <CardTitle className="text-lg truncate flex items-center gap-2">
                    {member.name}
                    {isOwnerStaff(member) && <Crown className="h-4 w-4 shrink-0 text-accent" aria-label="Owner" />}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">{member.job_position || 'No position assigned'}</p>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon"
                  className="opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => setEditingStaff(member)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-2">
                <User className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-mono">№ {member.staff_code || '—'}</span>
              </div>
              
              {member.phone && (
                <div className="flex items-center space-x-2">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">{member.phone}</span>
                </div>
              )}
              
              {member.email && (
                <div className="flex items-center space-x-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm truncate">{member.email}</span>
                </div>
              )}
              
              {member.date_of_employment && (
                <div className="flex items-center space-x-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">Started {new Date(member.date_of_employment).toLocaleDateString()}</span>
                </div>
              )}

              {member.skills && member.skills.length > 0 && (
                <div>
                  <p className="text-sm font-medium mb-2">Skills:</p>
                  <div className="flex flex-wrap gap-1">
                    {member.skills.slice(0, 3).map((skill, index) => (
                      <Badge key={index} variant="secondary" className="text-xs">
                        {skill}
                      </Badge>
                    ))}
                    {member.skills.length > 3 && (
                      <Badge variant="outline" className="text-xs">
                        +{member.skills.length - 3} more
                      </Badge>
                    )}
                  </div>
                </div>
              )}

              {/* Salary Information */}
              <div className="bg-muted/50 rounded-lg p-3">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="h-4 w-4 text-primary" />
                  <span className="text-sm font-medium">Compensation</span>
                </div>
                <div className="grid grid-cols-1 gap-1 text-sm">
                  {member.payment_type === 'hourly' && member.hourly_rate && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Hourly Rate:</span>
                      <span className="font-medium">{formatMoney(Number(member.hourly_rate) || 0)}/hr</span>
                    </div>
                  )}
                  {member.payment_type === 'daily' && member.daily_rate && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Daily Rate:</span>
                      <span className="font-medium">{formatMoney(Number(member.daily_rate) || 0)}/day</span>
                    </div>
                  )}
                  {member.payment_type === 'monthly' && member.monthly_salary && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Monthly Salary:</span>
                      <span className="font-medium">{formatMoney(Number(member.monthly_salary) || 0)}/mo</span>
                    </div>
                  )}
                  {!member.payment_type && (
                    <span className="text-muted-foreground italic">Not configured</span>
                  )}
                </div>
              </div>

              <Separator />
              
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  className="flex-1"
                  onClick={() => setSelectedStaff(member)}
                >
                  <Eye className="h-4 w-4 mr-2" />
                  View
                </Button>
                <Button 
                  variant="default" 
                  className="flex-1"
                  onClick={() => setEditingStaff(member)}
                >
                  <Pencil className="h-4 w-4 mr-2" />
                  Edit
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {selectedStaff && (
        <StaffProfileDialog
          staff={selectedStaff}
          open={!!selectedStaff}
          onOpenChange={() => setSelectedStaff(null)}
          onStaffUpdated={fetchStaff}
        />
      )}

      {editingStaff && (
        <EditStaffDialog
          staff={editingStaff}
          open={!!editingStaff}
          onOpenChange={() => setEditingStaff(null)}
          onSuccess={() => {
            fetchStaff();
            setEditingStaff(null);
          }}
        />
      )}
    </>
  );
}