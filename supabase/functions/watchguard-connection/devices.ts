export type WatchguardDevice = {
  id: string; name: string; model: string; serial: string; firmware: string;
  publicIp: string; state: string; cloudManaged: boolean; offlineSince: string;
};

export function deviceEndpoint(base: string, accountId: string) {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(accountId)) throw new Error('Invalid account ID');
  return `${base}firebox/management/v1/info/${encodeURIComponent(accountId)}/devices`;
}

export function parseDevices(payload: unknown): WatchguardDevice[] {
  if (!payload || typeof payload !== 'object' || !('data' in payload) || !Array.isArray(payload.data)) {
    throw new Error('Invalid device response');
  }
  return payload.data.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid device');
    const row = item as Record<string, unknown>;
    const text = (key: string) => typeof row[key] === 'string' ? row[key] as string : '';
    if (!text('id')) throw new Error('Missing device ID');
    return {
      id: text('id'), name: text('name'), model: text('short_model_name'),
      serial: text('serial_number'), firmware: text('version'), publicIp: text('public_ip_address'),
      state: text('state'), cloudManaged: text('cloud_managed') === 'yes', offlineSince: text('offline_since'),
    };
  });
}