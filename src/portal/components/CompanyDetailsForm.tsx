import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/portal/auth/AuthContext";
import { companyDetailsSchema, corporateEmail, type CompanyDetails } from "@/lib/company-registration";
import type { Customer } from "@/portal/data/types";

const fields: { key: keyof CompanyDetails; label: string; required?: boolean; type?: string; max: number }[] = [
  { key: "name", label: "Όνομα εταιρείας", required: true, max: 255 },
  { key: "vat_number", label: "ΑΦΜ", required: true, max: 9 },
  { key: "tax_office", label: "ΔΟΥ", required: true, max: 255 },
  { key: "email", label: "Email εταιρείας", required: true, type: "email", max: 255 },
  { key: "phone", label: "Τηλέφωνο", required: true, type: "tel", max: 30 },
  { key: "address", label: "Διεύθυνση", required: true, max: 500 },
  { key: "erp_name", label: "ERP", max: 255 },
  { key: "erp_serial_number", label: "SN ERP", max: 255 },
  { key: "watchguard_number", label: "Αριθμός WatchGuard", max: 255 },
];

export default function CompanyDetailsForm({ customer, onSaved }: { customer?: Customer | null; onSaved?: () => void }) {
  const { user, isAdmin, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState<CompanyDetails>({
    name: customer?.name ?? "", vat_number: customer?.vat_number ?? "", tax_office: customer?.tax_office ?? "",
    email: customer?.email ?? user?.email ?? "", phone: customer?.phone ?? "", address: customer?.address ?? "",
    erp_name: customer?.erp_name ?? "", erp_serial_number: customer?.erp_serial_number ?? "",
    watchguard_number: customer?.watchguard_number ?? "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const domain = user?.email?.split("@")[1]?.toLowerCase();
  const allowed = isAdmin || corporateEmail(user?.email ?? "");

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = companyDetailsSchema.safeParse(form);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Ελέγξτε τα στοιχεία."); return; }
    if (!isAdmin && parsed.data.email.split("@")[1]?.toLowerCase() !== domain) {
      setError("Το email εταιρείας πρέπει να ανήκει στο domain του λογαριασμού σας."); return;
    }
    setBusy(true); setError("");
    try {
      const { error: failure } = await supabase.rpc("complete_company_registration", {
        _details: parsed.data, ...(isAdmin && customer ? { _customer_id: customer.id } : {}),
      });
      if (failure) throw failure;
      await refreshProfile();
      await qc.invalidateQueries({ queryKey: ["customer"] });
      await qc.invalidateQueries({ queryKey: ["customers"] });
      await qc.invalidateQueries({ queryKey: ["customer-domains-all"] });
      toast.success("Τα στοιχεία εταιρείας αποθηκεύτηκαν.");
      onSaved?.();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : (failure as { message?: string }).message ?? "Αποτυχία αποθήκευσης.");
    } finally { setBusy(false); }
  };

  return <form onSubmit={save} className="space-y-6">
    {!allowed && <p role="alert" className="text-sm text-destructive">Για την εγγραφή εταιρείας απαιτείται σύνδεση με επαγγελματικό email του εταιρικού σας domain.</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map(field => <div key={field.key} className={field.key === "name" || field.key === "address" ? "sm:col-span-2 space-y-1.5" : "space-y-1.5"}>
        <Label htmlFor={`company-${field.key}`}>{field.label}{field.required ? " *" : " (προαιρετικό)"}</Label>
        <Input id={`company-${field.key}`} type={field.type ?? "text"} value={form[field.key]} maxLength={field.max}
          required={field.required} disabled={busy || !allowed}
          onChange={event => setForm(current => ({ ...current, [field.key]: event.target.value }))} />
      </div>)}
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button type="submit" disabled={busy || !allowed} className="w-full sm:w-auto">
      {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Αποθήκευση στοιχείων
    </Button>
  </form>;
}