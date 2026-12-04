import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/portal/auth/AuthContext";
import { consumeWatchguardOnboarding } from "@/lib/watchguard-onboarding";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import WatchguardPanel from "./WatchguardPanel";

type CustomerOption = { id: string; name: string };

export default function WatchguardOnboarding() {
  const { user, profile, isAdmin, isCustomerAdmin, adminCustomerIds, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const canManage = isAdmin || isCustomerAdmin;
  const accessibleIds = useMemo(() => {
    const ids = new Set(adminCustomerIds);
    if (isCustomerAdmin && profile?.customer_id) ids.add(profile.customer_id);
    return Array.from(ids).sort();
  }, [adminCustomerIds, isCustomerAdmin, profile?.customer_id]);
  const idsKey = accessibleIds.join(",");

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ["watchguard-onboarding-customers", user?.id, isAdmin, idsKey],
    queryFn: async (): Promise<CustomerOption[]> => {
      let query = supabase.from("customers").select("id, name").order("name");
      if (!isAdmin) query = query.in("id", accessibleIds);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(user && canManage && (isAdmin || accessibleIds.length > 0)),
  });

  useEffect(() => {
    if (loading || !user || !profile || isLoading) return;
    const requested = consumeWatchguardOnboarding();
    if (!requested || !canManage || customers.length === 0) return;
    const preferred = profile.customer_id && customers.some((customer) => customer.id === profile.customer_id)
      ? profile.customer_id
      : customers[0].id;
    setSelectedId(preferred);
    setOpen(true);
  }, [loading, user, profile, isLoading, canManage, customers]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-8">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Σύνδεση με WatchGuard Cloud
          </DialogTitle>
          <DialogDescription>
            Συμπληρώστε τα στοιχεία πρόσβασης της εταιρείας. Αποθηκεύονται κρυπτογραφημένα και δεν εμφανίζονται ξανά.
          </DialogDescription>
        </DialogHeader>

        {customers.length > 1 && (
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5"><Building2 className="h-4 w-4" />Εταιρεία</Label>
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger aria-label="Εταιρεία WatchGuard"><SelectValue /></SelectTrigger>
              <SelectContent>
                {customers.map((customer) => <SelectItem key={customer.id} value={customer.id}>{customer.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}

        {selectedId && <WatchguardPanel customerId={selectedId} embedded onSaved={() => setOpen(false)} />}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Παράλειψη προς το παρόν</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
