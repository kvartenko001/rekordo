import { useTranslation } from "react-i18next";
import { getActiveNiche } from "@/niches";
import { useState, useEffect } from "react";
import { CreditCard, Users, Percent, Crown, Star, Award } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Avatar, AvatarFallback } from "@/shared/ui/avatar";
import { Badge } from "@/shared/ui/badge";
import { supabase } from "@/shared/api/supabase/client";

interface ClientWithCard {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  card_type: string;
  discount_percentage: number;
  card_created_at: string;
}

const cardTiers = [
  {
    type: "silver",
    name: "Silver",
    discount: 5,
    icon: Award,
    gradient: "from-gray-300 via-gray-200 to-gray-400",
    textColor: "text-gray-700",
    borderColor: "border-gray-400",
    bgColor: "bg-gradient-to-br from-gray-100 to-gray-200",
  },
  {
    type: "black",
    name: "Black",
    discount: 10,
    icon: Star,
    gradient: "from-gray-900 via-gray-800 to-black",
    textColor: "text-white",
    borderColor: "border-gray-700",
    bgColor: "bg-gradient-to-br from-gray-800 to-gray-950",
  },
  {
    type: "superior",
    name: "Superior",
    discount: 20,
    icon: Crown,
    gradient: "from-amber-400 via-yellow-500 to-amber-600",
    textColor: "text-amber-900",
    borderColor: "border-amber-500",
    bgColor: "bg-gradient-to-br from-amber-100 to-amber-200",
  },
];

