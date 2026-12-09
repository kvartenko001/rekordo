import { useState, useEffect } from "react";
import { formatMoney } from "@/shared/lib/money";
import { format, parseISO } from "date-fns";
import { Pencil, User, Phone, Mail, MessageCircle, Car, Calendar, CreditCard, Coffee, Droplet, Briefcase, Plus, Trash2, Award, Crown, Star } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Avatar, AvatarFallback } from "@/shared/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Button } from "@/shared/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { supabase } from "@/shared/api/supabase/client";
import { toast } from "sonner";
interface Client {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  customer_id: string | null;
  occupation: string | null;
  messenger_app: string | null;
  messenger_username: string | null;
  favorite_coffee: string | null;
  favorite_water: string | null;
  work_preferences: string | null;
  tags: string[] | null;
  created_at: string;
}

interface ClientCertificate {
  id: number;
  client_id: number;
  certificate_number: string | null;
  amount: number | null;
  appointments: number | null;
  created_at: string;
}

interface ClientCard {
  id: number;
  client_id: number;
  card_type: string | null;
  discount_percentage: number | null;
  created_at: string;
}

interface ClientVisit {
  id: number;
  client_id: number;
  visit_date: string | null;
  service_type: string | null;
  cost: number | null;
  created_at: string;
}

interface Vehicle {
  id: number;
  brand: string;
  model: string;
  year: number | null;
  license_plate: string;
  color: string | null;
  vin: string | null;
  owner_id: number | null;
  created_at: string;
}

interface ClientProfileDialogProps {
  client: Client;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClientUpdated: () => void;
  onEdit?: () => void;
}

const CARD_TIERS = [
  { type: 'silver', name: 'Silver', discount: 5, icon: Award, bgColor: 'bg-gray-100', textColor: 'text-gray-700' },
  { type: 'black', name: 'Black', discount: 10, icon: Crown, bgColor: 'bg-gray-900', textColor: 'text-white' },
  { type: 'superior', name: 'Superior', discount: 15, icon: Star, bgColor: 'bg-amber-100', textColor: 'text-amber-700' },
];

