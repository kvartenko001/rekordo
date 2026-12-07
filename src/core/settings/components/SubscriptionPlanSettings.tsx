import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Check, TrendingUp } from "lucide-react";

export default function SubscriptionPlanSettings() {
  // Mock data - will be replaced with actual Supabase data
  const currentPlan = "Professional";
  
  const plans = [
    {
      id: "1",
      name: "Starter",
      price: 19,
      features: [],
      isPopular: false
    },
    {
      id: "2",
      name: "Professional",
      price: 49,
      features: [],
      isPopular: true
    },
    {
      id: "3",
      name: "Business",
      price: 99,
      features: [],
      isPopular: false
    },
    {
      id: "4",
      name: "Enterprise",
      price: 149,
      features: [],
      isPopular: false
    }
  ];

  const handleChangePlan = (planName: string) => {
    console.log("Changing to plan:", planName);
    // Will implement plan change logic
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Current Subscription
          </CardTitle>
          <CardDescription>
            You are currently on the <span className="font-semibold text-foreground">{currentPlan}</span> plan
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {plans.map((plan) => {
          const isCurrent = plan.name === currentPlan;
          const isUpgrade = plan.price > (plans.find(p => p.name === currentPlan)?.price || 0);
          const isDowngrade = plan.price < (plans.find(p => p.name === currentPlan)?.price || 0);

          return (
            <Card
              key={plan.id}
              className={`relative ${
                isCurrent ? "border-primary border-2" : ""
              } ${plan.isPopular ? "shadow-lg" : ""}`}
            >
              {plan.isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-primary text-primary-foreground">Popular</Badge>
                </div>
              )}
              
              <CardHeader>
                <CardTitle className="text-xl">{plan.name}</CardTitle>
                <div className="mt-4">
                  <span className="text-4xl font-bold">${plan.price}</span>
                  <span className="text-muted-foreground">/month</span>
                </div>
              </CardHeader>
              
              <CardContent className="space-y-4">
                {plan.features.length > 0 ? (
                  <ul className="space-y-2">
                    {plan.features.map((feature, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm">
                        <Check className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Features will be added soon
                  </p>
                )}
                
                <Button
                  variant={isCurrent ? "secondary" : "default"}
                  className="w-full"
                  disabled={isCurrent}
                  onClick={() => handleChangePlan(plan.name)}
                >
                  {isCurrent ? "Current Plan" : isUpgrade ? "Upgrade" : "Downgrade"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}