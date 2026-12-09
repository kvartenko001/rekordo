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

const clientSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  phone: z.string().min(10, "Phone number must be at least 10 characters"),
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
      dateOfBirth: str(client.date_of_birth), gender: str(client.gender), notes: str(client.notes),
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
        name: data.name,
        phone: data.phone,
        email: data.email || null,
        customer_id: customerId,
        messenger_app: data.messengerApp || null,
        messenger_username: data.messengerUsername || null,
        occupation: data.occupation || null,
        work_preferences: data.workPreferences || null,
        favorite_coffee: data.favoriteCoffee || null,
        favorite_water: data.favoriteWater || null,
        communication_language: data.communicationLanguage || 'English',
        city: data.city || null,
        nationality: data.nationality || null,
        date_of_birth: data.dateOfBirth ? new Date(data.dateOfBirth).toISOString().split('T')[0] : null,
        gender: data.gender || null,
        notes: data.notes || null,
        interests: interests.length > 0 ? interests : [],
        hobbies: hobbies.length > 0 ? hobbies : [],
        tags: tags.length > 0 ? tags : [],
      };

      const { error } = editing
        ? await supabase.from('clients').update(clientData as any).eq('id', client!.id)
        : await supabase.from('clients').insert(clientData as any);

      if (error) throw error;

      toast({
        title: editing ? "Client updated" : "Client created",
        description: data.name,
      });

      onSuccess();
    } catch (error) {
      console.error('Error creating client:', error);
      toast({
        title: "Error",
        description: editing ? "Failed to save the client" : "Failed to create client",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Basic Information */}
        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
            <CardDescription>Essential client details</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name *</FormLabel>
                  <FormControl>
                    <Input placeholder="John Smith" {...field} />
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
                  <FormLabel>Customer ID</FormLabel>
                  <FormControl>
                    <Input placeholder="Auto-generated if empty" {...field} />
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
                  <FormLabel>Phone Number *</FormLabel>
                  <FormControl>
                    <Input placeholder="+1234567890" {...field} />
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
                  <FormLabel>Email Address</FormLabel>
                  <FormControl>
                    <Input placeholder="john@example.com" {...field} />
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
                  <FormLabel>Date of Birth</FormLabel>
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
                  <FormLabel>Gender</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select gender" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                      <SelectItem value="prefer_not_to_say">Prefer not to say</SelectItem>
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
            <CardTitle>Contact & Communication</CardTitle>
            <CardDescription>How to reach and communicate with the client</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="messengerApp"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Messenger App</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select messenger app" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="WhatsApp">WhatsApp</SelectItem>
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
                  <FormLabel>Messenger Username/Number</FormLabel>
                  <FormControl>
                    <Input placeholder="+1234567890 or @username" {...field} />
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
                  <FormLabel>Preferred Language</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select language" />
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
                  <FormLabel>City</FormLabel>
                  <FormControl>
                    <Input placeholder="New York" {...field} />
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
                  <FormLabel>Nationality</FormLabel>
                  <FormControl>
                    <Input placeholder="American" {...field} />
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
            <CardTitle>Professional Information</CardTitle>
            <CardDescription>Work and career details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="occupation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Occupation</FormLabel>
                  <FormControl>
                    <Input placeholder="Software Engineer" {...field} />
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
                  <FormLabel>Work Preferences</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Remote work, flexible hours, prefers morning appointments..."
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
            <CardTitle>Personal Preferences</CardTitle>
            <CardDescription>Client's likes and preferences for personalized service</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="favoriteCoffee"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Favorite Coffee</FormLabel>
                  <FormControl>
                    <Input placeholder="Espresso, Latte, Americano..." {...field} />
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
                  <FormLabel>Favorite Water</FormLabel>
                  <FormControl>
                    <Input placeholder="Sparkling, Still, Lemon water..." {...field} />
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
            <CardTitle>Interests & Hobbies</CardTitle>
            <CardDescription>Help build rapport and understand client better</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Interests */}
            <div>
              <label className="text-sm font-medium mb-2 block">Interests</label>
              <div className="flex space-x-2 mb-2">
                <Input
                  placeholder="Add an interest..."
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
              <label className="text-sm font-medium mb-2 block">Hobbies</label>
              <div className="flex space-x-2 mb-2">
                <Input
                  placeholder="Add a hobby..."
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
              <label className="text-sm font-medium mb-2 block">Tags</label>
              <div className="flex space-x-2 mb-2">
                <Input
                  placeholder="Add a tag (VIP, regular, discount, etc.)..."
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
            <CardTitle>Additional Notes</CardTitle>
            <CardDescription>Any additional information about the client</CardDescription>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Any special notes, preferences, or important information about this client..."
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
            {loading ? "Saving..." : editing ? "Save changes" : "Create Client"}
          </Button>
        </div>
      </form>
    </Form>
  );
}