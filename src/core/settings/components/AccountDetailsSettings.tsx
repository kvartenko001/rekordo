import { useEffect, useState } from "react";
import { Card } from "@/shared/ui/card";
import { Label } from "@/shared/ui/label";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { UserCircle, LogOut, Mail } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { useToast } from "@/shared/hooks/use-toast";
import { useNavigate } from "react-router-dom";

export default function AccountDetailsSettings() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [secondaryEmail, setSecondaryEmail] = useState("");

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setEmail(user.email || "");
      const { data } = await supabase
        .from("profiles")
        .select("full_name, phone, secondary_email")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        setFullName(data.full_name || "");
        setPhone(data.phone || "");
        setSecondaryEmail(data.secondary_email || "");
      }
      setLoading(false);
    };
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase
        .from("profiles")
        .upsert({
          id: user.id,
          full_name: fullName || null,
          phone: phone || null,
          secondary_email: secondaryEmail || null,
        });
      if (error) throw error;
      toast({ title: "Account details saved" });
    } catch (err: any) {
      toast({ title: "Failed to save", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    sessionStorage.removeItem("pinVerified");
    navigate("/auth", { replace: true });
  };

  if (loading) return <Card className="p-6">Loading...</Card>;

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <UserCircle className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">Account Details</h2>
            <p className="text-muted-foreground">Your detailer account information</p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="primary-email" className="flex items-center gap-2">
              <Mail className="h-4 w-4" /> Primary Email
            </Label>
            <Input id="primary-email" value={email} disabled />
            <p className="text-xs text-muted-foreground">Used to sign in. Cannot be changed here.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="full-name">Full Name</Label>
            <Input id="full-name" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={100} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Mobile Phone</Label>
            <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 0100" maxLength={32} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="secondary-email">Secondary Email</Label>
            <Input id="secondary-email" type="email" value={secondaryEmail} onChange={(e) => setSecondaryEmail(e.target.value)} placeholder="optional@example.com" maxLength={255} />
          </div>

          <Button className="w-full" onClick={handleSave} disabled={saving}>
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-start gap-3 mb-4">
          <LogOut className="h-6 w-6 text-destructive mt-1" />
          <div>
            <h2 className="text-xl font-bold text-foreground">Sign Out</h2>
            <p className="text-muted-foreground text-sm">End your session on this device</p>
          </div>
        </div>
        <Button variant="destructive" onClick={handleSignOut} className="w-full">
          Sign Out
        </Button>
      </Card>
    </div>
  );
}