export function ClientProfileDialog({ client, open, onOpenChange, onClientUpdated, onEdit }: ClientProfileDialogProps) {
  const [certificates, setCertificates] = useState<ClientCertificate[]>([]);
  const [cards, setCards] = useState<ClientCard[]>([]);
  const [visits, setVisits] = useState<ClientVisit[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCardType, setSelectedCardType] = useState<string>("");
  const [isAssigningCard, setIsAssigningCard] = useState(false);

  useEffect(() => {
    if (open && client) {
      fetchClientDetails();
    }
  }, [open, client]);

  const fetchClientDetails = async () => {
    try {
      setLoading(true);
      
      const [certificatesRes, cardsRes, visitsRes, vehiclesRes] = await Promise.all([
        supabase.from('client_certificates').select('*').eq('client_id', client.id),
        supabase.from('client_cards').select('*').eq('client_id', client.id),
        supabase.from('client_visits_archive').select('*').eq('client_id', client.id).limit(10),
        supabase.from('vehicles').select('*').eq('owner_id', client.id)
      ]);

      if (certificatesRes.error) throw certificatesRes.error;
      if (cardsRes.error) throw cardsRes.error;
      if (visitsRes.error) throw visitsRes.error;
      if (vehiclesRes.error) throw vehiclesRes.error;

      setCertificates(certificatesRes.data || []);
      setCards(cardsRes.data || []);
      setVisits(visitsRes.data || []);
      setVehicles(vehiclesRes.data || []);
    } catch (error) {
      console.error('Error fetching client details:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAssignCard = async () => {
    if (!selectedCardType) {
      toast.error("Please select a card type");
      return;
    }

    const tier = CARD_TIERS.find(t => t.type === selectedCardType);
    if (!tier) return;

    setIsAssigningCard(true);
    try {
      // Enforce one card per client: remove any existing card first
      const { error: delError } = await supabase
        .from('client_cards')
        .delete()
        .eq('client_id', client.id);
      if (delError) throw delError;

      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from('client_cards').insert({
        client_id: client.id,
        card_type: selectedCardType,
        discount_percentage: tier.discount,
        user_id: user?.id,
      });

      if (error) throw error;

      toast.success(
        cards.length > 0
          ? `Replaced with ${tier.name} card`
          : `${tier.name} card assigned successfully`
      );
      setSelectedCardType("");
      fetchClientDetails();
      onClientUpdated();
    } catch (error) {
      console.error('Error assigning card:', error);
      toast.error("Failed to assign card");
    } finally {
      setIsAssigningCard(false);
    }
  };


  const handleRemoveCard = async (cardId: number, cardType: string) => {
    try {
      const { error } = await supabase.from('client_cards').delete().eq('id', cardId);
      if (error) throw error;

      toast.success(`${cardType} card removed`);
      fetchClientDetails();
      onClientUpdated();
    } catch (error) {
      console.error('Error removing card:', error);
      toast.error("Failed to remove card");
    }
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  const getTotalSpent = () => {
    return visits.reduce((sum, visit) => sum + (visit.cost || 0), 0);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[95vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-3">
            <Avatar className="h-12 w-12">
              <AvatarFallback className="bg-accent text-accent-foreground">
                {getInitials(client.name)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <h2 className="text-2xl font-bold text-foreground">{client.name}</h2>
              <p className="text-muted-foreground">
                Customer ID: {client.customer_id || `CUST${String(client.id).padStart(4, '0')}`}
              </p>
            </div>
            {onEdit && (
              <Button variant="outline" size="sm" className="gap-2 mr-6" onClick={onEdit}>
                <Pencil className="h-4 w-4" />Edit
              </Button>
            )}
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="personal" className="w-full">
          <TabsList className="grid w-full grid-cols-4 h-auto">
            <TabsTrigger value="personal" className="text-xs px-2 py-1.5">Personal Info</TabsTrigger>
            <TabsTrigger value="vehicles" className="text-xs px-2 py-1.5">Vehicles</TabsTrigger>
            <TabsTrigger value="visits" className="text-xs px-2 py-1.5">Visit History</TabsTrigger>
            <TabsTrigger value="cards" className="text-xs px-2 py-1.5">Cards</TabsTrigger>
          </TabsList>

          {/* Personal Information Tab */}
          <TabsContent value="personal" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Contact Information */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Phone className="h-5 w-5" />
                    <span>Contact Information</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center space-x-3">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      <span className="text-foreground">{client.phone || 'N/A'}</span>
                    </div>
                    {client.email && (
                      <div className="flex items-center space-x-3">
                        <Mail className="h-4 w-4 text-muted-foreground" />
                        <span className="text-foreground">{client.email}</span>
                      </div>
                    )}
                    {client.messenger_app && (
                      <div className="flex items-center space-x-3">
                        <MessageCircle className="h-4 w-4 text-muted-foreground" />
                        <span className="text-foreground">
                          {client.messenger_app}: {client.messenger_username || 'N/A'}
                        </span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Occupation & Preferences */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Briefcase className="h-5 w-5" />
                    <span>Work & Preferences</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {client.occupation && (
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Occupation</p>
                      <p className="text-foreground">{client.occupation}</p>
                    </div>
                  )}
                  {client.work_preferences && (
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Work Preferences</p>
                      <p className="text-foreground">{client.work_preferences}</p>
                    </div>
                  )}
                  {client.favorite_coffee && (
                    <div className="flex items-center space-x-2">
                      <Coffee className="h-4 w-4 text-muted-foreground" />
                      <span className="text-foreground">{client.favorite_coffee}</span>
                    </div>
                  )}
                  {client.favorite_water && (
                    <div className="flex items-center space-x-2">
                      <Droplet className="h-4 w-4 text-muted-foreground" />
                      <span className="text-foreground">{client.favorite_water}</span>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Statistics */}
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Calendar className="h-5 w-5" />
                    <span>Client Statistics</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="text-center p-2 sm:p-3 bg-muted rounded-lg">
                      <p className="text-lg sm:text-2xl font-bold text-accent">{visits.length}</p>
                      <p className="text-xs sm:text-sm text-muted-foreground">Total Visits</p>
                    </div>
                    <div className="text-center p-2 sm:p-3 bg-muted rounded-lg">
                      <p className="text-lg sm:text-2xl font-bold text-accent">{formatMoney(Number(getTotalSpent()) || 0)}</p>
                      <p className="text-xs sm:text-sm text-muted-foreground">Total Spent</p>
                    </div>
                    <div className="text-center p-2 sm:p-3 bg-muted rounded-lg">
                      <p className="text-lg sm:text-2xl font-bold text-accent">{vehicles.length}</p>
                      <p className="text-xs sm:text-sm text-muted-foreground">Vehicles</p>
                    </div>
                    <div className="text-center p-2 sm:p-3 bg-muted rounded-lg">
                      <p className="text-lg sm:text-2xl font-bold text-accent">{cards.length}</p>
                      <p className="text-xs sm:text-sm text-muted-foreground">Active Cards</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Vehicles Tab */}
          <TabsContent value="vehicles" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {vehicles.length === 0 ? (
                <div className="col-span-2 text-center py-8">
                  <Car className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No vehicles registered</p>
                </div>
              ) : (
                vehicles.map((vehicle) => (
                  <Card key={vehicle.id}>
                    <CardHeader>
                      <CardTitle className="flex items-center space-x-2">
                        <Car className="h-5 w-5" />
                        <span>{vehicle.brand} {vehicle.model}</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-sm font-medium text-muted-foreground">Year</p>
                          <p className="text-foreground">{vehicle.year || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-muted-foreground">License Plate</p>
                          <p className="text-foreground">{vehicle.license_plate}</p>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-muted-foreground">Color</p>
                          <p className="text-foreground">{vehicle.color || 'N/A'}</p>
                        </div>
                        {vehicle.vin && (
                          <div>
                            <p className="text-sm font-medium text-muted-foreground">VIN</p>
                            <p className="text-foreground font-mono text-xs">{vehicle.vin}</p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          {/* Visit History Tab */}
          <TabsContent value="visits" className="space-y-6">
            {visits.length === 0 ? (
              <div className="text-center py-8">
                <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No visit history</p>
              </div>
            ) : (
              <div className="space-y-4">
                {visits.map((visit) => (
                  <Card key={visit.id}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-semibold text-foreground">{visit.service_type || 'Service'}</h4>
                          <p className="text-sm text-muted-foreground">
                            {visit.visit_date ? format(parseISO(visit.visit_date), 'PPP') : 'N/A'}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold text-foreground">{formatMoney(Number(visit.cost || 0) || 0)}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Cards Tab */}
          <TabsContent value="cards" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Client Cards */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <CreditCard className="h-5 w-5" />
                    <span>Membership Cards</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Assign New Card */}
                  <div className="flex gap-2">
                    <Select value={selectedCardType} onValueChange={setSelectedCardType}>
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Select card type" />
                      </SelectTrigger>
                      <SelectContent>
                        {CARD_TIERS.map((tier) => {
                          const Icon = tier.icon;
                          const isCurrent = cards[0]?.card_type === tier.type;
                          return (
                            <SelectItem
                              key={tier.type}
                              value={tier.type}
                              disabled={isCurrent}
                            >
                              <div className="flex items-center gap-2">
                                <Icon className="h-4 w-4" />
                                <span>{tier.name}</span>
                                <span className="text-muted-foreground">({tier.discount}% off)</span>
                                {isCurrent && <span className="text-xs text-muted-foreground">(current)</span>}
                              </div>
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <Button
                      onClick={handleAssignCard}
                      disabled={!selectedCardType || isAssigningCard}
                      size="sm"
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      {cards.length > 0 ? 'Replace' : 'Assign'}
                    </Button>

                  </div>

                  {/* Current Cards */}
                  {cards.length === 0 ? (
                    <p className="text-muted-foreground text-center py-4">No membership cards assigned</p>
                  ) : (
                    <div className="space-y-3">
                      {cards.map((card) => {
                        const tier = CARD_TIERS.find(t => t.type === card.card_type);
                        const Icon = tier?.icon || CreditCard;
                        return (
                          <div 
                            key={card.id} 
                            className={`p-3 rounded-lg flex items-center justify-between ${tier?.bgColor || 'bg-muted'}`}
                          >
                            <div className="flex items-center gap-2">
                              <Icon className={`h-5 w-5 ${tier?.textColor || 'text-foreground'}`} />
                              <span className={`font-medium capitalize ${tier?.textColor || 'text-foreground'}`}>
                                {card.card_type || 'Card'}
                              </span>
                              <Badge variant="secondary">{card.discount_percentage || 0}% off</Badge>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveCard(card.id, card.card_type || 'Card')}
                              className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Certificates */}
              <Card>
                <CardHeader>
                  <CardTitle>Certificates</CardTitle>
                </CardHeader>
                <CardContent>
                  {certificates.length === 0 ? (
                    <p className="text-muted-foreground">No certificates</p>
                  ) : (
                    <div className="space-y-3">
                      {certificates.map((cert) => (
                        <div key={cert.id} className="p-3 bg-muted rounded-lg">
                          <div className="flex justify-between">
                            <span className="font-medium">{cert.certificate_number || 'Certificate'}</span>
                            <span className="text-accent font-bold">{formatMoney(Number(cert.amount || 0) || 0)}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {cert.appointments || 0} appointments used
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
