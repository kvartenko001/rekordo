import React, { useRef, useState } from 'react';
import { formatMoney } from "@/shared/lib/money";
import { Upload, X, Image, Video } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { supabase } from '@/shared/api/supabase/client';
import { orgFilePath } from '@/shared/api/org';
import { toast } from 'sonner';

interface CreateServiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onServiceCreated: () => void;
}

const predefinedServices = [
  {
    name: 'Car Wash',
    category: 'Exterior',
    price: 25,
    duration_min: 45,
    description: 'Basic exterior car wash with soap, rinse, and dry',
    materials: [
      { name: 'Active Foam', quantity: '100ml', unit_cost: 0.65, total_cost: 0.65 },
      { name: 'Car Shampoo', quantity: '50ml', unit_cost: 0.30, total_cost: 0.30 },
      { name: 'Microfiber Cloths', quantity: '2 pieces', unit_cost: 2.00, total_cost: 4.00 }
    ],
    cost_breakdown: { material_cost: 4.95, labor_cost: 15.00, overhead: 5.00, total_cost: 24.95, profit_margin: 0.05 },
    step_instructions: '1. Pre-rinse vehicle\n2. Apply active foam and let sit for 5 minutes\n3. Rinse thoroughly\n4. Wash with car shampoo\n5. Final rinse\n6. Dry with microfiber cloths'
  },
  {
    name: 'Polishing',
    category: 'Exterior',
    price: 85,
    duration_min: 120,
    description: 'Professional paint polishing to restore shine and remove minor scratches',
    materials: [
      { name: 'Polish Compound', quantity: '150ml', unit_cost: 1.20, total_cost: 1.80 },
      { name: 'Polishing Pads', quantity: '3 pieces', unit_cost: 3.00, total_cost: 9.00 },
      { name: 'Microfiber Cloths', quantity: '4 pieces', unit_cost: 2.00, total_cost: 8.00 }
    ],
    cost_breakdown: { material_cost: 18.80, labor_cost: 40.00, overhead: 10.00, total_cost: 68.80, profit_margin: 16.20 },
    step_instructions: '1. Clean surface\n2. Apply polish compound\n3. Work with polishing pad\n4. Remove residue\n5. Apply second coat if needed\n6. Final buffing'
  },
  {
    name: 'Interior Cleaning',
    category: 'Interior',
    price: 65,
    duration_min: 90,
    description: 'Deep cleaning of interior surfaces, seats, and carpets',
    materials: [
      { name: 'Interior Cleaner', quantity: '200ml', unit_cost: 0.40, total_cost: 0.80 },
      { name: 'Vacuum Bags', quantity: '1 piece', unit_cost: 0.50, total_cost: 0.50 },
      { name: 'Microfiber Cloths', quantity: '3 pieces', unit_cost: 2.00, total_cost: 6.00 }
    ],
    cost_breakdown: { material_cost: 7.30, labor_cost: 30.00, overhead: 8.00, total_cost: 45.30, profit_margin: 19.70 },
    step_instructions: '1. Remove floor mats\n2. Vacuum seats and carpets\n3. Apply interior cleaner\n4. Clean dashboard and panels\n5. Clean windows from inside\n6. Replace floor mats'
  },
  {
    name: 'Ceramic Coating',
    category: 'Protection',
    price: 350,
    duration_min: 300,
    description: 'Premium paint protection with long-lasting ceramic coating',
    materials: [
      { name: 'Ceramic Coating', quantity: '20ml', unit_cost: 5.00, total_cost: 10.00 },
      { name: 'Application Cloths', quantity: '5 pieces', unit_cost: 3.00, total_cost: 15.00 },
      { name: 'Surface Prep', quantity: '100ml', unit_cost: 1.50, total_cost: 1.50 }
    ],
    cost_breakdown: { material_cost: 26.50, labor_cost: 150.00, overhead: 50.00, total_cost: 226.50, profit_margin: 123.50 },
    step_instructions: '1. Thorough surface preparation\n2. Clay bar treatment\n3. Polish if needed\n4. Clean with isopropyl alcohol\n5. Apply ceramic coating in small sections\n6. Allow to cure\n7. Final inspection'
  },
  {
    name: 'Hard Wax Application',
    category: 'Protection',
    price: 45,
    duration_min: 75,
    description: 'Premium hard wax application for paint protection and shine',
    materials: [
      { name: 'Hard Wax', quantity: '30g', unit_cost: 0.80, total_cost: 2.40 },
      { name: 'Application Pads', quantity: '2 pieces', unit_cost: 2.50, total_cost: 5.00 },
      { name: 'Microfiber Cloths', quantity: '3 pieces', unit_cost: 2.00, total_cost: 6.00 }
    ],
    cost_breakdown: { material_cost: 13.40, labor_cost: 20.00, overhead: 6.00, total_cost: 39.40, profit_margin: 5.60 },
    step_instructions: '1. Ensure surface is clean and dry\n2. Apply wax in thin, even coats\n3. Work in small sections\n4. Allow to haze\n5. Buff off with microfiber cloth\n6. Final inspection'
  }
];

