import React from 'react';
import { formatMoney } from "@/shared/lib/money";
import { Eye } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Service } from '@/core/catalog/pages/ServicesPage';

interface ServicesTableProps {
  services: Service[];
  onServiceClick: (service: Service) => void;
}

export function ServicesTable({ services, onServiceClick }: ServicesTableProps) {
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
        <h3 className="text-lg font-medium text-foreground mb-2">No services found</h3>
        <p className="text-muted-foreground">Try adjusting your search or filter criteria</p>
      </div>
    );
  }

  return (
    <div className="border rounded-lg">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Service Name</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Duration</TableHead>
            <TableHead>Price</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {services.map((service) => (
            <TableRow key={service.id} className="hover:bg-muted/50">
              <TableCell>
                <div>
                  <div className="font-medium text-foreground">{service.name}</div>
                  <div className="text-sm text-muted-foreground line-clamp-1">
                    {service.description || 'Professional automotive service'}
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <Badge className={getCategoryColor(service.category)}>
                  {service.category || 'General'}
                </Badge>
              </TableCell>
              <TableCell className="text-foreground">
                {service.duration_minutes || 0} min
              </TableCell>
              <TableCell className="font-medium text-foreground">
                {formatMoney(Number(service.price || 0) || 0)}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onServiceClick(service)}
                  className="gap-2"
                >
                  <Eye className="h-4 w-4" />
                  View
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
