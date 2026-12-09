import { Card } from "@/shared/ui/card";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Button } from "@/shared/ui/button";
import { Lock, Fingerprint, Clock } from "lucide-react";
import { useState, useEffect } from "react";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/radio-group";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/shared/ui/input-otp";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { biometricAvailable, biometricEnabled, disableBiometric, enableBiometric } from "@/core/auth/biometric";
import { useToast } from "@/shared/hooks/use-toast";

export default function LoginAccessSettings() {
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinType, setPinType] = useState<"4" | "6">("4");
  const [faceIdEnabled, setFaceIdEnabled] = useState(biometricEnabled);
  const [bioSupported, setBioSupported] = useState(false);
  useEffect(() => { biometricAvailable().then(setBioSupported); }, []);
  const toggleBiometric = async (on: boolean) => {
    if (!on) { disableBiometric(); setFaceIdEnabled(false); toast({ title: "Face ID unlock turned off" }); return; }
    try {
      await enableBiometric("Rekordo on this device");
      setFaceIdEnabled(true);
      toast({ title: "Face ID unlock is on", description: "Next time the lock screen asks for it first." });
    } catch {
      toast({ title: "Not set up", description: "The device didn't confirm. Try again.", variant: "destructive" });
    }
  };
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [inactivityHours, setInactivityHours] = useState<string>("24");
  const { toast } = useToast();

  useEffect(() => {
    const enabled = localStorage.getItem("pinEnabled") === "true";
    const type = localStorage.getItem("pinType") as "4" | "6" || "4";
    const hours = localStorage.getItem("inactivityTimeoutHours") || "24";
    setPinEnabled(enabled);
    setPinType(type);
    setInactivityHours(hours);
  }, []);

  // Reset PIN values when type changes
  useEffect(() => {
    setPin("");
    setConfirmPin("");
  }, [pinType]);

  const hashPin = async (pin: string): Promise<string> => {
    const msgBuffer = new TextEncoder().encode(pin);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  };

  const handleSavePin = async () => {
    if (pin.length !== parseInt(pinType)) {
      toast({
        title: "Invalid PIN",
        description: `Please enter a ${pinType}-digit PIN`,
        variant: "destructive",
      });
      return;
    }

    if (pin !== confirmPin) {
      toast({
        title: "PINs don't match",
        description: "Please make sure both PINs are identical",
        variant: "destructive",
      });
      return;
    }

    const hashedPin = await hashPin(pin);
    localStorage.setItem("pinCode", hashedPin);
    localStorage.setItem("pinEnabled", "true");
    localStorage.setItem("pinType", pinType);
    sessionStorage.removeItem("pinVerified");
    
    setPin("");
    setConfirmPin("");
    
    toast({
      title: "PIN saved successfully",
      description: "Your database is now protected with a PIN",
    });
  };

  const handleTogglePin = (enabled: boolean) => {
    if (!enabled) {
      localStorage.setItem("pinEnabled", "false");
      sessionStorage.removeItem("pinVerified");
      disableBiometric();
      setFaceIdEnabled(false);
      toast({
        title: "PIN protection disabled",
        description: "Your database is no longer protected",
      });
    }
    setPinEnabled(enabled);
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <Lock className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">Database Security</h2>
            <p className="text-muted-foreground">Protect your data with PIN or password</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="pin-protection">PIN Protection</Label>
              <p className="text-sm text-muted-foreground">
                Require PIN when opening the app
              </p>
            </div>
            <Switch
              id="pin-protection"
              checked={pinEnabled}
              onCheckedChange={handleTogglePin}
            />
          </div>

          {pinEnabled && (
            <div className="space-y-4 pl-6 border-l-2 border-border animate-fade-in">
              <div className="space-y-3">
                <Label>PIN Type</Label>
                <RadioGroup value={pinType} onValueChange={(value) => {
                  setPinType(value as "4" | "6");
                }}>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="4" id="pin-4" />
                    <Label htmlFor="pin-4" className="font-normal cursor-pointer">
                      4-digit PIN
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="6" id="pin-6" />
                    <Label htmlFor="pin-6" className="font-normal cursor-pointer">
                      6-digit PIN
                    </Label>
                  </div>
                </RadioGroup>
              </div>

              <div className="space-y-2">
                <Label>Set PIN</Label>
                <InputOTP
                  maxLength={parseInt(pinType)}
                  value={pin}
                  onChange={(value) => {
                    setPin(value);
                  }}
                  pattern={REGEXP_ONLY_DIGITS}
                >
                  <InputOTPGroup>
                    {Array.from({ length: parseInt(pinType) }).map((_, idx) => (
                      <InputOTPSlot 
                        key={idx} 
                        index={idx}
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>

              <div className="space-y-2">
                <Label>Confirm PIN</Label>
                <InputOTP
                  maxLength={parseInt(pinType)}
                  value={confirmPin}
                  onChange={(value) => {
                    setConfirmPin(value);
                  }}
                  pattern={REGEXP_ONLY_DIGITS}
                >
                  <InputOTPGroup>
                    {Array.from({ length: parseInt(pinType) }).map((_, idx) => (
                      <InputOTPSlot 
                        key={idx} 
                        index={idx}
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>

              <Button className="w-full" onClick={handleSavePin}>Save PIN</Button>
            </div>
          )}
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <Clock className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">Automatic Logout</h2>
            <p className="text-muted-foreground">Sign out after a period of inactivity</p>
          </div>
        </div>

        <div className="space-y-3 max-w-xs">
          <Label htmlFor="inactivity-timeout">Inactivity timeout</Label>
          <Select
            value={inactivityHours}
            onValueChange={(value) => {
              setInactivityHours(value);
              localStorage.setItem("inactivityTimeoutHours", value);
              toast({
                title: "Auto-logout updated",
                description: `You'll be signed out after ${value} hour${value === "1" ? "" : "s"} of inactivity.`,
              });
            }}
          >
            <SelectTrigger id="inactivity-timeout">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">1 hour</SelectItem>
              <SelectItem value="4">4 hours</SelectItem>
              <SelectItem value="8">8 hours</SelectItem>
              <SelectItem value="12">12 hours</SelectItem>
              <SelectItem value="24">24 hours (default)</SelectItem>
              <SelectItem value="48">2 days</SelectItem>
              <SelectItem value="168">7 days</SelectItem>
              <SelectItem value="720">30 days</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Within this window you stay signed in and only need your PIN to unlock the database.
          </p>
        </div>
      </Card>



      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <Fingerprint className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">Face ID and fingerprint</h2>
            <p className="text-muted-foreground">Unlock Rekordo on this device without typing the PIN</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="face-id">Unlock with Face ID / fingerprint</Label>
            <p className="text-sm text-muted-foreground">
              {!bioSupported
                ? "This device or browser has no Face ID, Touch ID or fingerprint reader."
                : !pinEnabled
                  ? "Turn on PIN protection first; Face ID then unlocks instead of the PIN."
                  : "Uses the device's own Face ID, Touch ID or fingerprint."}
            </p>
          </div>
          <Switch id="face-id" checked={faceIdEnabled} disabled={!bioSupported || !pinEnabled} onCheckedChange={toggleBiometric} />
        </div>
      </Card>
    </div>
  );
}
