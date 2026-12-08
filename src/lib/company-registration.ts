import { z } from "zod";

const text = z.string().trim().min(1, "Το πεδίο είναι υποχρεωτικό.").max(255);
export const companyDetailsSchema = z.object({
  name: text,
  vat_number: z.string().trim().regex(/^\d{9}$/, "Το ΑΦΜ πρέπει να έχει 9 ψηφία."),
  tax_office: text,
  email: z.string().trim().email("Μη έγκυρο email.").max(255),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,30}$/, "Μη έγκυρο τηλέφωνο."),
  address: z.string().trim().min(1, "Η διεύθυνση είναι υποχρεωτική.").max(500),
  erp_name: z.string().trim().max(255).default(""),
  erp_serial_number: z.string().trim().max(255).default(""),
  watchguard_number: z.string().trim().max(255).default(""),
});
export type CompanyDetails = z.infer<typeof companyDetailsSchema>;
export const genericEmailDomains = new Set([
  "gmail.com", "googlemail.com", "hotmail.com", "hotmail.gr", "outlook.com", "outlook.com.gr",
  "live.com", "msn.com", "yahoo.com", "yahoo.gr", "icloud.com", "me.com", "mac.com", "aol.com",
  "proton.me", "protonmail.com", "gmx.com", "gmx.net", "mail.com", "yandex.com", "zoho.com",
  "otenet.gr", "hol.gr", "forthnet.gr", "windowslive.com",
]);
export function corporateEmail(email: string) {
  const parsed = z.string().trim().email().max(255).safeParse(email);
  if (!parsed.success) return false;
  const domain = parsed.data.split("@")[1]?.toLowerCase();
  return !!domain && !genericEmailDomains.has(domain);
}