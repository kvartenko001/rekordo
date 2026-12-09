import { useTranslation } from "react-i18next";
import { useState, useEffect } from "react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/shared/ui/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Lock, Fingerprint } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { biometricEnabled, unlockWithBiometric } from "@/core/auth/biometric";
import { useToast } from "@/shared/hooks/use-toast";

interface PinEntryScreenProps {
  onSuccess: () => void;
}

export default function PinEntryScreen({ onSuccess }: PinEntryScreenProps) {
  const { t } = useTranslation();
  const [pin, setPin] = useState("");
  const [isShaking, setIsShaking] = useState(false);
  const { toast } = useToast();
  const pinType = localStorage.getItem("pinType") || "4";
  const maxLength = parseInt(pinType);

  useEffect(() => {
    if (pin.length === maxLength) {
      validatePin();
    }
  }, [pin, maxLength]);

  const hashPin = async (pin: string): Promise<string> => {
    const msgBuffer = new TextEncoder().encode(pin);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  };

  const bio = biometricEnabled();
  const tryBiometric = async () => {
    if (await unlockWithBiometric()) {
      sessionStorage.setItem("pinVerified", "true");
      onSuccess();
    } else {
      toast({ title: t("pin.notRecognised"), description: t("pin.usePin") });
    }
  };
  // Offer Face ID / fingerprint straight away when it's set up on this device.
  useEffect(() => {
    if (bio) tryBiometric();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const validatePin = async () => {
    const storedPin = localStorage.getItem("pinCode");
    const hashedPin = await hashPin(pin);

    if (hashedPin === storedPin) {
      sessionStorage.setItem("pinVerified", "true");
      onSuccess();
    } else {
      setIsShaking(true);
      setTimeout(() => {
        setIsShaking(false);
        setPin("");
      }, 500);
      toast({
        title: t("pin.wrong"),
        description: t("pin.tryAgain"),
        variant: "destructive",
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background flex items-center justify-center">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-primary/10" />
      
      <div className="relative z-10 flex flex-col items-center gap-8 animate-fade-in">
        <div className="relative">
          <div className="absolute inset-0 bg-primary/20 blur-3xl rounded-full animate-pulse" />
          <div className="relative bg-primary/10 p-6 rounded-full">
            <Lock className="h-12 w-12 text-primary" />
          </div>
        </div>

        <div className="text-center space-y-2">
          <h1 className="rk-keep text-3xl font-bold text-foreground">{t("pin.enter")}</h1>
          <p className="text-muted-foreground">{t("pin.enterHint", { n: pinType })}</p>
        </div>

        <div className={`transition-transform ${isShaking ? "animate-[shake_0.5s_ease-in-out]" : ""}`}>
          <InputOTP
            maxLength={maxLength}
            value={pin}
            onChange={setPin}
            pattern={REGEXP_ONLY_DIGITS}
          >
            <InputOTPGroup>
              {Array.from({ length: maxLength }).map((_, index) => (
                <InputOTPSlot
                  key={index}
                  index={index}
                  className="w-14 h-14 text-2xl border-primary/20 focus:border-primary transition-all"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>

        <div className="flex gap-2 mt-4">
          {Array.from({ length: maxLength }).map((_, index) => (
            <div
              key={index}
              className={`h-2 w-2 rounded-full transition-all duration-300 ${
                pin.length > index ? "bg-primary scale-125" : "bg-primary/20"
              }`}
            />
          ))}
        </div>
        {bio && (
          <Button variant="outline" className="gap-2" onClick={tryBiometric}>
            <Fingerprint className="h-4 w-4" />Use Face ID or fingerprint
          </Button>
        )}
      </div>
    </div>
  );
}
