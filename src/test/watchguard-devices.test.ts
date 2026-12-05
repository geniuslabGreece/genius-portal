import { describe, expect, it } from 'vitest';
import { deviceEndpoint, parseDevices } from '../../supabase/functions/watchguard-connection/devices';

describe('WatchGuard real device responses', () => {
  it('requests only the selected account without subscriber hierarchy', () => {
    expect(deviceEndpoint('https://api.deu.cloud.watchguard.com/rest/', 'ACC-1234567'))
      .toBe('https://api.deu.cloud.watchguard.com/rest/firebox/management/v1/info/ACC-1234567/devices');
  });
  it('rejects path injection in account IDs', () => expect(() => deviceEndpoint('https://api.deu.cloud.watchguard.com/rest/', '../other')).toThrow());
  it('maps the documented public IP and actual device identity', () => {
    expect(parseDevices({ data: [{ id: 'FB-59432', name: 'Office', short_model_name: 'M300', serial_number: 'serial-1', public_ip_address: '203.0.113.2', state: 'online', cloud_managed: 'yes' }] })[0])
      .toMatchObject({ id: 'FB-59432', name: 'Office', model: 'M300', serial: 'serial-1', publicIp: '203.0.113.2', state: 'online', cloudManaged: true });
  });
  it('does not invent IPs or devices for empty responses', () => {
    expect(parseDevices({ data: [] })).toEqual([]);
    expect(parseDevices({ data: [{ id: 'AP-1' }] })[0].publicIp).toBe('');
  });
  it('rejects unexpected provider responses instead of reporting no devices', () => expect(() => parseDevices({ error: 'denied' })).toThrow());
  it('never forwards extra provider fields', () => {
    expect(parseDevices({ data: [{ id: 'FB-1', extra: 'not-for-client' }] })[0]).not.toHaveProperty('extra');
  });
});