import { Card } from "@/shared/ui/card";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Bell, Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Separator } from "@/shared/ui/separator";

const notificationFeatures = [
  {
    category: "Calendar & Appointments",
    items: [
      { id: "appointment-created", label: "New appointment created" },
      { id: "appointment-updated", label: "Appointment updated" },
      { id: "appointment-cancelled", label: "Appointment cancelled" },
      { id: "appointment-reminder", label: "Upcoming appointment reminder" },
    ]
  },
  {
    category: "Staff",
    items: [
      { id: "staff-absent", label: "Staff member not on shift" },
      { id: "staff-added", label: "New staff member added" },
      { id: "shift-changed", label: "Shift schedule changed" },
    ]
  },
  {
    category: "Vehicles",
    items: [
      { id: "vehicle-added", label: "New vehicle registered" },
      { id: "vehicle-maintenance", label: "Vehicle maintenance due" },
      { id: "vehicle-inspection", label: "Vehicle inspection reminder" },
    ]
  },
  {
    category: "Clients",
    items: [
      { id: "client-added", label: "New client registered" },
      { id: "client-updated", label: "Client information updated" },
    ]
  },
  {
    category: "Payments",
    items: [
      { id: "payment-received", label: "Payment received" },
      { id: "payment-pending", label: "Payment pending" },
      { id: "invoice-created", label: "New invoice created" },
    ]
  },
  {
    category: "Warehouse",
    items: [
      { id: "stock-low", label: "Low stock alert" },
      { id: "stock-updated", label: "Inventory updated" },
    ]
  },
];

export default function NotificationsSettings() {
  const [notificationStyle, setNotificationStyle] = useState("banner");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [enabledNotifications, setEnabledNotifications] = useState<Set<string>>(
    new Set(notificationFeatures.flatMap(f => f.items.map(i => i.id)))
  );

  const toggleNotification = (id: string) => {
    const newSet = new Set(enabledNotifications);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setEnabledNotifications(newSet);
  };

  const toggleCategory = (categoryItems: { id: string; label: string }[]) => {
    const allEnabled = categoryItems.every(item => enabledNotifications.has(item.id));
    const newSet = new Set(enabledNotifications);
    
    categoryItems.forEach(item => {
      if (allEnabled) {
        newSet.delete(item.id);
      } else {
        newSet.add(item.id);
      }
    });
    
    setEnabledNotifications(newSet);
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-start gap-3 mb-6">
          <Bell className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-foreground">Notification Preferences</h2>
            <p className="text-muted-foreground">Customize how you receive notifications</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="space-y-3">
            <Label htmlFor="notification-style">Notification Style</Label>
            <Select value={notificationStyle} onValueChange={setNotificationStyle}>
              <SelectTrigger id="notification-style">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="banner">Banner</SelectItem>
                <SelectItem value="message">Message</SelectItem>
                <SelectItem value="alert">Alert</SelectItem>
                <SelectItem value="minimal">Minimal</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {soundEnabled ? (
                <Volume2 className="h-5 w-5 text-primary" />
              ) : (
                <VolumeX className="h-5 w-5 text-muted-foreground" />
              )}
              <div className="space-y-0.5">
                <Label htmlFor="notification-sound">Notification Sound</Label>
                <p className="text-sm text-muted-foreground">
                  Play sound for notifications
                </p>
              </div>
            </div>
            <Switch
              id="notification-sound"
              checked={soundEnabled}
              onCheckedChange={setSoundEnabled}
            />
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-6">
          <h3 className="text-xl font-semibold text-foreground mb-2">
            Notification Events
          </h3>
          <p className="text-muted-foreground text-sm">
            Choose which events trigger notifications
          </p>
        </div>

        <div className="space-y-6">
          {notificationFeatures.map((feature) => {
            const allEnabled = feature.items.every(item => 
              enabledNotifications.has(item.id)
            );

            return (
              <div key={feature.category} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium text-foreground">{feature.category}</h4>
                  <Switch
                    checked={allEnabled}
                    onCheckedChange={() => toggleCategory(feature.items)}
                  />
                </div>
                <div className="space-y-2 pl-6 border-l-2 border-border">
                  {feature.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between">
                      <Label 
                        htmlFor={item.id}
                        className="text-sm font-normal cursor-pointer"
                      >
                        {item.label}
                      </Label>
                      <Switch
                        id={item.id}
                        checked={enabledNotifications.has(item.id)}
                        onCheckedChange={() => toggleNotification(item.id)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
