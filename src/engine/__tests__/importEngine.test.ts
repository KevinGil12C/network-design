import { describe, expect, it } from 'vitest';
import { exportMermaid, parseImport, parseMermaid, parseYaml } from '../importEngine';

describe('importEngine', () => {
  it('importa YAML con 3 routers y 2 PCs con IPs', () => {
    const yaml = `name: Red ejemplo
devices:
  - id: r1
    type: router
    name: R1
    ip: 10.0.0.1/24
  - id: r2
    type: router
    name: R2
    ip: 10.0.1.1/24
  - id: r3
    type: router
    name: R3
    ip: 10.0.2.1/24
  - id: pc1
    type: pc
    name: PC1
    ip: 10.0.0.10/24
    gateway: 10.0.0.1
  - id: pc2
    type: pc
    name: PC2
    ip: 10.0.2.10/24
    gateway: 10.0.2.1
links:
  - from: r1
    to: pc1
    media: cat6
  - from: r1
    to: r2
    media: fiber
  - from: r2
    to: r3
    media: fiber
  - from: r3
    to: pc2
    media: cat6
zones:
  - name: LAN
    network: 10.0.0.0
    prefix: 24
`;

    const resultado = parseYaml(yaml);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;

    expect(resultado.data.format).toBe('yaml');
    expect(resultado.data.name).toBe('Red ejemplo');
    expect(resultado.data.devices).toHaveLength(5);
    expect(resultado.data.devices.filter((device) => device.type === 'router')).toHaveLength(3);
    expect(resultado.data.devices.filter((device) => device.type === 'pc')).toHaveLength(2);
    expect(resultado.data.devices.every((device) => device.interfaces.some((iface) => iface.ip && iface.mask))).toBe(true);
    expect(resultado.data.links).toHaveLength(4);
    expect(resultado.data.links.every((link) => link.status === 'up')).toBe(true);
    expect(resultado.data.links[0].media).toBe('cat6');
    expect(resultado.data.links[0].latencyMs).toBe(1);
    expect(resultado.data.links[0].bandwidthMbps).toBe(1000);
    expect(resultado.data.zones).toHaveLength(1);
    expect(resultado.data.zones[0].gateway).toBe('10.0.0.1');
  });

  it('importa un flowchart Mermaid simple con enlace inalámbrico', () => {
    const mermaid = `flowchart TD
  R1["Router R1|router|10.0.0.1/24"]
  R2["Router R2|router|10.0.1.1/24"]
  R3["Router R3|router|10.0.2.1/24"]
  PC1["PC1|pc|10.0.0.10/24"]
  PC2["PC2|pc|10.0.2.10/24"]
  R1 --> R2
  R2 --> R3
  R1 --> PC1
  R3 -.-> PC2
  %% comentario ignorado
`;

    const resultado = parseMermaid(mermaid);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;

    expect(resultado.data.format).toBe('mermaid');
    expect(resultado.data.devices).toHaveLength(5);
    expect(resultado.data.devices.map((device) => device.name)).toEqual([
      'Router R1',
      'Router R2',
      'Router R3',
      'PC1',
      'PC2',
    ]);
    expect(resultado.data.devices.filter((device) => device.type === 'router')).toHaveLength(3);
    expect(resultado.data.links).toHaveLength(4);
    expect(resultado.data.links.some((link) => link.wireless)).toBe(true);
    expect(resultado.data.links.find((link) => link.wireless)?.source).toBe('R3');
  });

  it('acumula errores de tipo, IP y enlace inexistente con número de línea', () => {
    const yaml = `name: Prueba invalida
devices:
  - id: sw1
    type: switch-raro
    ip: 10.0.0.1/24
  - id: pc1
    type: pc
    ip: 999.0.0.10/24
links:
  - from: pc1
    to: fantasma
    media: cat6
`;

    const resultado = parseYaml(yaml);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;

    const mensajes = resultado.errors.map((issue) => issue.message).join(' | ');
    expect(mensajes).toContain('Tipo de dispositivo desconocido');
    expect(mensajes).toContain('IP inválida');
    expect(mensajes).toContain('dispositivo de destino inexistente');
    expect(resultado.errors.every((issue) => typeof issue.line === 'number')).toBe(true);
  });

  it('no muta la entrada ni comparte referencias entre resultados', () => {
    const texto = `name: Pureza
devices:
  - id: r1
    type: router
    name: R1
    ip: 192.168.1.1/24
links: []
zones: []
`;
    const copia = texto;
    const primero = parseImport(texto, 'yaml');
    const segundo = parseImport(texto, 'yaml');

    expect(texto).toBe(copia);
    expect(primero.ok).toBe(true);
    expect(segundo.ok).toBe(true);
    if (!primero.ok || !segundo.ok) return;

    expect(primero.data.devices.map((device) => [device.id, device.name, device.x, device.y])).toEqual(
      segundo.data.devices.map((device) => [device.id, device.name, device.x, device.y]),
    );
    expect(primero.data.devices).not.toBe(segundo.data.devices);
    primero.data.devices[0].name = 'Modificado';
    expect(segundo.data.devices[0].name).toBe('R1');
  });

  it('exporta Mermaid y permite roundtrip conservando tipo e IP', () => {
    const yaml = `name: Roundtrip
devices:
  - id: r1
    type: router
    name: R1
    ip: 10.9.0.1/24
  - id: pc1
    type: pc
    name: PC1
    ip: 10.9.0.10/24
links:
  - from: r1
    to: pc1
    media: cat6
zones: []
`;
    const importado = parseYaml(yaml);
    expect(importado.ok).toBe(true);
    if (!importado.ok) return;

    const mermaid = exportMermaid(importado.data.devices, importado.data.links);
    expect(mermaid).toContain('flowchart LR');
    expect(mermaid).toContain('r1["R1|router|10.9.0.1/24"]');
    expect(mermaid).toContain('pc1["PC1|pc|10.9.0.10/24"]');
    expect(mermaid).toContain('r1 --> pc1');

    const reimportado = parseMermaid(mermaid);
    expect(reimportado.ok).toBe(true);
    if (!reimportado.ok) return;

    expect(reimportado.data.devices.map((device) => device.name)).toEqual(['R1', 'PC1']);
    expect(reimportado.data.devices.map((device) => device.type)).toEqual(['router', 'pc']);
    expect(reimportado.data.devices[0].interfaces.some((iface) => iface.ip === '10.9.0.1')).toBe(true);
    expect(reimportado.data.links).toHaveLength(1);
  });

  it('aplica alias de dispositivo y máscara independiente', () => {
    const yaml = `devices:
  - id: sw1
    type: switch
    name: SW1
    ip: 10.20.0.2
    mask: 255.255.255.0
  - id: srv1
    type: server
    name: SRV1
    ip: 10.20.0.10
    mask: 24
links: []
zones: []
`;
    const resultado = parseYaml(yaml);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;

    expect(resultado.data.devices[0].type).toBe('switch-l2');
    expect(resultado.data.devices[1].type).toBe('server');
    expect(resultado.data.devices[0].interfaces[0].ip).toBe('10.20.0.2');
    expect(resultado.data.devices[0].interfaces[0].mask).toBe('255.255.255.0');
    expect(resultado.data.devices[1].interfaces[0].mask).toBe('255.255.255.0');
  });
});
