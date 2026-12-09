import { currentLocaleTag } from "@/shared/lib/money";
import { useTranslation } from "react-i18next";
import { useState } from "react";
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
  phone: z.string().min(1, "Phone is required"),
  role: z.string().min(1, "Role is required"),
  id_number: z.string().min(1, "ID number is required"),
  job_position: z.string().min(1, "Job position is required"),
  date_of_employment: z.date({
    required_error: "Employment date is required",
  }),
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

interface CreateStaffFormProps {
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

export function CreateStaffForm({ open, onOpenChange, onSuccess }: CreateStaffFormProps) {
  const { t } = useTranslation();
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
      const { error } = await supabase.from('staff').insert({
        name: data.name,
        email: data.email || null,
        phone: data.phone,
        role: (data.role || "staff").toLowerCase() as any,
        id_number: data.id_number,
        job_position: data.job_position,
        skills: selectedSkills.length > 0 ? selectedSkills : null,
        date_of_employment: data.date_of_employment.toISOString().split('T')[0],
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
      });

      if (error) throw error;

      toast({
        title: t("sf.saved"),
        description: undefined,
      });

      form.reset();
      setSelectedSkills([]);
      setPositiveTraits([]);
      setNegativeTraits([]);
      setProfilePhoto(null);
      onSuccess();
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
          <DialogTitle>{t("sf.addTitle")}</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Profile Photo Upload */}
            <div className="flex justify-center py-4">
              <StaffPhotoUpload
                currentPhoto={profilePhoto}
                staffName={form.watch('name') || 'New Employee'}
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
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="job_position"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("staffList.position")}</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t("sf.positionPh")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {jobPositions.map((position) => (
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
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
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
                {isSubmitting ? t("sf.creating") : t("sf.create")}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}