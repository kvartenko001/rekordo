import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation();
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinType, setPinType] = useState<"4" | "6">("4");
  const [faceIdEnabled, setFaceIdEnabled] = useState(biometricEnabled);
  const [bioSupported, setBioSupported] = useState(false);
  useEffect(() => { biometricAvailable().then(setBioSupported); }, []);
  const toggleBiometric = async (on: boolean) => {
    if (!on) { disableBiometric(); setFaceIdEnabled(false); toast({ title: t("la.faceOff") }); return; }
    try {
      await enableBiometric("Rekordo on this device");
      setFaceIdEnabled(true);
      toast({ title: t("la.faceOn"), description: t("la.faceOnHint") });
    } catch {
      toast({ title: t("la.faceFail"), description: t("la.faceFailHint"), variant: "destructive" });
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
        title: t("la.pinInvalid"),
        description: t("la.pinInvalidHint", { n: pinType }),
        variant: "destructive",
      });
      return;
    }

    if (pin !== confirmPin) {
      toast({
        title: t("la.pinMismatch"),
        description: t("la.pinMismatchHint"),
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
      title: t("la.pinSaved"),
      description: t("la.pinSavedHint"),
    });
  };

  const handleTogglePin = (enabled: boolean) => {
    if (!enabled) {
      localStorage.setItem("pinEnabled", "false");
      sessionStorage.removeItem("pinVerified");
      disableBiometric();
      setFaceIdEnabled(false);
      toast({
        title: t("la.pinOff"),
        description: t("la.pinOffHint"),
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
            <h2 className="text-2xl font-bold text-foreground">{t("la.secTitle")}</h2>
            <p className="text-muted-foreground">{t("la.secSub")}</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="pin-protection">{t("la.pin")}</Label>
              <p className="text-sm text-muted-foreground">
                {t("la.pinHint")}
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
                <Label>{t("la.pinType")}</Label>
                <RadioGroup value={pinType} onValueChange={(value) => {
                  setPinType(value as "4" | "6");
                }}>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="4" id="pin-4" />
                    <Label htmlFor="pin-4" className="font-normal cursor-pointer">
                      {t("la.pinDigits", { n: 4 })}
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="6" id="pin-6" />
                    <Label htmlFor="pin-6" className="font-normal cursor-pointer">
                      {t("la.pinDigits", { n: 6 })}
                    </Label>
                  </div>
                </RadioGroup>
              </div>

              <div className="space-y-2">
                <Label>{t("la.pinSet")}</Label>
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
                <Label>{t("la.pinConfirm")}</Label>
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

              <Button className="w-full" onClick={handleSavePin}>{t("la.pinSave")}</Button>
            </div>
          )}
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <Clock className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">{t("la.autoTitle")}</h2>
            <p className="text-muted-foreground">{t("la.autoSub")}</p>
          </div>
        </div>

        <div className="space-y-3 max-w-xs">
          <Label htmlFor="inactivity-timeout">{t("la.timeout")}</Label>
          <Select
            value={inactivityHours}
            onValueChange={(value) => {
              setInactivityHours(value);
              localStorage.setItem("inactivityTimeoutHours", value);
              toast({
                title: t("la.autoSaved"),
                description: t("la.autoSavedHint", { hours: value }),
              });
            }}
          >
            <SelectTrigger id="inactivity-timeout">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[1, 4, 8, 12, 24].map((h) => <SelectItem key={h} value={String(h)}>{t("la.hours", { count: h })}{h === 24 ? ` ${t("la.default")}` : ""}</SelectItem>)}
              {[2, 7, 30].map((d) => <SelectItem key={d} value={String(d * 24)}>{t("la.days", { count: d })}</SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {t("la.timeoutHint")}
          </p>
        </div>
      </Card>



      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <Fingerprint className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">{t("la.faceTitle")}</h2>
            <p className="text-muted-foreground">{t("la.faceSub")}</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="face-id">{t("la.faceLabel")}</Label>
            <p className="text-sm text-muted-foreground">
              {!bioSupported
                ? t("la.faceNone")
                : !pinEnabled
                  ? t("la.faceNeedPin")
                  : t("la.faceUses")}
            </p>
          </div>
          <Switch id="face-id" checked={faceIdEnabled} disabled={!bioSupported || !pinEnabled} onCheckedChange={toggleBiometric} />
        </div>
      </Card>
    </div>
  );
}
