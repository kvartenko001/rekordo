import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { CreditCard, MessageSquare, Instagram, Facebook, Linkedin, MessageCircle, Smartphone, Briefcase } from "lucide-react";
import { useToast } from "@/shared/hooks/use-toast";

interface Integration {
  id: string;
  name: string;
  description: string;
  icon: React.ElementType;
  category: "payment" | "messenger" | "social" | "business";
  regions?: string[];
  connected: boolean;
}

export default function IntegrationsSettings() {
  const { toast } = useToast();
  const [integrations, setIntegrations] = useState<Integration[]>([
    {
      id: "monobank",
      name: "Monobank",
      description: "Connect your Monobank account to track payments automatically",
      icon: CreditCard,
      category: "payment",
      regions: ["Ukraine"],
      connected: false,
    },
    {
      id: "stripe",
      name: "Stripe",
      description: "Accept payments via Stripe payment gateway",
      icon: CreditCard,
      category: "payment",
      connected: false,
    },
    {
      id: "paypal",
      name: "PayPal",
      description: "Process payments through PayPal",
      icon: CreditCard,
      category: "payment",
      connected: false,
    },
    {
      id: "instagram",
      name: "Instagram",
      description: "Connect Instagram to communicate with customers",
      icon: Instagram,
      category: "social",
      connected: false,
    },
    {
      id: "facebook",
      name: "Facebook",
      description: "Sync your Facebook page and messages",
      icon: Facebook,
      category: "social",
      connected: false,
    },
    {
      id: "whatsapp",
      name: "WhatsApp Business",
      description: "Integrate WhatsApp for customer communication",
      icon: MessageCircle,
      category: "messenger",
      connected: false,
    },
    {
      id: "telegram",
      name: "Telegram",
      description: "Connect Telegram bot for notifications and chat",
      icon: MessageSquare,
      category: "messenger",
      connected: false,
    },
    {
      id: "viber",
      name: "Viber",
      description: "Use Viber for customer messaging",
      icon: Smartphone,
      category: "messenger",
      regions: ["Ukraine", "Eastern Europe"],
      connected: false,
    },
    {
      id: "zapier",
      name: "Zapier",
      description: "Automate workflows with 5000+ apps",
      icon: Briefcase,
      category: "business",
      connected: false,
    },
  ]);

  const handleToggleConnection = (integrationId: string) => {
    setIntegrations(prev =>
      prev.map(integration =>
        integration.id === integrationId
          ? { ...integration, connected: !integration.connected }
          : integration
      )
    );

    const integration = integrations.find(i => i.id === integrationId);
    if (integration) {
      toast({
        title: integration.connected ? "Disconnected" : "Connected",
        description: `${integration.name} has been ${integration.connected ? "disconnected" : "connected"} successfully.`,
      });
    }
  };

  const categories = [
    { key: "payment", label: "Payment Systems", icon: CreditCard },
    { key: "messenger", label: "Messengers", icon: MessageSquare },
    { key: "social", label: "Social Media", icon: Instagram },
    { key: "business", label: "Business Tools", icon: Briefcase },
  ] as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Integrations</CardTitle>
        <CardDescription>
          Connect your business tools, payment systems, and communication channels
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        {categories.map(category => {
          const categoryIntegrations = integrations.filter(
            i => i.category === category.key
          );

          if (categoryIntegrations.length === 0) return null;

          return (
            <div key={category.key} className="space-y-4">
              <div className="flex items-center gap-2">
                <category.icon className="h-5 w-5 text-primary" />
                <h3 className="text-lg font-semibold">{category.label}</h3>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {categoryIntegrations.map(integration => {
                  const Icon = integration.icon;
                  return (
                    <Card key={integration.id} className="relative">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-primary/10">
                              <Icon className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                              <CardTitle className="text-base">{integration.name}</CardTitle>
                              {integration.regions && (
                                <div className="flex gap-1 mt-1">
                                  {integration.regions.map(region => (
                                    <Badge key={region} variant="secondary" className="text-xs">
                                      {region}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                          <Badge
                            variant={integration.connected ? "default" : "outline"}
                            className="text-xs"
                          >
                            {integration.connected ? "Connected" : "Not Connected"}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <CardDescription className="text-sm">
                          {integration.description}
                        </CardDescription>
                        <Button
                          variant={integration.connected ? "outline" : "default"}
                          size="sm"
                          className="w-full"
                          onClick={() => handleToggleConnection(integration.id)}
                        >
                          {integration.connected ? "Disconnect" : "Connect"}
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
