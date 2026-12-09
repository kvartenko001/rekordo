import { usePayTerms } from "@/modules/payroll/lib/pay";
import { useSaveOrgSection } from "@/shared/api/orgSettings";
import { currentLocaleTag } from "@/shared/lib/money";
import { useTranslation } from "react-i18next";
import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Calendar } from "@/shared/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/ui/popover";
import { CalendarIcon, X } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/shared/lib/utils";
import { supabase } from "@/shared/api/supabase/client";
import { useToast } from "@/shared/hooks/use-toast";
import { StaffPhotoUpload } from "@/core/staff/components/StaffPhotoUpload";

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  phone: z.string().optional(),
  role: z.string().optional(),
  id_number: z.string().optional().default(""),
  staff_code: z.string().regex(/^\d{1,6}$/, "Digits only").optional().or(z.literal("")),
  job_position: z.string().optional(),
  date_of_employment: z.date().optional(),
  date_of_birth: z.string().optional(),
  address: z.string().optional(),
  ambitions: z.string().optional(),
  admin_comments: z.string().optional(),
  payment_type: z.string().optional(),
  hourly_rate: z.string().optional(),
  daily_rate: z.string().optional(),
  monthly_salary: z.string().optional(),
});

type FormData = z.infer<typeof formSchema>;

interface StaffMember {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  id_number: string | null;
  staff_code?: string | null;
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
}

interface EditStaffDialogProps {
  staff: StaffMember;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const jobPositions = [
  "Detailer",
  "Car Washer", 
  "Manager",
  "Technician",
  "Receptionist",
  "Owner"
];

const availableSkills = [
  "Polishing",
  "Ceramic Coating",
  "Interior Cleaning",
  "PDR (Paintless Dent Repair)",
  "Paint Correction",
  "Window Tinting",
  "Waxing",
  "Steam Cleaning",
  "Leather Treatment",
  "Headlight Restoration"
];

const userRoles = ["owner", "manager", "staff"];

export function EditStaffDialog({ staff, open, onOpenChange, onSuccess }: EditStaffDialogProps) {
  const { t } = useTranslation();
  const payTerms = usePayTerms();
  const saveTerms = useSaveOrgSection();
  const [percent, setPercent] = useState("");
  useEffect(() => {
    if (open) { const v = payTerms[String(staff.id)]?.percent; setPercent(v ? String(v) : ""); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, staff.id]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [positiveTraits, setPositiveTraits] = useState<string[]>([]);
  const [negativeTraits, setNegativeTraits] = useState<string[]>([]);
  const [currentSkill, setCurrentSkill] = useState("");
  const [currentPositiveTrait, setCurrentPositiveTrait] = useState("");
  const [currentNegativeTrait, setCurrentNegativeTrait] = useState("");
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const { toast } = useToast();

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      role: "",
      id_number: "",
      staff_code: "",
      job_position: "",
      address: "",
      ambitions: "",
      admin_comments: "",
      payment_type: "hourly",
      hourly_rate: "",
      daily_rate: "",
      monthly_salary: "",
    },
  });

  // Initialize form with staff data
  useEffect(() => {
    if (staff && open) {
      form.reset({
        name: staff.name || "",
        email: staff.email || "",
        phone: staff.phone || "",
        role: (staff.role || "").toLowerCase(),
        id_number: staff.id_number || "",
        staff_code: staff.staff_code || "",
        job_position: staff.job_position || "",
        date_of_employment: staff.date_of_employment ? new Date(staff.date_of_employment) : undefined,
        date_of_birth: (staff as { date_of_birth?: string | null }).date_of_birth || "",
        address: staff.address || "",
        ambitions: staff.ambitions || "",
        admin_comments: staff.admin_comments || "",
        payment_type: staff.payment_type || "hourly",
        hourly_rate: staff.hourly_rate?.toString() || "",
        daily_rate: staff.daily_rate?.toString() || "",
        monthly_salary: staff.monthly_salary?.toString() || "",
      });
      setSelectedSkills(staff.skills || []);
      setPositiveTraits(staff.personality_traits_positive || []);
      setNegativeTraits(staff.personality_traits_negative || []);
      setProfilePhoto(staff.profile_photo);
    }
  }, [staff, open, form]);

  const addSkill = () => {
    if (currentSkill && !selectedSkills.includes(currentSkill)) {
      setSelectedSkills([...selectedSkills, currentSkill]);
      setCurrentSkill("");
    }
  };

  const removeSkill = (skill: string) => {
    setSelectedSkills(selectedSkills.filter(s => s !== skill));
  };