function MembershipCard({ tier, count }: { tier: typeof cardTiers[0]; count: number }) {
  const Icon = tier.icon;
  
  return (
    <div className={`relative w-full aspect-[1.58/1] rounded-xl sm:rounded-2xl bg-gradient-to-br ${tier.gradient} p-4 sm:p-5 md:p-6 shadow-xl`}>
      {/* Decorative circles */}
      <div className="absolute -right-6 -top-6 w-20 sm:w-32 h-20 sm:h-32 rounded-full bg-white/10 pointer-events-none" />
      <div className="absolute right-4 bottom-16 w-20 sm:w-32 h-20 sm:h-32 rounded-full bg-white/5 pointer-events-none" />
      <div className="absolute left-1/3 top-1/2 w-16 sm:w-24 h-16 sm:h-24 rounded-full bg-white/5 pointer-events-none" />
      
      {/* Card content */}
      <div className="relative h-full flex flex-col justify-between">
        <div className="flex justify-between items-start">
          <div>
            <p className={`text-xs sm:text-sm ${tier.textColor} opacity-80`}>Rekordo {getActiveNiche().productSuffix}</p>
            <h3 className={`text-xl sm:text-2xl md:text-3xl font-bold ${tier.textColor}`}>{tier.name} Card</h3>
          </div>
          <Icon className={`h-5 w-5 sm:h-6 sm:w-6 md:h-8 md:w-8 ${tier.textColor}`} />
        </div>
        
        <div className="flex justify-between items-end">
          <div>
            <p className={`text-xs sm:text-sm ${tier.textColor} opacity-70`}>Members</p>
            <p className={`text-2xl sm:text-3xl md:text-4xl font-bold ${tier.textColor}`}>{count}</p>
          </div>
          <div className={`px-4 py-1.5 sm:px-5 sm:py-2 md:px-6 md:py-2.5 rounded-full bg-white/20 backdrop-blur`}>
            <span className={`text-base sm:text-lg md:text-xl font-bold ${tier.textColor} whitespace-nowrap`}>{tier.discount}% OFF</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ClientRow({ client }: { client: ClientWithCard }) {
  const tier = cardTiers.find(t => t.type === client.card_type);
  const getInitials = (name: string) => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  
  return (
    <div className="flex items-center justify-between p-2 sm:p-3 rounded-lg hover:bg-muted/50 transition-colors gap-2">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <Avatar className="h-8 w-8 sm:h-10 sm:w-10 flex-shrink-0">
          <AvatarFallback className="bg-accent text-accent-foreground text-xs sm:text-sm">
            {getInitials(client.name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-xs sm:text-sm truncate">{client.name}</p>
          <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{client.phone || client.email || 'No contact'}</p>
        </div>
      </div>
      <Badge variant="outline" className={`${tier?.bgColor} ${tier?.textColor} border-0 text-[10px] sm:text-xs flex-shrink-0`}>
        {client.discount_percentage}%
      </Badge>
    </div>
  );
}

export default function MembershipCardsPage() {
  const { t } = useTranslation();
  const [clientsByTier, setClientsByTier] = useState<Record<string, ClientWithCard[]>>({
    silver: [],
    black: [],
    superior: [],
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");

  useEffect(() => {
    fetchMembershipData();
  }, []);

  const fetchMembershipData = async () => {
    try {
      const { data, error } = await supabase
        .from('client_cards')
        .select(`
          id,
          card_type,
          discount_percentage,
          created_at,
          clients (
            id,
            name,
            phone,
            email
          )
        `)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching membership data:', error);
        return;
      }

      const grouped: Record<string, ClientWithCard[]> = {
        silver: [],
        black: [],
        superior: [],
      };

      data?.forEach((card: any) => {
        if (card.clients && card.card_type) {
          const clientData: ClientWithCard = {
            id: card.clients.id,
            name: card.clients.name,
            phone: card.clients.phone,
            email: card.clients.email,
            card_type: card.card_type,
            discount_percentage: card.discount_percentage || 0,
            card_created_at: card.created_at,
          };
          
          const tierKey = card.card_type.toLowerCase();
          if (grouped[tierKey]) {
            grouped[tierKey].push(clientData);
          }
        }
      });

      setClientsByTier(grouped);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const totalMembers = Object.values(clientsByTier).flat().length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Loading membership data...</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-4 md:space-y-6 px-1 sm:px-0">
      {/* Header */}
      <div className="flex items-center gap-2 sm:gap-3">
        <CreditCard className="h-5 w-5 sm:h-6 sm:w-6 md:h-8 md:w-8 text-primary flex-shrink-0" />
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl md:text-3xl font-bold text-foreground">{t("pages.loyalty.title")}</h1>
          <p className="text-xs sm:text-sm md:text-base text-muted-foreground">{t("pages.loyalty.members", { count: totalMembers })}</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4 h-auto p-1">
          <TabsTrigger value="overview" className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-2 py-1.5 sm:py-2">Overview</TabsTrigger>
          <TabsTrigger value="silver" className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-2 py-1.5 sm:py-2">Silver</TabsTrigger>
          <TabsTrigger value="black" className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-2 py-1.5 sm:py-2">Black</TabsTrigger>
          <TabsTrigger value="superior" className="text-[10px] sm:text-xs md:text-sm px-1 sm:px-2 py-1.5 sm:py-2">Superior</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4 sm:space-y-6 mt-3 sm:mt-4">
          {/* Card Visualizations */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 md:gap-6">
            {cardTiers.map((tier) => (
              <MembershipCard 
                key={tier.type} 
                tier={tier} 
                count={clientsByTier[tier.type]?.length || 0} 
              />
            ))}
          </div>
          {/* Recent Members */}
          <Card>
            <CardHeader className="pb-2 sm:pb-3 px-3 sm:px-6">
              <CardTitle className="text-sm sm:text-base md:text-lg flex items-center gap-2">
                <Users className="h-4 w-4 sm:h-5 sm:w-5" />
                Recent Members
              </CardTitle>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              {totalMembers === 0 ? (
                <p className="text-center text-muted-foreground py-6 sm:py-8 text-xs sm:text-sm">
                  No membership cards issued yet
                </p>
              ) : (
                <div className="space-y-1">
                  {Object.values(clientsByTier)
                    .flat()
                    .slice(0, 5)
                    .map((client) => (
                      <ClientRow key={client.id} client={client} />
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Individual Tier Tabs */}
        {cardTiers.map((tier) => (
          <TabsContent key={tier.type} value={tier.type} className="space-y-3 sm:space-y-4 mt-3 sm:mt-4">
            <div className="max-w-sm sm:max-w-md mx-auto">
              <MembershipCard tier={tier} count={clientsByTier[tier.type]?.length || 0} />
            </div>

            <Card>
              <CardHeader className="pb-2 sm:pb-3 px-3 sm:px-6">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm sm:text-base md:text-lg flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <tier.icon className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0" />
                    <span className="truncate">{tier.name} Card Holders</span>
                  </CardTitle>
                  <Badge variant="secondary" className="text-[10px] sm:text-xs flex-shrink-0">{clientsByTier[tier.type]?.length || 0}</Badge>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {clientsByTier[tier.type]?.length === 0 ? (
                  <div className="text-center py-8 sm:py-12">
                    <tier.icon className="h-8 w-8 sm:h-12 sm:w-12 mx-auto text-muted-foreground mb-2 sm:mb-3" />
                    <p className="text-muted-foreground text-xs sm:text-sm">No {tier.name} card holders yet</p>
                  </div>
                ) : (
                  <div className="space-y-1 max-h-[350px] sm:max-h-[400px] overflow-y-auto">
                    {clientsByTier[tier.type]?.map((client) => (
                      <ClientRow key={client.id} client={client} />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
