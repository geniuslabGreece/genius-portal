import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAllCustomers } from "@/portal/data/hooks";
import WatchguardPanel from "./WatchguardPanel";

export function AdminWatchguardPanel() {
  const { data: customers = [], isLoading } = useAllCustomers();
  const [customerId, setCustomerId] = useState("");

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Πελάτης</Label>
            <Select value={customerId} onValueChange={setCustomerId}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder={isLoading ? "Φόρτωση πελατών…" : "Επιλέξτε πελάτη για σύνδεση WatchGuard"} />
              </SelectTrigger>
              <SelectContent>
                {customers.map((customer) => <SelectItem key={customer.id} value={customer.id}>{customer.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>
      {customerId ? (
        <Card className="p-6"><WatchguardPanel customerId={customerId} embedded /></Card>
      ) : (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Επιλέξτε πελάτη για να καταχωρήσετε Access ID, κωδικό και API Key.
        </Card>
      )}
    </div>
  );
}
