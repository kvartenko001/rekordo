import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { Users, UserPlus, Trash2, QrCode } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

export default function AuthorizedUsersSettings() {
  const [showQRCode, setShowQRCode] = useState(false);
  
  // Mock data - will be replaced with actual Supabase data
  const authorizedUsers = [
    { id: "1", email: "john@example.com", role: "owner", createdAt: "2025-01-15" },
    { id: "2", email: "sarah@example.com", role: "admin", createdAt: "2025-01-20" },
    { id: "3", email: "mike@example.com", role: "manager", createdAt: "2025-01-22" },
  ];

  const roles = ["owner", "ceo", "cto", "admin", "manager", "employee"];

  const handleRemoveUser = (userId: string) => {
    console.log("Remove user:", userId);
    // Will implement user removal
  };

  const getRoleBadgeColor = (role: string) => {
    const colors: Record<string, string> = {
      owner: "bg-purple-500/10 text-purple-500",
      ceo: "bg-blue-500/10 text-blue-500",
      cto: "bg-cyan-500/10 text-cyan-500",
      admin: "bg-red-500/10 text-red-500",
      manager: "bg-yellow-500/10 text-yellow-500",
      employee: "bg-green-500/10 text-green-500",
    };
    return colors[role] || "";
  };

  // Generate a mock QR code data URL (will be replaced with actual implementation)
  const qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=256x256&data=${encodeURIComponent(
    `${window.location.origin}${import.meta.env.BASE_URL}authorize?token=${Date.now()}`
  )}`;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Authorized Users
              </CardTitle>
              <CardDescription>
                Manage who has access to your database
              </CardDescription>
            </div>
            
            <Dialog open={showQRCode} onOpenChange={setShowQRCode}>
              <DialogTrigger asChild>
                <Button>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Add User
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Authorized User</DialogTitle>
                  <DialogDescription>
                    Scan this QR code to grant access to your database
                  </DialogDescription>
                </DialogHeader>
                
                <div className="flex flex-col items-center gap-4 py-6">
                  <div className="p-4 bg-white rounded-lg">
                    <img 
                      src={qrCodeDataUrl} 
                      alt="Authorization QR Code" 
                      className="w-64 h-64"
                    />
                  </div>
                  
                  <div className="text-center space-y-2">
                    <p className="text-sm text-muted-foreground">
                      This QR code updates every 60 seconds for security
                    </p>
                    <div className="flex items-center gap-2 justify-center">
                      <QrCode className="h-4 w-4 text-primary" />
                      <span className="text-xs font-mono text-muted-foreground">
                        Expires in: 00:45
                      </span>
                    </div>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Added On</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {authorizedUsers.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">{user.email}</TableCell>
                  <TableCell>
                    <Badge className={getRoleBadgeColor(user.role)}>
                      {user.role}
                    </Badge>
                  </TableCell>
                  <TableCell>{user.createdAt}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveUser(user.id)}
                      disabled={user.role === "owner"}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Available Roles</CardTitle>
          <CardDescription>
            Different permission levels for accessing your database
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {roles.map((role) => (
              <Badge 
                key={role} 
                variant="outline" 
                className={getRoleBadgeColor(role)}
              >
                {role}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}