import { describe, expect, it } from 'vitest';
import { compareSnapshotJson, parseSnapshotJson } from '../snapshotEngine';
import type { CanvasNote, Device, Link, SubnetZone } from '../../types/network';

const device = (id: string, ip: string): Device => ({
  id,
  type: 'pc',
  name: id,
  x: 0,
  y: 0,
  interfaces: [
    {
      id: `if-${id}`,
      name: 'eth0',
      kind: 'ethernet',
      mac: '00:00:00:00:00:01',
      ip,
      mask: '255.255.255.0',
      enabled: true,
      speed: '1 Gbps',
    },
  ],
  config: {
    hostname: id,
    vlans: [],
    staticRoutes: [],
    rip: { enabled: false, networks: [] },
    ospf: { enabled: false, area: 0, networks: [] },
    bgp: {
      enabled: false,
      asn: 65000,
      localPref: 100,
      neighbors: [],
      networks: [],
      redistribute: { ospf: false, rip: false },
    },
    wanFailover: { enabled: false },
    stp: { enabled: false, priority: 32768 },
    firewallRules: [],
    services: {
      dhcp: { enabled: false, pools: [], leases: [] },
      dns: { enabled: false, records: [] },
      http: { enabled: false, port: 80, title: '', html: '' },
      database: {
        enabled: false,
        engine: 'mysql',
        port: 3306,
        username: '',
        password: '',
        databases: [],
        allowedIps: [],
      },
      mail: {
        enabled: false,
        domain: '',
        smtpPort: 25,
        imapPort: 143,
        pop3Port: 110,
        accounts: [],
        messages: [],
      },
      fileServer: { enabled: false, protocol: 'ftp', port: 21, users: [], files: [] },
      syslog: { enabled: false, entries: [] },
      pbx: { enabled: false, extensions: [] },
      firewallEnabled: false,
      nat: { enabled: false, rules: [] },
    },
  },
  status: 'ok',
});

const link: Link = {
  id: 'link-1',
  source: 'pc1',
  sourceInterface: 'if-pc1',
  target: 'pc2',
  targetInterface: 'if-pc2',
  media: 'cat6',
  lengthM: 10,
  status: 'up',
};

const zone: SubnetZone = {
  id: 'zone-1',
  name: 'LAN',
  network: '192.168.1.0',
  prefix: 24,
  color: '#fff',
  x: 0,
  y: 0,
  width: 100,
  height: 100,
};

const note: CanvasNote = {
  id: 'note-1',
  title: 'Nota',
  text: 'Texto',
  color: '#fff',
  x: 0,
  y: 0,
  width: 100,
  height: 100,
};

function envelope(
  devices: Device[],
  links: Link[],
  zones: SubnetZone[],
  notes: CanvasNote[],
): string {
  return JSON.stringify({ workspace: { name: 'Snapshot', devices, links, zones, notes } });
}

describe('snapshotEngine', () => {
  it('parsea snapshots con y sin envelope', () => {
    expect(parseSnapshotJson(envelope([], [], [], []))?.name).toBe('Snapshot');
    expect(parseSnapshotJson('not-json')).toBeNull();
  });

  it('detecta altas, bajas y cambios', () => {
    const json = envelope([device('pc1', '192.168.1.10')], [link], [zone], []);
    const diff = compareSnapshotJson(json, {
      devices: [device('pc1', '192.168.1.11'), device('pc2', '192.168.1.12')],
      links: [],
      zones: [zone],
      notes: [note],
    });

    expect(diff).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'changed', entity: 'device', id: 'pc1' }),
        expect.objectContaining({ kind: 'added', entity: 'device', id: 'pc2' }),
        expect.objectContaining({ kind: 'removed', entity: 'link', id: 'link-1' }),
        expect.objectContaining({ kind: 'added', entity: 'note', id: 'note-1' }),
      ]),
    );
  });
});
