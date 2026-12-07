import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Switch } from "@/shared/ui/switch";
import { Label } from "@/shared/ui/label";
import { Progress } from "@/shared/ui/progress";
import {
  Download,
  Sparkles,
  Bug,
  Zap,
  Wifi,
  CheckCircle2,
  Clock,
  Rocket,
  Shield,
  Star,
  ArrowUpCircle,
  Calendar,
  Package,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/shared/ui/accordion";
import { toast } from "sonner";

interface UpdateVersion {
  version: string;
  releaseDate: string;
  isInstalled: boolean;
  isLatest?: boolean;
  size?: string;
  highlight?: string;
  features: string[];
  bugFixes: string[];
}

export default function NewUpdatesSettings() {
  const [autoUpdate, setAutoUpdate] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [installedVersions, setInstalledVersions] = useState<string[]>([
    "3.0.0",
    "2.1.0",
    "2.0.0",
    "1.0.0",
  ]);

  const updates: UpdateVersion[] = [
    {
      version: "3.1.0",
      releaseDate: "2026-06-12",
      isInstalled: false,
      isLatest: true,
      size: "24.8 MB",
      highlight: "Smarter AI, faster workflow & polished mobile experience",
      features: [
        "AI Agent v2: faster responses, contextual memory across chats",
        "New voice command shortcuts for hands-free appointment creation",
        "Redesigned Updates center with rich change log and progress installer",
        "Enhanced PIN screen animations and biometric-ready architecture",
        "Adjustable auto-logout timer (1h–30d) in Login & Access settings",
        "Live preview for speech-to-text with smarter punctuation",
        "Improved PDF export rendering speed (up to 3× faster)",
      ],
      bugFixes: [
        "Fixed rare duplicate transcription when stopping recording quickly",
        "Resolved membership card replacement edge case for legacy clients",
        "Improved offline reliability for PWA on iOS Safari",
      ],
    },
    {
      version: "3.0.0",
      releaseDate: "2026-06-11",
      isInstalled: true,
      size: "112 MB",
      highlight: "The big 2026 release — auth, AI agent, PWA & analytics",
      features: [
        "Email & password authentication with per-user data scoping",
        "Account Details settings page with editable profile fields",
        "PIN code protection for database access (4/6 digit or password)",
        "Automatic logout after inactivity (configurable 1h–30d)",
        "Membership cards: one card per client with replace logic",
        "AI Agent: text Q&A, business data analysis, camera/voice appointments",
        "Speech-to-text with interim preview and single-save transcription",
        "Chats moved to primary top-level navigation",
        "Progressive Web App (PWA) with offline service worker support",
        "Reports & Analytics: Daily, Monthly, Yearly tabs with neon charts",
        "Staff Compensation system: hourly, daily, monthly salary",
        "Salary calculation engine based on shifts and compensation rates",
        "Staff profile photos (round Instagram-style) via storage",
        "Vehicle photo uploads linked to client vehicle records",
        "Vehicle analytics: visit counts, total spent, exact services",
        "Appointment form with searchable comboboxes and 'Add New' option",
        "5 custom color themes: Golden Yellow, Lilac Dream, Rose Pink, Midnight Blue, Monochrome",
        "Monobank-style sleek virtual billing card with masked numbers",
        "PDF exports with dark theme, lime accents, two-column layouts",
        "Membership tiers: Silver (5%), Black (10%), Superior (20%)",
        "Warehouse stocktaking with history and inventory management",
        "Client certificates tracking and analytics",
      ],
      bugFixes: [
        "Fixed payment rows not generating for completed appointments",
        "Resolved RLS policies for multi-user data isolation",
        "Improved mobile responsiveness across all settings pages",
      ],
    },
    {
      version: "2.1.0",
      releaseDate: "2025-01-28",
      isInstalled: true,
      size: "48 MB",
      highlight: "Settings overhaul & subscription tiers",
      features: [
        "New Settings page with tabbed navigation",
        "Added Billing & Payment section with sleek card design",
        "Subscription plan management with 4 tiers",
        "Authorized users management with QR code access",
        "Enhanced color scheme system",
      ],
      bugFixes: [
        "Fixed dark mode toggle not updating UI immediately",
        "Resolved table header alignment issues",
      ],
    },
    {
      version: "2.0.0",
      releaseDate: "2025-01-10",
      isInstalled: true,
      size: "85 MB",
      highlight: "Major UI overhaul with staff & warehouse",
      features: [
        "Major UI overhaul with new design system",
        "Added staff management system",
        "Introduced work shifts scheduling",
        "New warehouse management module",
      ],
      bugFixes: [
        "Performance improvements across the board",
        "Fixed various layout issues on mobile devices",
      ],
    },
    {
      version: "1.0.0",
      releaseDate: "2024-11-01",
      isInstalled: true,
      size: "32 MB",
      highlight: "Initial release of Rekordo",
      features: [
        "Initial release",
        "Basic dashboard",
        "Core navigation structure",
        "Client and vehicle management",
      ],
      bugFixes: [],
    },
  ];

  const latestUpdate = updates.find((u) => u.isLatest);
  const isLatestInstalled = latestUpdate
    ? installedVersions.includes(latestUpdate.version)
    : true;
  const currentInstalled = installedVersions[0];

  const handleUpdateSystem = () => {
    if (!latestUpdate) return;
    setIsUpdating(true);
    setProgress(0);
    const interval = setInterval(() => {
      setProgress((p) => {
        if (p >= 100) {
          clearInterval(interval);
          setIsUpdating(false);
          setInstalledVersions((v) => [latestUpdate.version, ...v]);
          toast.success(`Updated to version ${latestUpdate.version}`);
          return 100;
        }
        return p + 8;
      });
    }, 200);
  };

  const handleAutoUpdateToggle = (checked: boolean) => {
    setAutoUpdate(checked);
    localStorage.setItem("autoUpdate", checked.toString());
  };

  return (
    <div className="space-y-6">
      {/* Hero / Status banner */}
      <Card className="relative overflow-hidden border-0">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-primary/5 to-background" />
        <div className="absolute -top-24 -right-24 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
        <CardContent className="relative p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="h-10 w-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
                  <Rocket className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">
                    Rekordo System
                  </p>
                  <h2 className="text-xl md:text-2xl font-bold text-foreground">
                    {isLatestInstalled
                      ? "You're on the latest version"
                      : "New update available"}
                  </h2>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="secondary" className="gap-1">
                  <Package className="h-3 w-3" />
                  Installed v{currentInstalled}
                </Badge>
                {!isLatestInstalled && latestUpdate && (
                  <>
                    <ArrowUpCircle className="h-4 w-4 text-primary" />
                    <Badge className="gap-1 bg-primary text-primary-foreground">
                      <Sparkles className="h-3 w-3" />
                      Update to v{latestUpdate.version}
                    </Badge>
                  </>
                )}
              </div>
            </div>

            {!isLatestInstalled && latestUpdate && (
              <div className="md:text-right space-y-2 md:min-w-[200px]">
                <div className="flex md:justify-end items-center gap-2 text-xs text-muted-foreground">
                  <Calendar className="h-3 w-3" />
                  {latestUpdate.releaseDate}
                  <span>•</span>
                  <span>{latestUpdate.size}</span>
                </div>
                <Button
                  size="lg"
                  className="w-full md:w-auto shadow-lg shadow-primary/30"
                  onClick={handleUpdateSystem}
                  disabled={isUpdating}
                >
                  <Download className="mr-2 h-4 w-4" />
                  {isUpdating ? `Installing… ${progress}%` : "Install Update"}
                </Button>
              </div>
            )}
          </div>

          {isUpdating && (
            <div className="mt-6 space-y-2">
              <Progress value={progress} className="h-2" />
              <p className="text-xs text-muted-foreground">
                Downloading & applying changes…
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Latest update detailed card */}
      {latestUpdate && !isLatestInstalled && (
        <Card className="border-primary/40 overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-primary via-primary/60 to-primary/20" />
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Star className="h-5 w-5 text-primary fill-primary" />
                    What's new in v{latestUpdate.version}
                  </CardTitle>
                  <Badge className="bg-primary text-primary-foreground">Latest</Badge>
                </div>
                <CardDescription>{latestUpdate.highlight}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-lg border border-border bg-card/50 p-4">
                <h4 className="font-semibold text-sm flex items-center gap-2 mb-3">
                  <Zap className="h-4 w-4 text-primary" />
                  New Features
                  <Badge variant="secondary" className="ml-auto text-xs">
                    {latestUpdate.features.length}
                  </Badge>
                </h4>
                <ul className="space-y-2">
                  {latestUpdate.features.map((f, i) => (
                    <li key={i} className="flex gap-2 text-sm text-muted-foreground">
                      <CheckCircle2 className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-border bg-card/50 p-4">
                <h4 className="font-semibold text-sm flex items-center gap-2 mb-3">
                  <Bug className="h-4 w-4 text-green-500" />
                  Bug Fixes
                  <Badge variant="secondary" className="ml-auto text-xs">
                    {latestUpdate.bugFixes.length}
                  </Badge>
                </h4>
                <ul className="space-y-2">
                  {latestUpdate.bugFixes.map((f, i) => (
                    <li key={i} className="flex gap-2 text-sm text-muted-foreground">
                      <Shield className="h-4 w-4 text-green-500 flex-shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Auto Update Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wifi className="h-5 w-5 text-primary" />
            Automatic Updates
          </CardTitle>
          <CardDescription>Configure how updates are installed</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-4 rounded-lg border border-border bg-card/30">
            <div className="space-y-1">
              <Label htmlFor="auto-update" className="text-base font-medium cursor-pointer">
                Enable Automatic Updates
              </Label>
              <p className="text-sm text-muted-foreground">
                System will update automatically when WiFi is connected
              </p>
            </div>
            <Switch
              id="auto-update"
              checked={autoUpdate}
              onCheckedChange={handleAutoUpdateToggle}
            />
          </div>
        </CardContent>
      </Card>

      {/* Update Timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-5 w-5 text-primary" />
            Version History
          </CardTitle>
          <CardDescription>Timeline of every update we shipped</CardDescription>
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible className="w-full">
            {updates.map((update, index) => {
              const installed = installedVersions.includes(update.version);
              return (
                <AccordionItem key={update.version} value={`v-${index}`}>
                  <AccordionTrigger className="hover:no-underline">
                    <div className="flex items-center gap-3 w-full pr-2">
                      <div
                        className={`h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                          update.isLatest && !installed
                            ? "bg-primary/15 border border-primary/30"
                            : "bg-muted"
                        }`}
                      >
                        {update.isLatest && !installed ? (
                          <Sparkles className="h-4 w-4 text-primary" />
                        ) : (
                          <Package className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex-1 text-left min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold">v{update.version}</span>
                          {update.isLatest && !installed && (
                            <Badge className="text-xs">New</Badge>
                          )}
                          {installed && (
                            <Badge variant="secondary" className="text-xs gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              Installed
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          {update.releaseDate} • {update.size} • {update.highlight}
                        </p>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-4 pt-2 pl-12">
                      {update.features.length > 0 && (
                        <div>
                          <h4 className="font-semibold text-sm flex items-center gap-2 mb-2">
                            <Zap className="h-4 w-4 text-primary" />
                            Features
                          </h4>
                          <ul className="space-y-1.5">
                            {update.features.map((f, i) => (
                              <li
                                key={i}
                                className="flex gap-2 text-sm text-muted-foreground"
                              >
                                <span className="text-primary mt-1">•</span>
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {update.bugFixes.length > 0 && (
                        <div>
                          <h4 className="font-semibold text-sm flex items-center gap-2 mb-2">
                            <Bug className="h-4 w-4 text-green-500" />
                            Bug Fixes
                          </h4>
                          <ul className="space-y-1.5">
                            {update.bugFixes.map((f, i) => (
                              <li
                                key={i}
                                className="flex gap-2 text-sm text-muted-foreground"
                              >
                                <span className="text-green-500 mt-1">•</span>
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </CardContent>
      </Card>
    </div>
  );
}
