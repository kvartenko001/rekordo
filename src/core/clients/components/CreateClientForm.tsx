import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { X, Plus } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { toast } from "@/shared/ui/use-toast";
import i18n from "i18next";
import { useTranslation } from "react-i18next";

const clientSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  phone: z.string().optional(),
  email: z.string().email("Invalid email address").optional().or(z.literal("")),
  customerId: z.string().optional(),
  messengerApp: z.string().optional(),
  messengerUsername: z.string().optional(),
  occupation: z.string().optional(),
  workPreferences: z.string().optional(),
  favoriteCoffee: z.string().optional(),
  favoriteWater: z.string().optional(),
  communicationLanguage: z.string().optional(),
  city: z.string().optional(),
  nationality: z.string().optional(),
  dateOfBirth: z.string().optional(),
  gender: z.string().optional(),
  notes: z.string().optional(),
});

type ClientFormData = z.infer<typeof clientSchema>;

/** A client row as stored; passing one switches the form to editing. */
export type ClientRow = Record<string, unknown> & { id: number; name: string };

interface CreateClientFormProps {
  onSuccess: () => void;
  client?: ClientRow;
}

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

export function CreateClientForm({ onSuccess, client }: CreateClientFormProps) {
  const { t } = useTranslation();
  const editing = !!client;
  const [interests, setInterests] = useState<string[]>(arr(client?.interests));
  const [hobbies, setHobbies] = useState<string[]>(arr(client?.hobbies));
  const [tags, setTags] = useState<string[]>(arr(client?.tags));
  const [newInterest, setNewInterest] = useState("");
  const [newHobby, setNewHobby] = useState("");
  const [newTag, setNewTag] = useState("");
  const [loading, setLoading] = useState(false);

  const form = useForm<ClientFormData>({
    resolver: zodResolver(clientSchema),
    defaultValues: client ? {
      name: str(client.name), phone: str(client.phone), email: str(client.email), customerId: str(client.customer_id),
      messengerApp: str(client.messenger_app), messengerUsername: str(client.messenger_username), occupation: str(client.occupation),
      workPreferences: str(client.work_preferences), favoriteCoffee: str(client.favorite_coffee), favoriteWater: str(client.favorite_water),
      communicationLanguage: str(client.communication_language) || "English", city: str(client.city), nationality: str(client.nationality),
      dateOfBirth: str(client.date_of_birth).slice(0, 10), gender: str(client.gender), notes: str(client.special_notes ?? client.notes),
    } : {
      communicationLanguage: "English",
    },
  });

  const addInterest = () => {
    if (newInterest.trim() && !interests.includes(newInterest.trim())) {
      setInterests([...interests, newInterest.trim()]);
      setNewInterest("");
    }
  };

  const removeInterest = (interest: string) => {
    setInterests(interests.filter(i => i !== interest));
  };

  const addHobby = () => {
    if (newHobby.trim() && !hobbies.includes(newHobby.trim())) {
      setHobbies([...hobbies, newHobby.trim()]);
      setNewHobby("");
    }
  };

  const removeHobby = (hobby: string) => {
    setHobbies(hobbies.filter(h => h !== hobby));
  };

  const addTag = () => {
    if (newTag.trim() && !tags.includes(newTag.trim())) {
      setTags([...tags, newTag.trim()]);
      setNewTag("");
    }
  };

  const removeTag = (tag: string) => {
    setTags(tags.filter(t => t !== tag));
  };

  const onSubmit = async (data: ClientFormData) => {
    try {
      setLoading(true);

      // Generate customer ID if not provided
      let customerId = data.customerId;
      if (!customerId && !editing) {
        // Get the next available customer ID
        const { count } = await supabase
          .from('clients')
          .select('*', { count: 'exact', head: true });
        
        customerId = `CUST${String((count || 0) + 1).padStart(4, '0')}`;
      }

      const clientData = {
        name: data.name.trim(),
        phone: data.phone?.trim() || null,
        email: data.email || null,
        // empty IDs must stay NULL: the column is unique per studio
        customer_id: customerId?.trim() || null,
        messenger_app: data.messengerApp || null,
        messenger_username: data.messengerUsername || null,
        occupation: data.occupation || null,
        work_preferences: data.workPreferences || null,
        favorite_coffee: data.favoriteCoffee || null,
        favorite_water: data.favoriteWater || null,
        communication_language: data.communicationLanguage || 'English',
        city: data.city || null,
        nationality: data.nationality || null,
        date_of_birth: data.dateOfBirth ? data.dateOfBirth.slice(0, 10) : null,
        gender: data.gender || null,
        special_notes: data.notes || null,
        interests: interests.length > 0 ? interests : [],
        hobbies: hobbies.length > 0 ? hobbies : [],
        tags: tags.length > 0 ? tags : [],
      };

      const { error } = editing
        ? await supabase.from('clients').update(clientData as any).eq('id', client!.id)
        : await supabase.from('clients').insert(clientData as any);

      if (error) throw error;

      toast({ title: editing ? i18n.t("cl.saved") : i18n.t("cl.created"), description: data.name });

      onSuccess();
    } catch (error) {
      console.error('Error creating client:', error);
      toast({
        title: editing ? i18n.t("cl.saveFailed") : i18n.t("cl.createFailed"),
        description: (error as { message?: string })?.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit, (errs) => {
        const first = Object.entries(errs)[0];
        toast({ title: t("sf.checkField"), description: first ? String((first[1] as { message?: string })?.message ?? first[0]) : undefined, variant: "destructive" });
      })} className="space-y-6">
        {/* Basic Information */}
        <Card>
          <CardHeader>
            <CardTitle>{t("cf.basic")}</CardTitle>
            <CardDescription>{t("cf.basicHint")}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.name")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.namePh")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="customerId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.customerId")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.customerIdPh")} {...field} />
                  </FormControl>
                  <FormDescription>Leave empty to auto-generate</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.phone")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.phonePh")} {...field} />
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
                  <FormLabel>{t("cf.email")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.emailPh")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="dateOfBirth"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.dob")}</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="gender"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.gender")}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t("cf.genderPh")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="male">{t("cf.male")}</SelectItem>
                      <SelectItem value="female">{t("cf.female")}</SelectItem>
                      <SelectItem value="other">{t("cf.other")}</SelectItem>
                      <SelectItem value="prefer_not_to_say">{t("cf.noSay")}</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Contact & Communication */}
        <Card>
          <CardHeader>
            <CardTitle>{t("cf.contact")}</CardTitle>
            <CardDescription>{t("cf.contactHint")}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="messengerApp"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.messenger")}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t("cf.messengerPh")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="WhatsApp">WhatsApp</SelectItem>
                      <SelectItem value="Instagram">Instagram</SelectItem>
                      <SelectItem value="Telegram">Telegram</SelectItem>
                      <SelectItem value="Signal">Signal</SelectItem>
                      <SelectItem value="Facebook Messenger">Facebook Messenger</SelectItem>
                      <SelectItem value="iMessage">iMessage</SelectItem>
                      <SelectItem value="WeChat">WeChat</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="messengerUsername"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.handle")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.handlePh")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="communicationLanguage"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.lang")}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t("cf.langPh")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="English">English</SelectItem>
                      <SelectItem value="Spanish">Español</SelectItem>
                      <SelectItem value="French">Français</SelectItem>
                      <SelectItem value="German">Deutsch</SelectItem>
                      <SelectItem value="Italian">Italiano</SelectItem>
                      <SelectItem value="Portuguese">Português</SelectItem>
                      <SelectItem value="Russian">Русский</SelectItem>
                      <SelectItem value="Ukrainian">Українська</SelectItem>
                      <SelectItem value="Chinese">中文</SelectItem>
                      <SelectItem value="Japanese">日本語</SelectItem>
                      <SelectItem value="Arabic">العربية</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="city"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.city")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.cityPh")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="nationality"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.nationality")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.nationalityPh")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Professional Information */}
        <Card>
          <CardHeader>
            <CardTitle>{t("cf.work")}</CardTitle>
            <CardDescription>{t("cf.workHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="occupation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.occupation")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.occupationPh")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="workPreferences"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.workPrefs")}</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder={t("cf.workPrefsPh")}
                      className="resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Personal Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>{t("cf.personal")}</CardTitle>
            <CardDescription>Client's likes and preferences for personalized service</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="favoriteCoffee"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.coffee")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.coffeePh")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="favoriteWater"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.water")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("cf.waterPh")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Interests & Hobbies */}
        <Card>
          <CardHeader>
            <CardTitle>{t("cf.interests")}</CardTitle>
            <CardDescription>{t("cf.interestsHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Interests */}
            <div>
              <label className="text-sm font-medium mb-2 block">{t("cf.interestsLabel")}</label>
              <div className="flex space-x-2 mb-2">
                <Input
                  placeholder={t("cf.interestPh")}
                  value={newInterest}
                  onChange={(e) => setNewInterest(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addInterest())}
                />
                <Button type="button" onClick={addInterest} size="sm">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {interests.map((interest, index) => (
                  <Badge key={index} variant="outline" className="flex items-center space-x-1">
                    <span>{interest}</span>
                    <button
                      type="button"
                      onClick={() => removeInterest(interest)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            {/* Hobbies */}
            <div>
              <label className="text-sm font-medium mb-2 block">{t("cf.hobbies")}</label>
              <div className="flex space-x-2 mb-2">
                <Input
                  placeholder={t("cf.hobbyPh")}
                  value={newHobby}
                  onChange={(e) => setNewHobby(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addHobby())}
                />
                <Button type="button" onClick={addHobby} size="sm">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {hobbies.map((hobby, index) => (
                  <Badge key={index} variant="secondary" className="flex items-center space-x-1">
                    <span>{hobby}</span>
                    <button
                      type="button"
                      onClick={() => removeHobby(hobby)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            {/* Tags */}
            <div>
              <label className="text-sm font-medium mb-2 block">{t("cf.tags")}</label>
              <div className="flex space-x-2 mb-2">
                <Input
                  placeholder={t("cf.tagPh")}
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                />
                <Button type="button" onClick={addTag} size="sm">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {tags.map((tag, index) => (
                  <Badge key={index} variant="default" className="flex items-center space-x-1">
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Notes */}
        <Card>
          <CardHeader>
            <CardTitle>{t("cf.notesTitle")}</CardTitle>
            <CardDescription>{t("cf.notesHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("cf.notes")}</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder={t("cf.notesPh")}
                      className="resize-none min-h-20"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Submit Buttons */}
        <div className="flex justify-end space-x-4">
          <Button type="button" variant="outline" onClick={() => form.reset()}>
            Reset Form
          </Button>
          <Button type="submit" disabled={loading} className="bg-accent text-accent-foreground hover:bg-accent/90">
            {loading ? t("common.loading") : editing ? t("common.save") : t("cl.create")}
          </Button>
        </div>
      </form>
    </Form>
  );
}