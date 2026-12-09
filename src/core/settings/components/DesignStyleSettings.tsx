import { useTranslation } from "react-i18next";
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Badge } from "@/shared/ui/badge";
import { Switch } from "@/shared/ui/switch";
import { CheckCircle, Palette, Moon, Sun } from "lucide-react";
import { applyColorScheme, applyThemeMode } from "@/shared/hooks/useColorScheme";

interface ColorScheme {
  id: string;
  name: string;
  description: string;
  colors: {
    primary: string;
    accent: string;
    background: string;
    foreground: string;
    card: string;
    border: string;
  };
}

const predefinedSchemes: ColorScheme[] = [
  {
    id: "green-tech",
    name: "Green Tech",
    description: "Modern green theme with tech vibes",
    colors: {
      primary: "84 100% 50%",
      accent: "84 100% 50%",
      background: "240 10% 3.9%",
      foreground: "0 0% 98%",
      card: "240 10% 3.9%",
      border: "240 3.7% 15.9%"
    }
  },
  {
    id: "ocean-blue",
    name: "Ocean Blue",
    description: "Calming blue ocean theme",
    colors: {
      primary: "199 89% 48%",
      accent: "199 89% 48%",
      background: "220 14% 5%",
      foreground: "0 0% 98%",
      card: "220 14% 8%",
      border: "220 13% 15%"
    }
  },
  {
    id: "sunset-orange",
    name: "Sunset Orange",
    description: "Warm sunset inspired theme",
    colors: {
      primary: "25 95% 53%",
      accent: "25 95% 53%",
      background: "240 10% 3.9%",
      foreground: "0 0% 98%",
      card: "240 10% 3.9%",
      border: "240 3.7% 15.9%"
    }
  },
  {
    id: "purple-night",
    name: "Purple Night",
    description: "Deep purple nighttime theme",
    colors: {
      primary: "271 81% 56%",
      accent: "271 81% 56%",
      background: "255 10% 3.9%",
      foreground: "0 0% 98%",
      card: "255 10% 3.9%",
      border: "255 3.7% 15.9%"
    }
  },
  {
    id: "crimson-red",
    name: "Crimson Red",
    description: "Bold crimson red theme",
    colors: {
      primary: "348 83% 47%",
      accent: "348 83% 47%",
      background: "240 10% 3.9%",
      foreground: "0 0% 98%",
      card: "240 10% 3.9%",
      border: "240 3.7% 15.9%"
    }
  },
  {
    id: "forest-green",
    name: "Forest Green",
    description: "Natural forest green theme",
    colors: {
      primary: "122 39% 49%",
      accent: "122 39% 49%",
      background: "240 10% 3.9%",
      foreground: "0 0% 98%",
      card: "240 10% 3.9%",
      border: "240 3.7% 15.9%"
    }
  },
  {
    id: "golden-yellow",
    name: "Golden Yellow",
    description: "Bright golden yellow theme",
    colors: {
      primary: "45 93% 47%",
      accent: "45 93% 47%",
      background: "240 10% 3.9%",
      foreground: "0 0% 98%",
      card: "240 10% 3.9%",
      border: "240 3.7% 15.9%"
    }
  },
  {
    id: "lilac-dream",
    name: "Lilac Dream",
    description: "Soft lilac purple theme",
    colors: {
      primary: "270 60% 70%",
      accent: "270 60% 70%",
      background: "270 10% 5%",
      foreground: "0 0% 98%",
      card: "270 10% 7%",
      border: "270 5% 18%"
    }
  },
  {
    id: "rose-pink",
    name: "Rose Pink",
    description: "Elegant rose pink theme",
    colors: {
      primary: "330 81% 60%",
      accent: "330 81% 60%",
      background: "330 10% 4%",
      foreground: "0 0% 98%",
      card: "330 10% 6%",
      border: "330 5% 16%"
    }
  },
  {
    id: "midnight-blue",
    name: "Midnight Blue",
    description: "Deep midnight blue theme",
    colors: {
      primary: "220 80% 50%",
      accent: "220 80% 50%",
      background: "220 25% 5%",
      foreground: "0 0% 98%",
      card: "220 25% 7%",
      border: "220 15% 15%"
    }
  },
  {
    id: "monochrome",
    name: "Monochrome",
    description: "Classic black, white and grey",
    colors: {
      primary: "0 0% 60%",
      accent: "0 0% 50%",
      background: "0 0% 5%",
      foreground: "0 0% 98%",
      card: "0 0% 8%",
      border: "0 0% 18%"
    }
  }
];

