import { Card } from "@/shared/ui/card";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Button } from "@/shared/ui/button";
import { ShieldCheck } from "lucide-react";
import { useState, useEffect } from "react";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/radio-group";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/shared/ui/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { useToast } from "@/shared/hooks/use-toast";

const STORAGE_KEYS = {
  enabled: "staffDocsPinEnabled",
  type: "staffDocsPinType",
  code: "staffDocsPinCode",
  unlocked: "staffDocsUnlocked",
};

async function hashPin(pin: string): Promise<string> {
  const buf = new TextEncoder().encode(pin);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default function StaffSecuritySettings() {
  const [enabled, setEnabled] = useState(true);
  const [pinType, setPinType] = useState<"4" | "6">("4");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [hasPin, setHasPin] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    setEnabled(localStorage.getItem(STORAGE_KEYS.enabled) !== "false");
    setPinType((localStorage.getItem(STORAGE_KEYS.type) as "4" | "6") || "4");
    setHasPin(!!localStorage.getItem(STORAGE_KEYS.code));
  }, []);

  useEffect(() => {
    setPin("");
    setConfirmPin("");
  }, [pinType]);

  const handleSave = async () => {
    const len = parseInt(pinType);
    if (pin.length !== len) {
      toast({ title: "Invalid PIN", description: `Enter a ${len}-digit PIN`, variant: "destructive" });
      return;
    }
    if (pin !== confirmPin) {
      toast({ title: "PINs don't match", variant: "destructive" });
      return;
    }
    const hashed = await hashPin(pin);
    localStorage.setItem(STORAGE_KEYS.code, hashed);
    localStorage.setItem(STORAGE_KEYS.type, pinType);
    localStorage.setItem(STORAGE_KEYS.enabled, "true");
    sessionStorage.removeItem(STORAGE_KEYS.unlocked);
    setPin("");
    setConfirmPin("");
    setHasPin(true);
    setEnabled(true);
    toast({ title: "Staff documents PIN saved" });
  };

  const handleToggle = (val: boolean) => {
    localStorage.setItem(STORAGE_KEYS.enabled, val ? "true" : "false");
    if (!val) sessionStorage.removeItem(STORAGE_KEYS.unlocked);
    setEnabled(val);
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <ShieldCheck className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">Staff Security</h2>
            <p className="text-muted-foreground">
              Set a PIN required to view employee documents (passports, contracts, etc.)
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="staff-pin-toggle">Require PIN to view documents</Label>
              <p className="text-sm text-muted-foreground">
                Document previews stay blurred until the PIN is entered
              </p>
            </div>
            <Switch
              id="staff-pin-toggle"
              checked={enabled}
              onCheckedChange={handleToggle}
            />
          </div>

          {enabled && (
            <div className="space-y-4 pl-6 border-l-2 border-border animate-fade-in">
              <div className="space-y-3">
                <Label>PIN Length</Label>
                <RadioGroup value={pinType} onValueChange={(v) => setPinType(v as "4" | "6")}>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="4" id="staff-pin-4" />
                    <Label htmlFor="staff-pin-4" className="font-normal cursor-pointer">4-digit PIN</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="6" id="staff-pin-6" />
                    <Label htmlFor="staff-pin-6" className="font-normal cursor-pointer">6-digit PIN</Label>
                  </div>
                </RadioGroup>
              </div>

              <div className="space-y-2">
                <Label>{hasPin ? "New PIN" : "Set PIN"}</Label>
                <InputOTP maxLength={parseInt(pinType)} value={pin} onChange={setPin} pattern={REGEXP_ONLY_DIGITS}>
                  <InputOTPGroup>
                    {Array.from({ length: parseInt(pinType) }).map((_, i) => (
                      <InputOTPSlot key={i} index={i} />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>

              <div className="space-y-2">
                <Label>Confirm PIN</Label>
                <InputOTP maxLength={parseInt(pinType)} value={confirmPin} onChange={setConfirmPin} pattern={REGEXP_ONLY_DIGITS}>
                  <InputOTPGroup>
                    {Array.from({ length: parseInt(pinType) }).map((_, i) => (
                      <InputOTPSlot key={i} index={i} />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>

              <Button className="w-full" onClick={handleSave}>
                {hasPin ? "Update PIN" : "Save PIN"}
              </Button>

              {hasPin && (
                <p className="text-xs text-muted-foreground">
                  A PIN is currently set. Enter a new one above to replace it.
                </p>
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
