import { useTranslation } from "react-i18next";
import { currentLocaleTag } from "@/shared/lib/money";
import { payTermsLabel, usePayTerms, type PayStaff } from "@/modules/payroll/lib/pay";
import { useState, useEffect } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Eye, Edit } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { orderStaff, isOwnerStaff } from "@/core/staff/lib/order";
import { Crown } from "lucide-react";
import { StaffProfileDialog } from "@/core/staff/components/StaffProfileDialog";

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
  created_at: string;
}

interface StaffTableProps {
  refreshTrigger: number;
}

export function StaffTable({ refreshTrigger }: StaffTableProps) {
  const { t } = useTranslation();
  const terms = usePayTerms();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);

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

  if (loading) {
    return <div className="text-center py-8 text-muted-foreground">{t("common.loading")}</div>;
  }

  if (staff.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">{t("staffList.empty")}</p>
      </div>
    );
  }

  return (
    <>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("staffList.name")}</TableHead>
              <TableHead>№</TableHead>
              <TableHead>{t("staffList.position")}</TableHead>
              <TableHead>{t("staffList.contact")}</TableHead>
              <TableHead>{t("nav.salary")}</TableHead>
              <TableHead>{t("staffCard.since")}</TableHead>
              <TableHead>{t("staffCard.skills")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {staff.map((member) => (
              <TableRow key={member.id} className="cursor-pointer" onClick={() => setSelectedStaff(member)}>
                <TableCell className="font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    {member.name}
                    {isOwnerStaff(member) && <Crown className="h-3.5 w-3.5 text-accent" aria-label={t("role.owner")} />}
                  </span>
                </TableCell>
                <TableCell className="font-mono">{member.staff_code || '—'}</TableCell>
                <TableCell>
                  <Badge variant="outline">{member.job_position || '—'}</Badge>
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    {member.phone && <div className="text-sm">{member.phone}</div>}
                    {member.email && <div className="text-sm text-muted-foreground">{member.email}</div>}
                  </div>
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap">{payTermsLabel(member as PayStaff, terms, t)}</TableCell>
                <TableCell>
                  {member.date_of_employment
                    ? new Date(member.date_of_employment).toLocaleDateString(currentLocaleTag())
                    : '—'
                  }
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {member.skills?.slice(0, 2).map((skill, index) => (
                      <Badge key={index} variant="secondary" className="text-xs">
                        {skill}
                      </Badge>
                    ))}
                    {member.skills && member.skills.length > 2 && (
                      <Badge variant="outline" className="text-xs">
                        +{member.skills.length - 2}
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedStaff(member)}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {selectedStaff && (
        <StaffProfileDialog
          staff={selectedStaff}
          open={!!selectedStaff}
          onOpenChange={() => setSelectedStaff(null)}
          onStaffUpdated={fetchStaff}
        />
      )}
    </>
  );
}