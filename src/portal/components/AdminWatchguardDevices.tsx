import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAllCustomers } from '@/portal/data/hooks';
import { supabase } from '@/integrations/supabase/client';
import WatchguardPanel from './WatchguardPanel';

type Device = { id: string; name: string; model: string; serial: string; firmware: string; publicIp: string; state: string; cloudManaged: boolean; offlineSince: string };
type DeviceResult = { devices: Device[]; fetched_at: string };
const states: Record<string, string> = { online: 'Συνδεδεμένη', offline: 'Εκτός σύνδεσης', 'never connected': 'Δεν έχει συνδεθεί', inactive: 'Ανενεργή' };

export function AdminWatchguardDevices() {
  const { data: customers = [], isLoading, error } = useAllCustomers();
  const [customerId, setCustomerId] = useState('');
  return <section className="space-y-5">
    <h2 className="flex items-center gap-2 font-display text-xl font-bold"><ShieldCheck className="h-5 w-5 text-primary" />Συσκευές WatchGuard</h2>
    <div className="max-w-lg space-y-2">
      <Label>Εταιρεία</Label>
      <Select value={customerId} onValueChange={setCustomerId}>
        <SelectTrigger aria-label="Εταιρεία συσκευών WatchGuard"><SelectValue placeholder={isLoading ? 'Φόρτωση εταιρειών…' : 'Επιλέξτε εταιρεία'} /></SelectTrigger>
        <SelectContent>{customers.map(customer => <SelectItem key={customer.id} value={customer.id}>{customer.name}</SelectItem>)}</SelectContent>
      </Select>
      {error && <p role="alert" className="text-sm text-destructive">Δεν φορτώθηκαν οι εταιρείες.</p>}
    </div>
    {customerId ? <CompanyDevices key={customerId} customerId={customerId} /> : <p className="text-sm text-muted-foreground">Δεν έχει επιλεγεί εταιρεία.</p>}
  </section>;
}

function CompanyDevices({ customerId }: { customerId: string }) {
  const [search, setSearch] = useState('');
  async function invoke(action: string) {
    const { data, error } = await supabase.functions.invoke('watchguard-connection', { body: { action, customer_id: customerId } });
    if (data?.error) throw new Error(data.error);
    if (error) {
      const response = error.context;
      if (response instanceof Response) {
        const body = await response.json().catch(() => null);
        if (body?.error) throw new Error(body.error);
      }
      throw new Error('Δεν ήταν δυνατή η επικοινωνία με την υπηρεσία WatchGuard.');
    }
    return data;
  }
  const settings = useQuery({ queryKey: ['watchguard-settings', customerId], queryFn: () => invoke('load') });
  const ready = Boolean(settings.data?.configured && settings.data?.account_id);
  const devices = useQuery<DeviceResult>({
    queryKey: ['watchguard-devices', customerId, settings.data?.account_id],
    queryFn: () => invoke('devices'), enabled: ready, retry: false, staleTime: 60000,
  });
  const rows = (devices.data?.devices ?? []).filter(device => [device.name, device.model, device.serial, device.publicIp, device.id].some(value => value.toLowerCase().includes(search.trim().toLowerCase())));
  return <div className="space-y-4">
    <details className="border-b pb-4" open={!settings.isLoading && !ready}>
      <summary className="cursor-pointer text-sm font-medium">Σύνδεση WatchGuard εταιρείας</summary>
      <div className="mt-4"><WatchguardPanel customerId={customerId} embedded /></div>
    </details>
    {settings.isLoading && <p role="status" className="text-sm text-muted-foreground">Φόρτωση σύνδεσης…</p>}
    {settings.error && <p role="alert" className="text-sm text-destructive">{settings.error.message}</p>}
    {!settings.isLoading && !settings.error && !ready && <p className="text-sm text-muted-foreground">Απαιτείται αποθηκευμένη σύνδεση και WatchGuard Account ID για αυτή την εταιρεία.</p>}
    {ready && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Αναζήτηση συσκευών WatchGuard" className="pl-9" value={search} onChange={event => setSearch(event.target.value)} placeholder="Όνομα, μοντέλο, serial ή δημόσια IP" /></div>
        <Button variant="outline" disabled={devices.isFetching} onClick={() => void devices.refetch()}><RefreshCw className={`mr-2 h-4 w-4 ${devices.isFetching ? 'motion-safe:animate-spin' : ''}`} />Ανανέωση</Button>
      </div>
      {devices.isFetching && <p role="status" className="text-sm text-muted-foreground">Ανάκτηση από WatchGuard Cloud…</p>}
      {devices.error && <p role="alert" className="text-sm text-destructive">{devices.error.message}</p>}
      {devices.data && !devices.error && <>
        <p className="text-sm text-muted-foreground">{devices.data.devices.length} συσκευές · Ενημέρωση: {new Date(devices.data.fetched_at).toLocaleString('el-GR')}</p>
        <div className="overflow-x-auto border rounded-md"><Table>
          <TableHeader><TableRow><TableHead>Συσκευή</TableHead><TableHead>Μοντέλο</TableHead><TableHead>Serial number</TableHead><TableHead>Δημόσια IP</TableHead><TableHead>Κατάσταση</TableHead><TableHead>Firmware</TableHead><TableHead>Διαχείριση</TableHead></TableRow></TableHeader>
          <TableBody>{rows.map(device => <TableRow key={device.id}>
            <TableCell><span className="font-medium">{device.name || device.id}</span><div className="text-xs text-muted-foreground">{device.id}</div></TableCell>
            <TableCell>{device.model || '—'}</TableCell><TableCell className="font-mono">{device.serial || '—'}</TableCell><TableCell className="font-mono whitespace-nowrap">{device.publicIp || '—'}</TableCell>
            <TableCell>{states[device.state] || device.state || '—'}</TableCell><TableCell>{device.firmware || '—'}</TableCell><TableCell>{device.cloudManaged ? 'Cloud' : 'Τοπική'}</TableCell>
          </TableRow>)}{rows.length === 0 && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">{devices.data.devices.length ? 'Δεν βρέθηκαν συσκευές για την αναζήτηση.' : 'Το WatchGuard δεν επέστρεψε συσκευές για αυτή την εταιρεία.'}</TableCell></TableRow>}</TableBody>
        </Table></div>
      </>}
    </>}
  </div>;
}