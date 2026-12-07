import { Card } from "@/shared/ui/card";
import { Label } from "@/shared/ui/label";
import { Globe, Ruler, DollarSign } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

const languages = [
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "de", name: "Deutsch" },
  { code: "it", name: "Italiano" },
  { code: "pt", name: "Português" },
  { code: "ru", name: "Русский" },
  { code: "zh", name: "中文" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "ar", name: "العربية" },
  { code: "hi", name: "हिन्दी" },
  { code: "tr", name: "Türkçe" },
  { code: "pl", name: "Polski" },
  { code: "nl", name: "Nederlands" },
  { code: "sv", name: "Svenska" },
  { code: "no", name: "Norsk" },
  { code: "da", name: "Dansk" },
  { code: "fi", name: "Suomi" },
  { code: "cs", name: "Čeština" },
  { code: "hu", name: "Magyar" },
  { code: "ro", name: "Română" },
  { code: "uk", name: "Українська" },
  { code: "el", name: "Ελληνικά" },
  { code: "he", name: "עברית" },
  { code: "th", name: "ไทย" },
  { code: "vi", name: "Tiếng Việt" },
  { code: "id", name: "Bahasa Indonesia" },
];

const measurementSystems = [
  { code: "metric", name: "Metric (km, kg, °C)" },
  { code: "imperial", name: "Imperial (miles, lbs, °F)" },
  { code: "mixed", name: "Mixed" },
];

const currencies = [
  { code: "USD", name: "US Dollar ($)", symbol: "$" },
  { code: "EUR", name: "Euro (€)", symbol: "€" },
  { code: "GBP", name: "British Pound (£)", symbol: "£" },
  { code: "JPY", name: "Japanese Yen (¥)", symbol: "¥" },
  { code: "CNY", name: "Chinese Yuan (¥)", symbol: "¥" },
  { code: "AUD", name: "Australian Dollar ($)", symbol: "$" },
  { code: "CAD", name: "Canadian Dollar ($)", symbol: "$" },
  { code: "CHF", name: "Swiss Franc (Fr)", symbol: "Fr" },
  { code: "INR", name: "Indian Rupee (₹)", symbol: "₹" },
  { code: "RUB", name: "Russian Ruble (₽)", symbol: "₽" },
  { code: "BRL", name: "Brazilian Real (R$)", symbol: "R$" },
  { code: "MXN", name: "Mexican Peso ($)", symbol: "$" },
  { code: "ZAR", name: "South African Rand (R)", symbol: "R" },
  { code: "SEK", name: "Swedish Krona (kr)", symbol: "kr" },
  { code: "NOK", name: "Norwegian Krone (kr)", symbol: "kr" },
  { code: "DKK", name: "Danish Krone (kr)", symbol: "kr" },
  { code: "PLN", name: "Polish Zloty (zł)", symbol: "zł" },
  { code: "TRY", name: "Turkish Lira (₺)", symbol: "₺" },
  { code: "AED", name: "UAE Dirham (د.إ)", symbol: "د.إ" },
  { code: "SAR", name: "Saudi Riyal (﷼)", symbol: "﷼" },
];

export default function LanguageRegionSettings() {
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <Globe className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">Language</h2>
            <p className="text-muted-foreground">Select your preferred language</p>
          </div>
        </div>

        <div className="space-y-3">
          <Label htmlFor="language">Application Language</Label>
          <Select defaultValue="en">
            <SelectTrigger id="language">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {languages.map((lang) => (
                <SelectItem key={lang.code} value={lang.code}>
                  {lang.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <Ruler className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">Measurement System</h2>
            <p className="text-muted-foreground">Choose how measurements are displayed</p>
          </div>
        </div>

        <div className="space-y-3">
          <Label htmlFor="measurements">System of Measurement</Label>
          <Select defaultValue="metric">
            <SelectTrigger id="measurements">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {measurementSystems.map((system) => (
                <SelectItem key={system.code} value={system.code}>
                  {system.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <DollarSign className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">Currency</h2>
            <p className="text-muted-foreground">Set your local currency for pricing</p>
          </div>
        </div>

        <div className="space-y-3">
          <Label htmlFor="currency">Local Currency</Label>
          <Select defaultValue="USD">
            <SelectTrigger id="currency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {currencies.map((currency) => (
                <SelectItem key={currency.code} value={currency.code}>
                  {currency.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>
    </div>
  );
}
