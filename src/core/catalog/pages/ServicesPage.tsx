import { useTranslation } from "react-i18next";
import React, { useState, useEffect } from 'react';
import { Plus, Grid, List, Search, Filter } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { supabase } from '@/shared/api/supabase/client';
import { ServicesTable } from '@/core/catalog/components/ServicesTable';
import { ServicesCards } from '@/core/catalog/components/ServicesCards';
import { CreateServiceDialog } from '@/core/catalog/components/CreateServiceDialog';
import { ServiceDetailDialog } from '@/core/catalog/components/ServiceDetailDialog';
import { toast } from 'sonner';

export interface Service {
  id: number;
  name: string;
  category: string | null;
  price: number | null;
  duration_minutes: number | null;
  description: string | null;
  created_at: string;
  is_active?: boolean | null;
  step_instructions?: string | null;
  cost_breakdown?: { total_cost?: number; profit_margin?: number; media?: { url: string; type: string; name: string }[] } | null;
}

export default function ServicesPage() {
  const { t } = useTranslation();
  const [services, setServices] = useState<Service[]>([]);
  const [filteredServices, setFilteredServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [isDetailDialogOpen, setIsDetailDialogOpen] = useState(false);

  const categories = ['all', 'Exterior', 'Interior', 'Engine', 'Protection', 'Upgrade', 'Maintenance'];

  useEffect(() => {
    fetchServices();
  }, []);

  useEffect(() => {
    filterServices();
  }, [services, searchQuery, categoryFilter]);

  const fetchServices = async () => {
    try {
      const { data, error } = await supabase
        .from('services')
        .select('*')
        .order('name');

      if (error) throw error;
      
      setServices((data || []) as unknown as Service[]);
    } catch (error) {
      console.error('Error fetching services:', error);
      toast.error('Failed to fetch services');
    } finally {
      setLoading(false);
    }
  };

  const filterServices = () => {
    let filtered = services;

    if (searchQuery) {
      filtered = filtered.filter(service =>
        service.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        service.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        service.category?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    if (categoryFilter !== 'all') {
      filtered = filtered.filter(service => service.category === categoryFilter);
    }

    setFilteredServices(filtered);
  };

  const handleServiceClick = (service: Service) => {
    setSelectedService(service);
    setIsDetailDialogOpen(true);
  };

  const handleServiceCreated = () => {
    fetchServices();
    setIsCreateDialogOpen(false);
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/4"></div>
          <div className="h-4 bg-muted rounded w-1/2"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-48 bg-muted rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">{t("pages.services.title")}</h1>
          <p className="text-muted-foreground">
            {t("pages.services.subtitle")}
          </p>
        </div>
        <Button onClick={() => setIsCreateDialogOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Add Service
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
          <Input
            placeholder="Search services..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-full sm:w-48">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent>
            {categories.map(category => (
              <SelectItem key={category} value={category}>
                {category === 'all' ? 'All Categories' : category}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Services Display */}
      <Tabs defaultValue="cards" className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="cards" className="gap-2">
            <Grid className="h-4 w-4" />
            Cards
          </TabsTrigger>
          <TabsTrigger value="table" className="gap-2">
            <List className="h-4 w-4" />
            Table
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cards" className="mt-6">
          <ServicesCards 
            services={filteredServices} 
            onServiceClick={handleServiceClick}
          />
        </TabsContent>

        <TabsContent value="table" className="mt-6">
          <ServicesTable 
            services={filteredServices} 
            onServiceClick={handleServiceClick}
          />
        </TabsContent>
      </Tabs>

      {/* Dialogs */}
      <CreateServiceDialog 
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onServiceCreated={handleServiceCreated}
      />

      {selectedService && (
        <ServiceDetailDialog
          service={selectedService}
          open={isDetailDialogOpen}
          onOpenChange={setIsDetailDialogOpen}
          onServiceUpdated={fetchServices}
        />
      )}
    </div>
  );
}