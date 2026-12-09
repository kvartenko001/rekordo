import { useEffect, useState } from 'react';
import { Clock, Edit, Save, X, Trash2, EyeOff, Eye } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/shared/ui/alert-dialog';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import { Label } from '@/shared/ui/label';
import { supabase } from '@/shared/api/supabase/client';
import { formatMoney } from '@/shared/lib/money';
import { toast } from 'sonner';
import { Service } from '@/core/catalog/pages/ServicesPage';

interface ServiceDetailDialogProps {
  service: Service;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onServiceUpdated: () => void;
}

/** One service: view, edit, hide from online booking, or delete. */
export function ServiceDetailDialog({ service, open, onOpenChange, onServiceUpdated }: ServiceDetailDialogProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [s, setS] = useState(service);
  const [loading, setLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => { setS(service); setIsEditing(false); }, [service]);

  const active = service.is_active !== false;
  const media = service.cost_breakdown?.media ?? [];
  const cost = service.cost_breakdown?.total_cost;

  const run = async (fn: () => PromiseLike<{ error: unknown }>, ok: string, close = false) => {
    setLoading(true);
    const { error } = await fn();
    setLoading(false);
    if (error) { toast.error((error as { message?: string }).message ?? 'Something went wrong'); return; }
    toast.success(ok);
    setIsEditing(false);
    onServiceUpdated();
    if (close) onOpenChange(false);
  };

  const save = () => {
    if (!s.name.trim()) { toast.error('The service needs a name'); return; }
    run(() => supabase.from('services').update({
      name: s.name.trim(), category: s.category, price: s.price, duration_minutes: s.duration_minutes,
      description: s.description, step_instructions: s.step_instructions ?? null,
    } as never).eq('id', service.id), 'Service saved');
  };
  const toggleActive = () =>
    run(() => supabase.from('services').update({ is_active: !active } as never).eq('id', service.id),
      active ? 'Hidden from online booking' : 'Back in online booking');
  const remove = () => run(() => supabase.from('services').delete().eq('id', service.id), 'Service deleted', true);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="space-y-3 pr-6">
          <DialogTitle className="text-xl font-bold text-foreground">
            {isEditing
              ? <Input value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} className="text-xl font-bold" />
              : service.name}
          </DialogTitle>
          <div className="flex flex-wrap items-center gap-3">
            {isEditing
              ? <Input value={s.category ?? ''} onChange={(e) => setS({ ...s, category: e.target.value })} placeholder="Category" className="w-40 h-8" />
              : <Badge variant="secondary">{service.category || 'General'}</Badge>}
            {!active && <Badge variant="outline">Hidden from booking</Badge>}
            <span className="flex items-center text-sm text-muted-foreground gap-1">
              <Clock className="h-4 w-4" />
              {isEditing
                ? <Input type="number" min={0} value={s.duration_minutes ?? 0} onChange={(e) => setS({ ...s, duration_minutes: parseInt(e.target.value) || null })} className="w-20 h-8" />
                : (service.duration_minutes ?? 0)} min
            </span>
            <span className="text-lg font-bold">
              {isEditing
                ? <Input type="number" min={0} step="0.01" value={s.price ?? 0} onChange={(e) => setS({ ...s, price: parseFloat(e.target.value) || null })} className="w-28 h-8" />
                : formatMoney(service.price ?? 0)}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {isEditing ? (
              <>
                <Button onClick={save} disabled={loading} className="gap-2"><Save className="h-4 w-4" />Save</Button>
                <Button variant="outline" onClick={() => { setS(service); setIsEditing(false); }} className="gap-2"><X className="h-4 w-4" />Cancel</Button>
              </>
            ) : (
              <>
                <Button onClick={() => setIsEditing(true)} className="gap-2"><Edit className="h-4 w-4" />Edit</Button>
                <Button variant="outline" onClick={toggleActive} disabled={loading} className="gap-2">
                  {active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{active ? 'Hide from booking' : 'Show in booking'}
                </Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(true)} className="gap-2 text-destructive"><Trash2 className="h-4 w-4" />Delete</Button>
              </>
            )}
          </div>
        </DialogHeader>

        <Card className="mt-2">
          <CardHeader><CardTitle className="text-base">About this service</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-muted-foreground">Description</Label>
              {isEditing
                ? <Textarea rows={3} value={s.description ?? ''} onChange={(e) => setS({ ...s, description: e.target.value })} className="mt-1" />
                : <p className="mt-1">{service.description || 'No description yet.'}</p>}
            </div>
            <div>
              <Label className="text-muted-foreground">Step-by-step for the team</Label>
              {isEditing
                ? <Textarea rows={5} value={s.step_instructions ?? ''} onChange={(e) => setS({ ...s, step_instructions: e.target.value })} className="mt-1" placeholder={'1. Pre-wash\n2. Decontaminate\n3. …'} />
                : <p className="mt-1 whitespace-pre-line">{service.step_instructions || 'No steps written yet.'}</p>}
            </div>
            {media.length > 0 && (
              <div>
                <Label className="text-muted-foreground">Photos and videos</Label>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {media.map((m) => (
                    <a key={m.url} href={m.url} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-lg border bg-muted">
                      {m.type.startsWith('video/')
                        ? <video src={m.url} className="h-full w-full object-cover" muted />
                        : <img src={m.url} alt={m.name} className="h-full w-full object-cover" loading="lazy" />}
                    </a>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4 border-t pt-4 text-sm">
              {cost != null && (
                <>
                  <div><Label className="text-muted-foreground">Cost per job</Label><p className="font-medium">{formatMoney(cost)}</p></div>
                  <div><Label className="text-muted-foreground">Margin</Label><p className="font-medium">{formatMoney((service.price ?? 0) - cost)}</p></div>
                </>
              )}
              <div><Label className="text-muted-foreground">Created</Label><p className="font-medium">{new Date(service.created_at).toLocaleDateString()}</p></div>
            </div>
          </CardContent>
        </Card>
      </DialogContent>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{service.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Past bookings keep their record. If you only want to stop taking new bookings for it, hide it instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
