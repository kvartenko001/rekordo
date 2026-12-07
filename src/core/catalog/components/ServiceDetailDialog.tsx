import React, { useState } from 'react';
import { Clock, DollarSign, Edit, Save, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import { Label } from '@/shared/ui/label';
import { supabase } from '@/shared/api/supabase/client';
import { toast } from 'sonner';
import { Service } from '@/core/catalog/pages/ServicesPage';

interface ServiceDetailDialogProps {
  service: Service;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onServiceUpdated: () => void;
}

export function ServiceDetailDialog({ service, open, onOpenChange, onServiceUpdated }: ServiceDetailDialogProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedService, setEditedService] = useState(service);
  const [loading, setLoading] = useState(false);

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

  const handleSave = async () => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('services')
        .update({
          name: editedService.name,
          category: editedService.category,
          price: editedService.price,
          duration_minutes: editedService.duration_minutes,
          description: editedService.description,
        })
        .eq('id', service.id);

      if (error) throw error;

      toast.success('Service updated successfully');
      setIsEditing(false);
      onServiceUpdated();
    } catch (error) {
      console.error('Error updating service:', error);
      toast.error('Failed to update service');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <DialogTitle className="text-xl font-bold text-foreground">
              {isEditing ? (
                <Input
                  value={editedService.name}
                  onChange={(e) => setEditedService({...editedService, name: e.target.value})}
                  className="text-xl font-bold"
                />
              ) : (
                service.name
              )}
            </DialogTitle>
            <div className="flex items-center gap-4 mt-2">
              <Badge className={getCategoryColor(service.category)}>
                {service.category || 'General'}
              </Badge>
              <div className="flex items-center text-sm text-muted-foreground">
                <Clock className="h-4 w-4 mr-1" />
                {isEditing ? (
                  <Input
                    type="number"
                    value={editedService.duration_minutes || 0}
                    onChange={(e) => setEditedService({...editedService, duration_minutes: parseInt(e.target.value) || null})}
                    className="w-20 h-6 text-sm"
                  />
                ) : (
                  service.duration_minutes || 0
                )} min
              </div>
              <div className="flex items-center text-lg font-bold text-foreground">
                <DollarSign className="h-5 w-5 mr-1" />
                {isEditing ? (
                  <Input
                    type="number"
                    step="0.01"
                    value={editedService.price || 0}
                    onChange={(e) => setEditedService({...editedService, price: parseFloat(e.target.value) || null})}
                    className="w-24 h-6 text-lg font-bold"
                  />
                ) : (
                  service.price || 0
                )}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            {isEditing ? (
              <>
                <Button onClick={handleSave} disabled={loading} className="gap-2">
                  <Save className="h-4 w-4" />
                  Save
                </Button>
                <Button variant="outline" onClick={() => setIsEditing(false)} className="gap-2">
                  <X className="h-4 w-4" />
                  Cancel
                </Button>
              </>
            ) : (
              <Button onClick={() => setIsEditing(true)} className="gap-2">
                <Edit className="h-4 w-4" />
                Edit
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Service Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isEditing ? (
                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={editedService.description || ''}
                    onChange={(e) => setEditedService({...editedService, description: e.target.value})}
                    placeholder="Service description..."
                    rows={3}
                  />
                </div>
              ) : (
                <div>
                  <Label className="text-muted-foreground">Description</Label>
                  <p className="text-foreground mt-1">
                    {service.description || 'No description available'}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div>
                  <Label className="text-muted-foreground">Duration</Label>
                  <p className="text-foreground font-medium">{service.duration_minutes || 0} minutes</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Price</Label>
                  <p className="text-foreground font-medium">${service.price || 0}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Category</Label>
                  <p className="text-foreground font-medium">{service.category || 'General'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Created</Label>
                  <p className="text-foreground font-medium">
                    {new Date(service.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </DialogContent>
    </Dialog>
  );
}
