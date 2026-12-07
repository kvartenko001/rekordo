import React from 'react';
import { Clock, DollarSign, Wrench, Eye } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Service } from '@/core/catalog/pages/ServicesPage';

interface ServicesCardsProps {
  services: Service[];
  onServiceClick: (service: Service) => void;
}

export function ServicesCards({ services, onServiceClick }: ServicesCardsProps) {
  const getCategoryColor = (category: string | null) => {
    if (!category) return 'bg-gray-100 text-gray-800';
    const colors: Record<string, string> = {
      'Exterior': 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
      'Interior': 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
      'Engine': 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
      'Protection': 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300',
      'Upgrade': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
      'Maintenance': 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300',
    };
    return colors[category] || 'bg-gray-100 text-gray-800';
  };

  if (services.length === 0) {
    return (
      <div className="text-center py-12">
        <Wrench className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-2">No services found</h3>
        <p className="text-muted-foreground">Try adjusting your search or filter criteria</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
      {services.map((service) => (
        <Card key={service.id} className="hover:shadow-lg transition-shadow cursor-pointer group">
          <CardHeader className="space-y-3">
            <div className="flex items-start justify-between">
              <Badge className={getCategoryColor(service.category)}>
                {service.category || 'General'}
              </Badge>
              {service.duration_minutes && (
                <div className="flex items-center text-sm text-muted-foreground">
                  <Clock className="h-4 w-4 mr-1" />
                  {service.duration_minutes}min
                </div>
              )}
            </div>
            <div>
              <CardTitle className="text-lg font-semibold text-foreground group-hover:text-accent transition-colors">
                {service.name}
              </CardTitle>
              <CardDescription className="line-clamp-2 mt-1">
                {service.description || 'Professional automotive service'}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center text-2xl font-bold text-foreground">
                <DollarSign className="h-5 w-5 mr-1" />
                {service.price || 0}
              </div>
            </div>

            <div className="pt-2">
              <Button 
                variant="outline" 
                className="w-full gap-2"
                onClick={() => onServiceClick(service)}
              >
                <Eye className="h-4 w-4" />
                View Details
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
