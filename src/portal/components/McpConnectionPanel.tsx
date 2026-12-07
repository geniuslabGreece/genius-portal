import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy } from "lucide-react";
import { toast } from "sonner";

const base = (import.meta.env.VITE_SUPABASE_URL ?? "").replace(/\/$/, "");
export const mcpEndpoint = `${base}/functions/v1/mcp`;

const tools = [
  "Τα tickets μου", "Νέο ticket", "Μήνυμα σε ticket", "Τα συμβόλαιά μου",
  "Οι συσκευές μου", "Οι άδειες μου", "Χρήση Copilot",
];

export function McpConnectionPanel() {
  const copy = async () => {
    await navigator.clipboard.writeText(mcpEndpoint);
    toast.success("Η διεύθυνση αντιγράφηκε");
  };
  return (
    <Card className="space-y-5 p-6 text-sm">
      <div>
        <h3 className="font-display text-base font-semibold">Σύνδεση MCP server</h3>
        <p className="mt-1 text-muted-foreground">
          Συνδέστε AI βοηθούς (Claude, ChatGPT, Cursor κ.ά.) με το portal. Κάθε χρήστης συνδέεται με τον δικό του λογαριασμό
          και βλέπει μόνο τα δεδομένα της εταιρείας του.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="mcp-url">Διεύθυνση MCP server</Label>
        <div className="flex gap-2">
          <Input id="mcp-url" readOnly value={mcpEndpoint} className="font-mono text-xs" />
          <Button type="button" variant="outline" onClick={copy}><Copy className="mr-1.5 h-4 w-4" />Αντιγραφή</Button>
        </div>
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
        <li>Στον AI βοηθό, ανοίξτε «Connectors» / «Add custom connector».</li>
        <li>Επικολλήστε την παραπάνω διεύθυνση και αφήστε κενά τα Client ID/Secret.</li>
        <li>Συνδεθείτε στο portal όταν ζητηθεί και πατήστε «Έγκριση».</li>
      </ol>
      <div>
        <p className="font-medium">Διαθέσιμες ενέργειες</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {tools.map((t) => <span key={t} className="rounded-full bg-muted px-2.5 py-1 text-xs">{t}</span>)}
        </div>
      </div>
    </Card>
  );
}
