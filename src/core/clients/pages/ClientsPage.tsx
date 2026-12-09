import { useTranslation } from "react-i18next";
import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Plus, User, Phone, Mail, MessageCircle, Eye, Edit, Grid, List } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { Avatar, AvatarFallback } from "@/shared/ui/avatar";
import { supabase } from "@/shared/api/supabase/client";
import { ClientProfileDialog } from "@/core/clients/components/ClientProfileDialog";
import { CreateClientForm, type ClientRow } from "@/core/clients/components/CreateClientForm";
import { ClientsTable } from "@/core/clients/components/ClientsTable";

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

export default function ClientsPage() {
  const { t } = useTranslation();
  const [clients, setClients] = useState<Client[]>([]);
  const [filteredClients, setFilteredClients] = useState<Client[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [params, setParams] = useSearchParams();
  // Other screens link here with ?open=<client id> to show that client's card.
  useEffect(() => {
    const id = Number(params.get("open"));
    if (!id || !clients.length) return;
    const c = clients.find((x) => x.id === id);
    if (c) { setSelectedClient(c); setIsProfileModalOpen(true); }
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, params]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  useEffect(() => {
    fetchClients();
  }, []);

  useEffect(() => {
    filterClients();
  }, [searchTerm, clients]);

  const fetchClients = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setClients(data || []);
    } catch (error) {
      console.error('Error fetching clients:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterClients = () => {
    if (!searchTerm) {
      setFilteredClients(clients);
      return;
    }

    const filtered = clients.filter(client =>
      client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      client.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      client.phone?.includes(searchTerm) ||
      client.customer_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      client.occupation?.toLowerCase().includes(searchTerm.toLowerCase())
    );
    setFilteredClients(filtered);
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  const handleViewProfile = (client: Client) => {
    setSelectedClient(client);
    setIsProfileModalOpen(true);
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-3xl font-bold text-foreground">{t("pages.clients.title")}</h1>
          <p className="text-sm md:text-base text-muted-foreground">{t("pages.clients.subtitle")}</p>
        </div>
        <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
          <DialogTrigger asChild>
            <Button className="bg-accent text-accent-foreground hover:bg-accent/90 w-full sm:w-auto">
              <Plus className="h-4 w-4 mr-2" />
              New Client
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto mx-4">
            <DialogHeader>
              <DialogTitle>Create New Client</DialogTitle>
              <DialogDescription>
                Add a new client to your database
              </DialogDescription>
            </DialogHeader>
            <CreateClientForm 
              onSuccess={() => {
                setIsCreateModalOpen(false);
                fetchClients();
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search clients..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <Badge variant="outline" className="text-xs">{filteredClients.length} clients</Badge>
          <div className="flex items-center border rounded-lg p-1">
            <Button
              size="sm"
              variant={viewMode === 'cards' ? 'default' : 'ghost'}
              onClick={() => setViewMode('cards')}
              className="h-7 px-2"
            >
              <Grid className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant={viewMode === 'table' ? 'default' : 'ghost'}
              onClick={() => setViewMode('table')}
              className="h-7 px-2"
            >
              <List className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Client Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <p className="text-muted-foreground text-sm">Loading clients...</p>
        </div>
      ) : filteredClients.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12">
          <User className="h-10 w-10 text-muted-foreground mb-3" />
          <h3 className="text-base font-medium text-foreground mb-2">No clients found</h3>
          <p className="text-sm text-muted-foreground mb-4 text-center">
            {searchTerm ? "No clients match your search" : "Add your first client"}
          </p>
          {!searchTerm && (
            <Button size="sm" onClick={() => setIsCreateModalOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Client
            </Button>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
          <ClientsTable clients={filteredClients} onViewProfile={handleViewProfile} onEdit={setEditing} />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          {filteredClients.map((client) => (
            <Card 
              key={client.id} 
              className="hover:shadow-lg transition-shadow cursor-pointer"
              onClick={() => handleViewProfile(client)}
            >
              <CardHeader className="pb-2 p-3 md:p-4">
                <div className="flex items-center gap-3">
                  <Avatar className="h-10 w-10 flex-shrink-0">
                    <AvatarFallback className="bg-accent text-accent-foreground text-sm">
                      {getInitials(client.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-sm md:text-base text-foreground truncate">{client.name}</CardTitle>
                    <CardDescription className="text-xs truncate">
                      ID: {client.customer_id || `CUST${String(client.id).padStart(4, '0')}`}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-3 pt-0 md:p-4 md:pt-0 space-y-2">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs md:text-sm">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                    <span className="text-foreground truncate">{client.phone || 'N/A'}</span>
                  </div>
                  {client.email && (
                    <div className="flex items-center gap-2 text-xs md:text-sm">
                      <Mail className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                      <span className="text-foreground truncate">{client.email}</span>
                    </div>
                  )}
                </div>

                {/* Tags */}
                {client.tags && client.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {client.tags.slice(0, 2).map((tag, index) => (
                      <Badge key={index} variant="secondary" className="text-xs px-1.5 py-0">
                        {tag}
                      </Badge>
                    ))}
                    {client.tags.length > 2 && (
                      <Badge variant="outline" className="text-xs px-1.5 py-0">
                        +{client.tags.length - 2}
                      </Badge>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Client Profile Modal */}
      {selectedClient && (
        <ClientProfileDialog
          client={selectedClient}
          open={isProfileModalOpen}
          onOpenChange={setIsProfileModalOpen}
          onClientUpdated={fetchClients}
          onEdit={() => { setIsProfileModalOpen(false); setEditing(selectedClient); }}
        />
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit client</DialogTitle>
            <DialogDescription>{editing?.name}</DialogDescription>
          </DialogHeader>
          {editing && (
            <CreateClientForm
              key={editing.id}
              client={editing as unknown as ClientRow}
              onSuccess={() => { setEditing(null); fetchClients(); }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
