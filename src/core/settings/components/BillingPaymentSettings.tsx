import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { CreditCard, Download, FileText } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

export default function BillingPaymentSettings() {
  // Mock data - will be replaced with actual Supabase data
  const paymentMethod = {
    cardType: "Visa",
    lastFour: "4242",
    expiryMonth: 12,
    expiryYear: 2025,
    isActive: true
  };

  const statements = [
    { id: "1", period: "Jan 2025", amount: "$49.00", status: "paid", date: "2025-01-01" },
    { id: "2", period: "Dec 2024", amount: "$49.00", status: "paid", date: "2024-12-01" },
    { id: "3", period: "Nov 2024", amount: "$49.00", status: "paid", date: "2024-11-01" },
  ];

  const handleDownloadPDF = (statementId: string) => {
    console.log("Download PDF for statement:", statementId);
    // Will implement PDF generation
  };

  return (
    <div className="space-y-6">
      {/* Payment Method Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Payment Method
          </CardTitle>
          <CardDescription>
            Manage your payment method and billing information
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Sleek Monobank-style card */}
          <div className="relative w-full max-w-md h-48 rounded-2xl bg-gradient-to-br from-primary/90 to-primary overflow-hidden shadow-2xl mb-6">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,rgba(255,255,255,0.1),transparent)]" />
            
            <div className="relative h-full p-6 flex flex-col justify-between text-white">
              <div className="flex justify-between items-start">
                <div className="text-xs font-medium opacity-80">
                  {paymentMethod.cardType}
                </div>
                {paymentMethod.isActive && (
                  <Badge variant="secondary" className="bg-white/20 text-white border-white/30">
                    Active
                  </Badge>
                )}
              </div>
              
              <div className="space-y-4">
                <div className="text-2xl font-mono tracking-widest">
                  •••• •••• •••• {paymentMethod.lastFour}
                </div>
                
                <div className="flex justify-between items-end">
                  <div>
                    <div className="text-xs opacity-70">Valid Thru</div>
                    <div className="text-sm font-medium">
                      {String(paymentMethod.expiryMonth).padStart(2, '0')}/{paymentMethod.expiryYear}
                    </div>
                  </div>
                  <div className="text-xl font-bold tracking-wide">
                    {paymentMethod.cardType}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <Button variant="outline">
            <CreditCard className="mr-2 h-4 w-4" />
            Update Payment Method
          </Button>
        </CardContent>
      </Card>

      {/* Billing Statements */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Billing Statements
          </CardTitle>
          <CardDescription>
            View and download your payment history
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {statements.map((statement) => (
                <TableRow key={statement.id}>
                  <TableCell className="font-medium">{statement.period}</TableCell>
                  <TableCell>{statement.amount}</TableCell>
                  <TableCell>
                    <Badge 
                      variant={statement.status === "paid" ? "default" : "secondary"}
                      className={statement.status === "paid" ? "bg-green-500/10 text-green-500" : ""}
                    >
                      {statement.status}
                    </Badge>
                  </TableCell>
                  <TableCell>{statement.date}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDownloadPDF(statement.id)}
                    >
                      <Download className="mr-2 h-4 w-4" />
                      PDF
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}