export function CreateServiceDialog({ open, onOpenChange, onServiceCreated }: CreateServiceDialogProps) {
  const [loading, setLoading] = useState(false);
  const [useTemplate, setUseTemplate] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('');
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    price: '',
    duration_min: '',
    materials_cost: '',
    operational_cost: '',
    workers_payment: '',
    description: '',
    step_instructions: ''
  });
  const [materials, setMaterials] = useState<Array<{
    name: string;
    quantity: string;
    unit_cost: string;
    total_cost: number;
  }>>([]);
  const [newMaterial, setNewMaterial] = useState({
    name: '',
    quantity: '',
    unit_cost: ''
  });

  // Calculate total materials cost
  const calculateMaterialsCost = () => {
    return materials.reduce((sum, material) => sum + material.total_cost, 0);
  };

  // Calculate total initial cost
  const calculateInitialCost = () => {
    const materialsTotal = calculateMaterialsCost();
    const operational = parseFloat(formData.operational_cost) || 0;
    const workers = parseFloat(formData.workers_payment) || 0;
    return materialsTotal + operational + workers;
  };

  // Calculate margin
  const calculateMargin = () => {
    const price = parseFloat(formData.price) || 0;
    const initialCost = calculateInitialCost();
    return price - initialCost;
  };

  // Add material to the list
  const addMaterial = () => {
    if (newMaterial.name && newMaterial.quantity && newMaterial.unit_cost) {
      const unitCost = parseFloat(newMaterial.unit_cost) || 0;
      const totalCost = unitCost; // Assuming quantity affects total cost calculation
      
      setMaterials([...materials, {
        name: newMaterial.name,
        quantity: newMaterial.quantity,
        unit_cost: newMaterial.unit_cost,
        total_cost: totalCost
      }]);
      
      setNewMaterial({ name: '', quantity: '', unit_cost: '' });
    }
  };

  // Remove material from the list
  const removeMaterial = (index: number) => {
    setMaterials(materials.filter((_, i) => i !== index));
  };

  const handleTemplateSelect = (templateName: string) => {
    const template = predefinedServices.find(s => s.name === templateName);
    if (template) {
      const totalCost = template.cost_breakdown.total_cost || 0;
      const splitCost = totalCost / 3; // Split evenly as example
      setMaterials(template.materials?.map(m => ({
        name: m.name,
        quantity: m.quantity,
        unit_cost: m.unit_cost?.toString() || '0',
        total_cost: m.total_cost || 0
      })) || []);
      setFormData({
        name: template.name,
        category: template.category,
        price: template.price.toString(),
        duration_min: template.duration_min.toString(),
        materials_cost: splitCost.toString(),
        operational_cost: splitCost.toString(),
        workers_payment: splitCost.toString(),
        description: template.description,
        step_instructions: template.step_instructions
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.category || !formData.price || !formData.duration_min) {
      toast.error('Please fill in all required fields');
      return;
    }

    setLoading(true);
    try {
      const template = selectedTemplate ? predefinedServices.find(s => s.name === selectedTemplate) : null;
      
      const priceNum = parseFloat(formData.price);
      const durationNum = parseInt(formData.duration_min);
      const materialsTotal = calculateMaterialsCost();
      const operationalNum = parseFloat(formData.operational_cost) || 0;
      const workersNum = parseFloat(formData.workers_payment) || 0;
      const initialCost = materialsTotal + operationalNum + workersNum;
      const profit = (isFinite(priceNum) ? priceNum : 0) - initialCost;

      // Step-by-step photos and videos go to the studio's service-photos folder.
      const media: { url: string; type: string; name: string }[] = [];
      for (const file of uploadedFiles) {
        const path = await orgFilePath(`services/${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}`);
        const up = await supabase.storage.from('service-photos').upload(path, file, { contentType: file.type });
        if (up.error) throw up.error;
        media.push({ url: supabase.storage.from('service-photos').getPublicUrl(path).data.publicUrl, type: file.type, name: file.name });
      }

      const serviceData = {
        name: formData.name,
        category: formData.category,
        price: priceNum,
        duration_minutes: durationNum,
        description: formData.description,
        step_instructions: formData.step_instructions,
        materials: materials,
        cost_breakdown: {
          material_cost: materialsTotal,
          overhead: operationalNum,
          labor_cost: workersNum,
          total_cost: initialCost,
          profit_margin: profit,
          media,
        }
      };

      const { error } = await supabase
        .from('services')
        .insert([serviceData] as any);

      if (error) throw error;

      toast.success('Service created successfully');
      onServiceCreated();
      
      // Reset form
      setFormData({
        name: '',
        category: '',
        price: '',
        duration_min: '',
        materials_cost: '',
        operational_cost: '',
        workers_payment: '',
        description: '',
        step_instructions: ''
      });
      setMaterials([]);
      setUploadedFiles([]);
      setNewMaterial({ name: '', quantity: '', unit_cost: '' });
      setSelectedTemplate('');
      setUseTemplate(false);
    } catch (error: any) {
      console.error('Error creating service:', error);
      toast.error(`Failed to create service: ${error?.message || 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Service</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="useTemplate"
              checked={useTemplate}
              onChange={(e) => setUseTemplate(e.target.checked)}
              className="rounded"
            />
            <Label htmlFor="useTemplate">Use predefined service template</Label>
          </div>

          {useTemplate && (
            <div>
              <Label htmlFor="template">Select Template</Label>
              <Select 
                value={selectedTemplate} 
                onValueChange={(value) => {
                  setSelectedTemplate(value);
                  handleTemplateSelect(value);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose a service template" />
                </SelectTrigger>
                <SelectContent>
                  {predefinedServices.map((service) => (
                    <SelectItem key={service.name} value={service.name}>
                      {service.name} - {formatMoney(Number(service.price) || 0)} ({service.duration_min}min)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name">Service Name *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({...formData, name: e.target.value})}
                placeholder="e.g., Car Wash"
                required
              />
            </div>
            <div>
              <Label htmlFor="category">Category *</Label>
              <Select 
                value={formData.category} 
                onValueChange={(value) => setFormData({...formData, category: value})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Exterior">Exterior</SelectItem>
                  <SelectItem value="Interior">Interior</SelectItem>
                  <SelectItem value="Engine">Engine</SelectItem>
                  <SelectItem value="Protection">Protection</SelectItem>
                  <SelectItem value="Upgrade">Upgrade</SelectItem>
                  <SelectItem value="Maintenance">Maintenance</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="price">Price *</Label>
              <Input
                id="price"
                type="number"
                step="0.01"
                value={formData.price}
                onChange={(e) => setFormData({...formData, price: e.target.value})}
                placeholder="0.00"
                required
              />
            </div>
            <div>
              <Label htmlFor="duration">Duration (minutes) *</Label>
              <Input
                id="duration"
                type="number"
                value={formData.duration_min}
                onChange={(e) => setFormData({...formData, duration_min: e.target.value})}
                placeholder="60"
                required
              />
            </div>
          </div>

          <div className="space-y-4">
            <Label className="text-sm font-medium">Materials & Cost Breakdown</Label>
            
            {/* Materials Section */}
            <div className="border rounded-lg p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-medium">Materials Used</h4>
                <span className="text-sm text-muted-foreground">
                  Total: {formatMoney(Number(calculateMaterialsCost()) || 0)}
                </span>
              </div>
              
              {/* Add Material Form */}
              <div className="grid grid-cols-4 gap-3">
                <Input
                  placeholder="Material name"
                  value={newMaterial.name}
                  onChange={(e) => setNewMaterial({...newMaterial, name: e.target.value})}
                />
                <Input
                  placeholder="Quantity"
                  value={newMaterial.quantity}
                  onChange={(e) => setNewMaterial({...newMaterial, quantity: e.target.value})}
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Unit cost"
                  value={newMaterial.unit_cost}
                  onChange={(e) => setNewMaterial({...newMaterial, unit_cost: e.target.value})}
                />
                <Button type="button" onClick={addMaterial} disabled={!newMaterial.name || !newMaterial.quantity || !newMaterial.unit_cost}>
                  Add
                </Button>
              </div>

              {/* Materials List */}
              {materials.length > 0 && (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {materials.map((material, index) => (
                    <div key={index} className="flex items-center justify-between bg-muted p-3 rounded">
                      <div className="flex-1">
                        <span className="font-medium">{material.name}</span>
                        <span className="text-sm text-muted-foreground ml-2">
                          {material.quantity} × {formatMoney(Number(parseFloat(material.unit_cost)) || 0)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{formatMoney(Number(material.total_cost) || 0)}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeMaterial(index)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Other Costs */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="operational_cost">Operational Cost</Label>
                <Input
                  id="operational_cost"
                  type="number"
                  step="0.01"
                  value={formData.operational_cost}
                  onChange={(e) => setFormData({...formData, operational_cost: e.target.value})}
                  placeholder="Utilities, overhead..."
                />
              </div>
              <div>
                <Label htmlFor="workers_payment">Workers Payment</Label>
                <Input
                  id="workers_payment"
                  type="number"
                  step="0.01"
                  value={formData.workers_payment}
                  onChange={(e) => setFormData({...formData, workers_payment: e.target.value})}
                  placeholder="Labor cost..."
                />
              </div>
            </div>

            {/* Cost Summary */}
            <div className="bg-muted p-4 rounded-lg space-y-2">
              <div className="flex justify-between text-sm">
                <span>Materials Cost:</span>
                <span>{formatMoney(Number(calculateMaterialsCost()) || 0)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Operational Cost:</span>
                <span>{formatMoney(Number((parseFloat(formData.operational_cost) || 0)) || 0)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Workers Payment:</span>
                <span>{formatMoney(Number((parseFloat(formData.workers_payment) || 0)) || 0)}</span>
              </div>
              <div className="border-t pt-2 flex justify-between font-medium">
                <span>Total Initial Cost:</span>
                <span>{formatMoney(Number(calculateInitialCost()) || 0)}</span>
              </div>
              <div className="flex justify-between font-medium text-primary">
                <span>Profit Margin:</span>
                <span>{formatMoney(Number(calculateMargin()) || 0)}</span>
              </div>
            </div>
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({...formData, description: e.target.value})}
              placeholder="Brief description of the service..."
              rows={3}
            />
          </div>

          <div>
            <Label htmlFor="instructions">Step-by-Step Instructions</Label>
            <Textarea
              id="instructions"
              value={formData.step_instructions}
              onChange={(e) => setFormData({...formData, step_instructions: e.target.value})}
              placeholder="1. First step&#10;2. Second step&#10;3. Third step..."
              rows={6}
            />
          </div>

          <div>
            <Label>Visual Guide (Photos/Videos)</Label>
            <div className="mt-2 space-y-4">
              <div className="border-2 border-dashed border-muted-foreground/20 rounded-lg p-6">
                <div className="text-center">
                  <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground mb-2">
                    Upload step-by-step photos or videos
                  </p>
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      setUploadedFiles(prev => [...prev, ...files]);
                    }}
                    className="hidden"
                    id="media-files"
                  />
                  <Button type="button" variant="outline" className="gap-2" onClick={() => fileInput.current?.click()}>
                    <Upload className="h-4 w-4" />
                    Choose Files
                  </Button>
                </div>
              </div>

              {uploadedFiles.length > 0 && (
                <div className="space-y-2">
                  <Label>Selected Files ({uploadedFiles.length})</Label>
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {uploadedFiles.map((file, index) => (
                      <div key={index} className="flex items-center justify-between bg-muted p-2 rounded">
                        <div className="flex items-center gap-2">
                          {file.type.startsWith('video/') ? (
                            <Video className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <Image className="h-4 w-4 text-muted-foreground" />
                          )}
                          <span className="text-sm truncate">{file.name}</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setUploadedFiles(prev => prev.filter((_, i) => i !== index));
                          }}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Creating...' : 'Create Service'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}