  const addPositiveTrait = () => {
    if (currentPositiveTrait && !positiveTraits.includes(currentPositiveTrait)) {
      setPositiveTraits([...positiveTraits, currentPositiveTrait]);
      setCurrentPositiveTrait("");
    }
  };

  const removePositiveTrait = (trait: string) => {
    setPositiveTraits(positiveTraits.filter(t => t !== trait));
  };

  const addNegativeTrait = () => {
    if (currentNegativeTrait && !negativeTraits.includes(currentNegativeTrait)) {
      setNegativeTraits([...negativeTraits, currentNegativeTrait]);
      setCurrentNegativeTrait("");
    }
  };

  const removeNegativeTrait = (trait: string) => {
    setNegativeTraits(negativeTraits.filter(t => t !== trait));
  };

  const onSubmit = async (data: FormData) => {
    setIsSubmitting(true);
    try {
      const { error } = await supabase
        .from('staff')
        .update({
          name: data.name,
          email: data.email || null,
          phone: data.phone?.trim() || null,
          role: (data.role || staff.role || "staff").toLowerCase() as never,
          id_number: data.id_number,
          staff_code: data.staff_code ? data.staff_code.padStart(4, "0") : undefined,
          job_position: data.job_position?.trim() || null,
          skills: selectedSkills.length > 0 ? selectedSkills : null,
          date_of_employment: data.date_of_employment ? format(data.date_of_employment, "yyyy-MM-dd") : null,
          date_of_birth: data.date_of_birth || null,
          address: data.address || null,
          personality_traits_positive: positiveTraits.length > 0 ? positiveTraits : null,
          personality_traits_negative: negativeTraits.length > 0 ? negativeTraits : null,
          ambitions: data.ambitions || null,
          admin_comments: data.admin_comments || null,
          profile_photo: profilePhoto,
          payment_type: data.payment_type || 'hourly',
          hourly_rate: data.hourly_rate ? parseFloat(data.hourly_rate) : null,
          daily_rate: data.daily_rate ? parseFloat(data.daily_rate) : null,
          monthly_salary: data.monthly_salary ? parseFloat(data.monthly_salary) : null,
        })
        .eq('id', staff.id);

      if (error) throw error;
      const pct = Math.max(0, Math.min(100, Number(percent.replace(",", ".")) || 0));
      if (pct !== Number(payTerms[String(staff.id)]?.percent ?? 0)) {
        await saveTerms.mutateAsync({ key: "pay_terms", value: { [String(staff.id)]: { percent: pct } } });
      }

      toast({
        title: t("sf.saved"),
        description: undefined,
      });

      onSuccess();
      onOpenChange(false);
    } catch (error: any) {
      toast({
        title: t("pay.saveFailed"),
        description: error.message || t("pay.saveFailed"),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("sf.editTitle")}</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, (errs) => {
            const first = Object.entries(errs)[0];
            toast({ title: t("sf.checkField"), description: first ? `${first[0]}: ${String((first[1] as { message?: string })?.message ?? "")}` : undefined, variant: "destructive" });
          })} className="space-y-6">
            {/* Profile Photo Upload */}
            <div className="flex justify-center py-4">
              <StaffPhotoUpload
                currentPhoto={profilePhoto}
                staffName={form.watch('name') || staff.name}
                onPhotoChange={setProfilePhoto}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("sf.fullName")}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="id_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("staffCard.idDocument")}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="staff_code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>№ (0001)</FormLabel>
                    <FormControl>
                      <Input {...field} inputMode="numeric" className="font-mono" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="job_position"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("staffList.position")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t("sf.positionPh")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(field.value && !jobPositions.includes(field.value) ? [field.value, ...jobPositions] : jobPositions).map((position) => (
                          <SelectItem key={position} value={position}>
                            {t(`pos.${position}`, { defaultValue: position })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("sf.role")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t("sf.rolePh")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {userRoles.map((role) => (
                          <SelectItem key={role} value={role}>
                            {t(`role.${role}`, { defaultValue: role })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("staffCard.phone")}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("sf.email")}</FormLabel>
                    <FormControl>
                      <Input {...field} type="email" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="date_of_employment"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>{t("staffCard.since")}</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full pl-3 text-left font-normal",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          {field.value ? (
                            field.value.toLocaleDateString(currentLocaleTag(), { day: "numeric", month: "long", year: "numeric" })
                          ) : (
                            <span>{t("sf.pickDate")}</span>
                          )}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        disabled={(date) => date > new Date()}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="date_of_birth"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("sf.birthday")}</FormLabel>
                  <FormControl><Input type="date" max={new Date().toISOString().slice(0, 10)} {...field} value={field.value ?? ""} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("sf.address")}</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Compensation Section */}
            <div className="space-y-4 p-4 bg-muted/30 rounded-lg border">
              <h3 className="text-sm font-semibold">{t("nav.salary")}</h3>
              
