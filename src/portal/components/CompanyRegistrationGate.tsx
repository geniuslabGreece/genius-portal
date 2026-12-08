import { Building2, Loader2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/portal/auth/AuthContext";
import { useCurrentCustomer } from "@/portal/data/hooks";
import { companyDetailsSchema } from "@/lib/company-registration";
import CompanyDetailsForm from "./CompanyDetailsForm";
import logo from "@/assets/geniusnet-logo.png";

export default function CompanyRegistrationGate({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, profile, loading, signOut } = useAuth();
  const { data: customer, isLoading, error, refetch } = useCurrentCustomer();
  if (loading || (!isAdmin && profile?.customer_id && isLoading)) return <div className="min-h-screen grid place-items-center bg-background"><Loader2 aria-label="Φόρτωση" className="h-6 w-6 animate-spin text-primary" /></div>;
  if (isAdmin) return <>{children}</>;
  if (error) return <div className="p-8 space-y-4"><p role="alert">Δεν ήταν δυνατή η φόρτωση της εταιρείας.</p><Button onClick={() => refetch()}>Δοκιμή ξανά</Button></div>;
  if (customer?.company_details_completed_at && companyDetailsSchema.safeParse({
    ...customer, erp_name: customer.erp_name ?? "", erp_serial_number: customer.erp_serial_number ?? "", watchguard_number: customer.watchguard_number ?? "",
  }).success) return <>{children}</>;
  return <div className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border px-4 py-4 sm:px-8 flex items-center justify-between gap-4">
      <img src={logo} alt="GeniusNet" className="h-9 w-auto" />
      <Button variant="ghost" onClick={() => signOut()}><LogOut className="mr-2 h-4 w-4" />Αποσύνδεση</Button>
    </header>
    <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <Building2 className="h-8 w-8 text-primary mb-4" />
      <h1 className="font-display text-3xl font-bold">Στοιχεία εταιρείας</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground break-words">{user?.email}</p>
      <CompanyDetailsForm key={customer?.id ?? user?.id} customer={customer} />
    </main>
  </div>;
}