export default function DesignStyleSettings() {
  const { t } = useTranslation();
  const [currentScheme, setCurrentScheme] = useState<string>("green-tech");
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem("themeMode") !== "light";
  });

  useEffect(() => {
    const saved = localStorage.getItem("colorScheme");
    if (saved) {
      setCurrentScheme(saved);
    }
  }, []);

  const handleSchemeChange = (schemeId: string) => {
    setCurrentScheme(schemeId);
    localStorage.setItem("colorScheme", schemeId);
    applyColorScheme(schemeId);
  };

  const handleThemeToggle = (checked: boolean) => {
    const mode = checked ? 'dark' : 'light';
    setIsDarkMode(checked);
    applyThemeMode(mode);
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <Card>
        <CardHeader className="p-4 md:p-6">
          <CardTitle className="flex items-center gap-2 text-base md:text-lg">
            {isDarkMode ? <Moon className="h-4 w-4 md:h-5 md:w-5" /> : <Sun className="h-4 w-4 md:h-5 md:w-5" />}
            {t("ds.mode")}
          </CardTitle>
          <CardDescription className="text-xs md:text-sm">
            {t("ds.modeHint")}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
          <div className="flex items-center justify-between p-3 md:p-4 rounded-lg border border-border gap-3">
            <div className="space-y-0.5 min-w-0">
              <Label htmlFor="theme-mode" className="text-sm md:text-base font-medium cursor-pointer">
                {isDarkMode ? t("ds.dark") : t("ds.light")}
              </Label>
              <p className="text-xs md:text-sm text-muted-foreground">
                {isDarkMode ? t("ds.darkHint") : t("ds.lightHint")}
              </p>
            </div>
            <Switch
              id="theme-mode"
              checked={isDarkMode}
              onCheckedChange={handleThemeToggle}
              className="flex-shrink-0"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-4 md:p-6">
          <CardTitle className="flex items-center gap-2 text-base md:text-lg">
            <Palette className="h-4 w-4 md:h-5 md:w-5" />
            {t("ds.schemes")}
          </CardTitle>
          <CardDescription className="text-xs md:text-sm">
            {t("ds.schemesHint")}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 md:gap-4">
            {predefinedSchemes.map((scheme) => (
              <div
                key={scheme.id}
                className={`relative cursor-pointer rounded-lg border-2 p-2 md:p-4 transition-all hover:shadow-md ${
                  currentScheme === scheme.id
                    ? "border-primary shadow-lg"
                    : "border-border hover:border-primary/50"
                }`}
                onClick={() => handleSchemeChange(scheme.id)}
              >
                {currentScheme === scheme.id && (
                  <div className="absolute top-1 right-1 md:top-2 md:right-2">
                    <CheckCircle className="h-4 w-4 md:h-5 md:w-5 text-primary" />
                  </div>
                )}
                
                <div className="space-y-1.5 md:space-y-3">
                  <div className="flex items-center justify-between pr-4">
                    <h3 className="font-semibold text-foreground text-xs md:text-base truncate">{t(`ds.s.${scheme.id}`, { defaultValue: scheme.name })}</h3>
                  </div>
                  
                  <p className="text-xs text-muted-foreground hidden md:block">{t(`ds.sd.${scheme.id}`, { defaultValue: scheme.description })}</p>
                  
                  <div className="flex gap-1.5 md:gap-2">
                    <div
                      className="w-4 h-4 md:w-6 md:h-6 rounded-full border border-border"
                      style={{ backgroundColor: `hsl(${scheme.colors.primary})` }}
                    />
                    <div
                      className="w-4 h-4 md:w-6 md:h-6 rounded-full border border-border"
                      style={{ backgroundColor: `hsl(${scheme.colors.background})` }}
                    />
                    <div
                      className="w-4 h-4 md:w-6 md:h-6 rounded-full border border-border"
                      style={{ backgroundColor: `hsl(${scheme.colors.card})` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 md:mt-6 p-3 md:p-4 rounded-lg bg-muted/20 border border-border">
            <h4 className="font-medium text-foreground mb-2 text-sm md:text-base">{t("ds.preview")}</h4>
            <p className="text-xs md:text-sm text-muted-foreground mb-3">
              Sample elements with your color scheme:
            </p>
            
            <div className="space-y-2 md:space-y-3">
              <div className="flex flex-wrap gap-1.5 md:gap-2">
                <Button variant="default" size="sm" tabIndex={-1} aria-hidden className="text-xs h-7 md:h-8 pointer-events-none">{t("ds.primary")}</Button>
                <Button variant="secondary" size="sm" tabIndex={-1} aria-hidden className="text-xs h-7 md:h-8 pointer-events-none">{t("ds.secondary")}</Button>
                <Button variant="outline" size="sm" tabIndex={-1} aria-hidden className="text-xs h-7 md:h-8 pointer-events-none">{t("ds.outline")}</Button>
              </div>
              
              <div className="flex flex-wrap gap-1.5 md:gap-2">
                <Badge variant="default" className="text-xs">{t("ds.primary")}</Badge>
                <Badge variant="secondary" className="text-xs">{t("ds.secondary")}</Badge>
                <Badge variant="outline" className="text-xs">{t("ds.outline")}</Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}