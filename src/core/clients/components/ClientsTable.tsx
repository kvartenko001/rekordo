import { Eye, Edit } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Avatar, AvatarFallback } from "@/shared/ui/avatar";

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

interface ClientsTableProps {
  clients: Client[];
  onViewProfile: (client: Client) => void;
  onEdit: (client: Client) => void;
}

export function ClientsTable({ clients, onViewProfile, onEdit }: ClientsTableProps) {
  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[200px]">Client</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Messenger</TableHead>
            <TableHead>Occupation</TableHead>
            <TableHead>Preferences</TableHead>
            <TableHead>Tags</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {clients.map((client) => (
            <TableRow key={client.id} className="hover:bg-muted/50">
              <TableCell>
                <div className="flex items-center space-x-3">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-accent text-accent-foreground text-xs">
                      {getInitials(client.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="font-medium text-foreground">{client.name}</div>
                    <div className="text-xs text-muted-foreground">
                      ID: {client.customer_id || `CUST${String(client.id).padStart(4, '0')}`}
                    </div>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <div className="space-y-1">
                  <div className="text-sm text-foreground">{client.phone || 'N/A'}</div>
                  {client.email && (
                    <div className="text-xs text-muted-foreground truncate max-w-[150px]">
                      {client.email}
                    </div>
                  )}
                </div>
              </TableCell>
              <TableCell>
                {client.messenger_app ? (
                  <div className="space-y-1">
                    <Badge variant="secondary" className="text-xs">
                      {client.messenger_app}
                    </Badge>
                    {client.messenger_username && (
                      <div className="text-xs text-muted-foreground">
                        {client.messenger_username}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </TableCell>
              <TableCell>
                <div className="space-y-1">
                  {client.occupation && (
                    <div className="text-sm text-foreground max-w-[120px] truncate">
                      {client.occupation}
                    </div>
                  )}
                  {client.work_preferences && (
                    <div className="text-xs text-muted-foreground max-w-[120px] truncate">
                      {client.work_preferences}
                    </div>
                  )}
                </div>
              </TableCell>
              <TableCell>
                <div className="space-y-1">
                  {client.favorite_coffee && (
                    <div className="text-xs">
                      ☕ <span className="text-foreground">{client.favorite_coffee}</span>
                    </div>
                  )}
                  {client.favorite_water && (
                    <div className="text-xs">
                      💧 <span className="text-foreground">{client.favorite_water}</span>
                    </div>
                  )}
                </div>
              </TableCell>
              <TableCell>
                {client.tags && client.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {client.tags.slice(0, 2).map((tag, index) => (
                      <Badge key={index} variant="outline" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                    {client.tags.length > 2 && (
                      <Badge variant="outline" className="text-xs">
                        +{client.tags.length - 2}
                      </Badge>
                    )}
                  </div>
                )}
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end space-x-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onViewProfile(client)}
                    className="h-8 w-8 p-0"
                  >
                    <Eye className="h-3 w-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 w-8 p-0"
                    aria-label="Edit client"
                    onClick={() => onEdit(client)}
                  >
                    <Edit className="h-3 w-3" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