              <FormField
                control={form.control}
                name="payment_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("sf.payType")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t("sf.payType")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        
                        <SelectItem value="hourly">{t("pay.type.hourly")}</SelectItem>
                        <SelectItem value="daily">{t("pay.type.daily")}</SelectItem>
                        <SelectItem value="monthly">{t("pay.type.monthly")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {form.watch('payment_type') === 'hourly' && (
                <FormField
                  control={form.control}
                  name="hourly_rate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("pay.type.hourly")}</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" step="0.01" placeholder="25.00" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {form.watch('payment_type') === 'daily' && (
                <FormField
                  control={form.control}
                  name="daily_rate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("pay.type.daily")}</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" step="0.01" placeholder="200.00" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {form.watch('payment_type') === 'monthly' && (
                <FormField
                  control={form.control}
                  name="monthly_salary"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("pay.type.monthly")}</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" step="0.01" placeholder="5000.00" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <div className="space-y-2">
                <FormLabel>{t("pay.percentTitle")}</FormLabel>
                <div className="flex items-center gap-2">
                  <Input value={percent} onChange={(e) => setPercent(e.target.value)} inputMode="decimal" placeholder="0" className="w-24 font-mono" />
                  <span className="text-sm text-muted-foreground">{t("pay.percentHint")}</span>
                </div>
              </div>
            </div>

            {/* Skills Section */}
            <div className="space-y-3">
              <FormLabel>{t("staffCard.skills")}</FormLabel>
              <div className="flex gap-2">
                <Select value={currentSkill} onValueChange={setCurrentSkill}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder={t("sf.skillPh")} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableSkills.filter(skill => !selectedSkills.includes(skill)).map((skill) => (
                      <SelectItem key={skill} value={skill}>
                        {skill}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="button" onClick={addSkill} disabled={!currentSkill}>
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedSkills.map((skill) => (
                  <Badge key={skill} variant="secondary" className="cursor-pointer">
                    {skill}
                    <X className="h-3 w-3 ml-1" onClick={() => removeSkill(skill)} />
                  </Badge>
                ))}
              </div>
            </div>

            {/* Personality Traits - Positive */}
            <div className="space-y-3">
              <FormLabel>{t("staffCard.strengths")}</FormLabel>
              <div className="flex gap-2">
                <Input
                  value={currentPositiveTrait}
                  onChange={(e) => setCurrentPositiveTrait(e.target.value)}
                  placeholder={t("sf.traitPh")}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addPositiveTrait())}
                />
                <Button type="button" onClick={addPositiveTrait} disabled={!currentPositiveTrait}>
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {positiveTraits.map((trait) => (
                  <Badge key={trait} variant="default" className="cursor-pointer">
                    {trait}
                    <X className="h-3 w-3 ml-1" onClick={() => removePositiveTrait(trait)} />
                  </Badge>
                ))}
              </div>
            </div>

            {/* Personality Traits - Negative */}
            <div className="space-y-3">
              <FormLabel>{t("staffCard.toImprove")}</FormLabel>
              <div className="flex gap-2">
                <Input
                  value={currentNegativeTrait}
                  onChange={(e) => setCurrentNegativeTrait(e.target.value)}
                  placeholder={t("sf.improvePh")}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addNegativeTrait())}
                />
                <Button type="button" onClick={addNegativeTrait} disabled={!currentNegativeTrait}>
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {negativeTraits.map((trait) => (
                  <Badge key={trait} variant="destructive" className="cursor-pointer">
                    {trait}
                    <X className="h-3 w-3 ml-1" onClick={() => removeNegativeTrait(trait)} />
                  </Badge>
                ))}
              </div>
            </div>

            <FormField
              control={form.control}
              name="ambitions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("sf.ambitions")}</FormLabel>
                  <FormControl>
                    <Textarea {...field} placeholder={t("sf.ambitionsPh")} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="admin_comments"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("sf.adminComments")}</FormLabel>
                  <FormControl>
                    <Textarea {...field} placeholder={t("sf.notesPh")} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end space-x-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t("sf.saving") : t("sf.save")}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
