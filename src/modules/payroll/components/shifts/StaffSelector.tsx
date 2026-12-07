import { useState, useEffect } from "react";
import { supabase } from "@/shared/api/supabase/client";
import { Checkbox } from "@/shared/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { Card, CardContent } from "@/shared/ui/card";

interface Staff {
  id: number;
  name: string;
  position: string | null;
}

interface StaffSelectorProps {
  selectedStaff: number[];
  onStaffChange: (staffIds: number[]) => void;
}

export function StaffSelector({ selectedStaff, onStaffChange }: StaffSelectorProps) {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStaff();
  }, []);

  const fetchStaff = async () => {
    try {
      const { data, error } = await supabase
        .from('staff')
        .select('id, name, position')
        .order('name');

      if (error) throw error;
      setStaff(data || []);
    } catch (error) {
      console.error('Error fetching staff:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStaffToggle = (staffId: number) => {
    if (selectedStaff.includes(staffId)) {
      onStaffChange(selectedStaff.filter(id => id !== staffId));
    } else {
      onStaffChange([...selectedStaff, staffId]);
    }
  };

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading staff...</div>;
  }

  return (
    <div className="space-y-2 max-h-40 overflow-y-auto">
      {staff.map((member) => (
        <Card key={member.id} className="p-2">
          <CardContent className="p-0">
            <div className="flex items-center space-x-3">
              <Checkbox
                checked={selectedStaff.includes(member.id)}
                onCheckedChange={() => handleStaffToggle(member.id)}
              />
              <Avatar className="h-8 w-8">
                <AvatarFallback>{member.name.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-foreground truncate">
                  {member.name}
                </div>
                {member.position && (
                  <div className="text-xs text-muted-foreground">
                    {member.position}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}