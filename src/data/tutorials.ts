/* ==========================================================================
 * Guías interactivas, diccionario multi-vendor y estándares de cableado
 * Autor: Kevin Jesus Coyote Gil (KevinGil12C) — MIT License 2026
 * ========================================================================== */

import type {
  Device,
  DeviceInterface,
  Tutorial,
  TutorialContext,
} from '../types/network';
import { getSubnetInfo, ipInSubnet, maskToPrefix } from '../engine/subnetting';
import { simulatePing } from '../engine/packetEngine';
import { fetchWebByHost, resolveDns } from '../engine/servicesEngine';

function prefixOf(iface: DeviceInterface): number {
  return iface.mask ? maskToPrefix(iface.mask) ?? 24 : 24;
}

function endDevices(ctx: TutorialContext): Device[] {
  return ctx.devices.filter((d) =>
    ['pc', 'laptop', 'server', 'printer', 'voip-phone'].includes(d.type),
  );
}

function ipInterfaces(device: Device): DeviceInterface[] {
  return device.interfaces.filter((i) => i.ip && i.mask);
}

function sameSubnet(a: Device, b: Device): boolean {
  for (const ia of ipInterfaces(a)) {
    for (const ib of ipInterfaces(b)) {
      if (!ia.ip || !ib.ip || !ia.mask || !ib.mask) continue;
      const pa = prefixOf(ia);
      const pb = prefixOf(ib);
      const netA = getSubnetInfo(ia.ip, pa);
      const netB = getSubnetInfo(ib.ip, pb);
      if (netA && netB && netA.network === netB.network && pa === pb) return true;
    }
  }
  return false;
}

function differentSubnet(a: Device, b: Device): boolean {
  for (const ia of ipInterfaces(a)) {
    for (const ib of ipInterfaces(b)) {
      if (!ia.ip || !ib.ip) continue;
      if (!ipInSubnet(ib.ip, ia.ip, prefixOf(ia))) return true;
    }
  }
  return false;
}

function anySuccessfulPing(ctx: TutorialContext, requireDifferentSubnet = false): boolean {
  const candidates = endDevices(ctx).filter((d) => ipInterfaces(d).length > 0).slice(0, 8);
  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      if (requireDifferentSubnet && !differentSubnet(candidates[i], candidates[j])) continue;
      const result = simulatePing(candidates[i].id, candidates[j].id, ctx.devices, ctx.links);
      if (result.success) return true;
    }
  }
  return false;
}

function switches(ctx: TutorialContext): Device[] {
  return ctx.devices.filter((d) =>
    ['switch-l2', 'switch-l3', 'switch-poe'].includes(d.type),
  );
}

function routers(ctx: TutorialContext): Device[] {
  return ctx.devices.filter((d) => d.type === 'router' || d.type === 'switch-l3');
}

function connectedToSwitch(device: Device, ctx: TutorialContext): boolean {
  return ctx.links.some((link) => {
    const otherId = link.source === device.id ? link.target : link.target === device.id ? link.source : null;
    if (!otherId) return false;
    const other = ctx.devices.find((d) => d.id === otherId);
    return other ? switches(ctx).some((s) => s.id === other.id) : false;
  });
}

function pcsOnDifferentSwitchVlans(ctx: TutorialContext): boolean {
  const vlans = new Set<number>();
  for (const link of ctx.links) {
    const source = ctx.devices.find((d) => d.id === link.source);
    const target = ctx.devices.find((d) => d.id === link.target);
    if (!source || !target) continue;
    const sw = switches(ctx).find((s) => s.id === source.id || s.id === target.id);
    if (!sw) continue;
    const pc = endDevices(ctx).find((d) => d.id === source.id || d.id === target.id);
    if (!pc) continue;
    const portId = sw.id === source.id ? link.sourceInterface : link.targetInterface;
    const port = sw.interfaces.find((i) => i.id === portId);
    if (port && port.mode !== 'trunk' && typeof port.vlan === 'number') vlans.add(port.vlan);
  }
  return vlans.size >= 2;
}

function routerHasMultipleSubnets(ctx: TutorialContext): boolean {
  return routers(ctx).some((router) => {
    const nets = new Set<string>();
    for (const iface of ipInterfaces(router)) {
      const info = getSubnetInfo(iface.ip!, prefixOf(iface));
      if (info) nets.add(info.network);
    }
    return nets.size >= 2;
  });
}

export const TUTORIALS: Tutorial[] = [
  {
    id: 'lan-basica',
    title: 'Red LAN básica',
    subtitle: 'Switch, dos PCs y conectividad de extremo a extremo.',
    difficulty: 'Básico',
    duration: '10 min',
    icon: 'Network',
    steps: [
      {
        id: 'switch',
        title: 'Agrega un switch',
        description: 'Arrastra o haz clic en un Switch Capa 2 desde la paleta de Equipos.',
        hint: 'Pestaña Equipos → Switching → Switch Capa 2.',
        validate: (ctx) => switches(ctx).length >= 1,
      },
      {
        id: 'pcs',
        title: 'Agrega al menos 2 PCs',
        description: 'Incluye dos estaciones de trabajo o laptops.',
        validate: (ctx) => endDevices(ctx).filter((d) => d.type === 'pc' || d.type === 'laptop').length >= 2,
      },
      {
        id: 'connect',
        title: 'Conecta cada PC al switch',
        description: 'Usa cables Cat6 o el cable automático para enlazar los PCs con el switch.',
        hint: 'Conecta desde el puerto eth0 del PC a un puerto FastEthernet del switch.',
        validate: (ctx) => {
          const pcs = endDevices(ctx).filter((d) => d.type === 'pc' || d.type === 'laptop');
          return pcs.length >= 2 && pcs.filter((pc) => connectedToSwitch(pc, ctx)).length >= 2;
        },
      },
      {
        id: 'ips',
        title: 'Configura IPs en la misma subred',
        description: 'Asigna direcciones 192.168.x.0/24 (o similar) con la misma máscara.',
        hint: 'Inspector derecho → interfaz eth0 → IP y máscara.',
        validate: (ctx) => {
          const pcs = endDevices(ctx).filter((d) => ipInterfaces(d).length > 0);
          for (let i = 0; i < pcs.length; i += 1) {
            for (let j = i + 1; j < pcs.length; j += 1) {
              if (sameSubnet(pcs[i], pcs[j])) return true;
            }
          }
          return false;
        },
      },
      {
        id: 'ping',
        title: 'Logra un ping exitoso',
        description: 'Usa la herramienta Ping y haz clic en origen y destino, o desde la terminal CMD.',
        hint: 'Barra superior → herramienta Ping → clic en PC1 y luego PC2.',
        validate: (ctx) => anySuccessfulPing(ctx),
      },
    ],
  },
  {
    id: 'vlans',
    title: 'Segmentación con VLANs',
    subtitle: 'Aísla departamentos y enruta entre VLANs.',
    difficulty: 'Intermedio',
    duration: '20 min',
    icon: 'Layers',
    steps: [
      {
        id: 'create-vlans',
        title: 'Crea al menos 2 VLANs',
        description: 'En el switch, agrega VLAN 10 y VLAN 20 (por ejemplo).',
        hint: 'Inspector del switch → sección VLANs → Agregar VLAN.',
        validate: (ctx) =>
          switches(ctx).some((s) => s.config.vlans.filter((v) => v.id !== 1).length >= 2),
      },
      {
        id: 'ports',
        title: 'Asigna puertos a VLANs distintas',
        description: 'Configura puertos de acceso en VLAN 10 y VLAN 20.',
        validate: (ctx) =>
          switches(ctx).some((s) => {
            const vlans = new Set(
              s.interfaces
                .filter((i) => i.mode === 'access' && typeof i.vlan === 'number')
                .map((i) => i.vlan!),
            );
            return vlans.size >= 2;
          }),
      },
      {
        id: 'pcs-vlan',
        title: 'Conecta PCs a VLANs distintas',
        description: 'Cada PC debe quedar en un puerto de acceso con VLAN diferente.',
        validate: (ctx) => pcsOnDifferentSwitchVlans(ctx),
      },
      {
        id: 'router',
        title: 'Agrega un router y conéctalo al switch',
        description: 'El router permitirá el enrutamiento inter-VLAN.',
        validate: (ctx) =>
          routers(ctx).length >= 1 &&
          ctx.links.some((link) => {
            const source = ctx.devices.find((d) => d.id === link.source);
            const target = ctx.devices.find((d) => d.id === link.target);
            if (!source || !target) return false;
            return (
              (routers(ctx).some((r) => r.id === source.id) && switches(ctx).some((s) => s.id === target.id)) ||
              (routers(ctx).some((r) => r.id === target.id) && switches(ctx).some((s) => s.id === source.id))
            );
          }),
      },
      {
        id: 'gateways',
        title: 'Configura subredes y gateways por VLAN',
        description: 'El router debe tener interfaces en al menos dos subredes diferentes.',
        validate: (ctx) => routerHasMultipleSubnets(ctx),
      },
      {
        id: 'inter-vlan',
        title: 'Ping exitoso entre VLANs',
        description: 'Dos equipos de subredes distintas deben alcanzarse a través del router.',
        validate: (ctx) => anySuccessfulPing(ctx, true),
      },
    ],
  },
  {
    id: 'vlsm-routing',
    title: 'Subneteo VLSM y Enrutamiento',
    subtitle: 'Diseña subredes óptimas y conecta sedes con rutas.',
    difficulty: 'Avanzado',
    duration: '30 min',
    icon: 'Calculator',
    steps: [
      {
        id: 'zones',
        title: 'Crea al menos 2 zonas de subred',
        description: 'Usa la calculadora VLSM y pulsa "Aplicar al Lienzo", o crea zonas manualmente.',
        hint: 'Barra superior → VLSM → define departamentos y aplica.',
        validate: (ctx) => ctx.zones.length >= 2,
      },
      {
        id: 'routers',
        title: 'Agrega 2 routers',
        description: 'Necesitas dos routers para conectar las sedes o subredes.',
        validate: (ctx) => routers(ctx).filter((r) => r.type === 'router').length >= 2,
      },
      {
        id: 'router-link',
        title: 'Conecta los routers entre sí',
        description: 'Usa cable Cat6, fibra o serial entre los routers.',
        validate: (ctx) =>
          ctx.links.some((link) => {
            const source = ctx.devices.find((d) => d.id === link.source);
            const target = ctx.devices.find((d) => d.id === link.target);
            return Boolean(
              source &&
                target &&
                source.type === 'router' &&
                target.type === 'router',
            );
          }),
      },
      {
        id: 'routes',
        title: 'Configura una ruta estática o gateway',
        description: 'Agrega rutas estáticas o rutas por defecto en los routers.',
        hint: 'Inspector → Rutas estáticas → destino 0.0.0.0/0.',
        validate: (ctx) => ctx.devices.some((d) => d.config.staticRoutes.length > 0),
      },
      {
        id: 'end-ips',
        title: 'Asigna IPs a los dispositivos finales',
        description: 'Los equipos finales deben tener IP y gateway dentro de su subred.',
        validate: (ctx) => endDevices(ctx).filter((d) => ipInterfaces(d).length > 0).length >= 2,
      },
      {
        id: 'routed-ping',
        title: 'Ping exitoso entre subredes',
        description: 'Verifica conectividad entre dos subredes distintas a través de los routers.',
        validate: (ctx) => anySuccessfulPing(ctx, true),
      },
    ],
  },
  {
    id: 'services',
    title: 'Servidor DHCP / DNS / Web',
    subtitle: 'Publica servicios reales y navega desde un cliente.',
    difficulty: 'Intermedio',
    duration: '25 min',
    icon: 'Server',
    steps: [
      {
        id: 'server',
        title: 'Agrega un servidor',
        description: 'El servidor será el núcleo de servicios de la red.',
        validate: (ctx) => ctx.devices.some((d) => d.type === 'server'),
      },
      {
        id: 'dhcp',
        title: 'Activa DHCP y crea un pool',
        description: 'Doble clic en el servidor → Servicios → DHCP ON → crea un pool.',
        validate: (ctx) =>
          ctx.devices.some(
            (d) => d.config.services.dhcp.enabled && d.config.services.dhcp.pools.length > 0,
          ),
      },
      {
        id: 'dns',
        title: 'Habilita DNS y registra un dominio',
        description: 'Agrega un registro A (por ejemplo intranet.local → IP del servidor).',
        validate: (ctx) =>
          ctx.devices.some(
            (d) => d.config.services.dns.enabled && d.config.services.dns.records.length > 0,
          ),
      },
      {
        id: 'http',
        title: 'Activa el servidor HTTP',
        description: 'Enciende el servicio web y personaliza el HTML de la intranet.',
        validate: (ctx) => ctx.devices.some((d) => d.config.services.http.enabled),
      },
      {
        id: 'client-dhcp',
        title: 'Configura un cliente por DHCP',
        description: 'En un PC, selecciona DHCP o ejecuta ipconfig /renew.',
        validate: (ctx) =>
          endDevices(ctx).some((d) => d.interfaces.some((i) => i.dhcp && i.enabled)),
      },
      {
        id: 'browse',
        title: 'Navega al dominio desde un cliente',
        description: 'Abre el navegador del PC e ingresa el dominio DNS registrado.',
        hint: 'El DNS debe resolver y el servidor HTTP debe estar encendido.',
        validate: (ctx) => {
          for (const server of ctx.devices) {
            if (!server.config.services.dns.enabled) continue;
            for (const record of server.config.services.dns.records) {
              const result = fetchWebByHost(record.name, ctx.devices);
              if (result.success) return true;
            }
          }
          return ctx.devices.some(
            (d) =>
              d.config.services.http.enabled &&
              resolveDns('intranet.local', ctx.devices).success,
          );
        },
      },
    ],
  },
];

export function getTutorial(id: string): Tutorial | undefined {
  return TUTORIALS.find((t) => t.id === id);
}

export interface CommandEntry {
  task: string;
  cisco: string;
  linux: string;
  mikrotik: string;
}

export const COMMAND_DICTIONARY: CommandEntry[] = [
  {
    task: 'Ver interfaces e IPs',
    cisco: 'show ip interface brief',
    linux: 'ip addr show',
    mikrotik: '/ip address print',
  },
  {
    task: 'Configurar IP en interfaz',
    cisco: 'ip address 192.168.1.10 255.255.255.0',
    linux: 'ip addr add 192.168.1.10/24 dev eth0',
    mikrotik: '/ip address add address=192.168.1.10/24 interface=ether1',
  },
  {
    task: 'Activar interfaz',
    cisco: 'no shutdown',
    linux: 'ip link set eth0 up',
    mikrotik: '/interface enable ether1',
  },
  {
    task: 'Ver tabla de rutas',
    cisco: 'show ip route',
    linux: 'ip route show',
    mikrotik: '/ip route print',
  },
  {
    task: 'Ruta por defecto',
    cisco: 'ip route 0.0.0.0 0.0.0.0 192.168.1.1',
    linux: 'ip route add default via 192.168.1.1',
    mikrotik: '/ip route add dst-address=0.0.0.0/0 gateway=192.168.1.1',
  },
  {
    task: 'Crear VLAN',
    cisco: 'vlan 10',
    linux: 'ip link add link eth0 name eth0.10 type vlan id 10',
    mikrotik: '/interface vlan add name=vlan10 vlan-id=10 interface=ether1',
  },
  {
    task: 'Asignar VLAN a puerto',
    cisco: 'switchport access vlan 10',
    linux: 'bridge vlan add dev eth0 vid 10 pvid untagged',
    mikrotik: '/interface bridge vlan add bridge=bridge1 tagged=ether1 untagged=ether2 vlan-ids=10',
  },
  {
    task: 'Puerto trunk',
    cisco: 'switchport mode trunk',
    linux: 'bridge vlan add dev eth1 vid 10,20 tagged',
    mikrotik: '/interface bridge port set [find interface=ether1] pvid=1',
  },
  {
    task: 'Ping',
    cisco: 'ping 8.8.8.8',
    linux: 'ping -c 4 8.8.8.8',
    mikrotik: '/ping 8.8.8.8 count=4',
  },
  {
    task: 'Ver configuración',
    cisco: 'show running-config',
    linux: 'cat /etc/network/interfaces',
    mikrotik: '/export compact',
  },
  {
    task: 'Guardar configuración',
    cisco: 'write memory',
    linux: 'netplan apply',
    mikrotik: '/system backup save name=backup',
  },
  {
    task: 'DNS lookup',
    cisco: 'nslookup intranet.local',
    linux: 'nslookup intranet.local',
    mikrotik: '/resolve intranet.local',
  },
];

export interface CableStandard {
  pin: number;
  t568a: string;
  t568b: string;
}

export const CABLE_STANDARDS: CableStandard[] = [
  { pin: 1, t568a: 'Blanco/Verde', t568b: 'Blanco/Naranja' },
  { pin: 2, t568a: 'Verde', t568b: 'Naranja' },
  { pin: 3, t568a: 'Blanco/Naranja', t568b: 'Blanco/Verde' },
  { pin: 4, t568a: 'Azul', t568b: 'Azul' },
  { pin: 5, t568a: 'Blanco/Azul', t568b: 'Blanco/Azul' },
  { pin: 6, t568a: 'Naranja', t568b: 'Verde' },
  { pin: 7, t568a: 'Blanco/Marrón', t568b: 'Blanco/Marrón' },
  { pin: 8, t568a: 'Marrón', t568b: 'Marrón' },
];

export interface TroubleshootingEntry {
  symptom: string;
  causes: string;
  solution: string;
}

export const TROUBLESHOOTING: TroubleshootingEntry[] = [
  {
    symptom: 'Ping: tiempo de espera agotado',
    causes: 'IP incorrecta, gateway ausente, interfaz shutdown o VLAN incorrecta.',
    solution: 'Verifica IP/máscara, gateway dentro de la subred, estado "no shutdown" y VLAN del puerto.',
  },
  {
    symptom: 'APIPA 169.254.x.x',
    causes: 'El cliente no recibió respuesta DHCP.',
    solution: 'Enciende el pool DHCP, verifica el enlace y ejecuta ipconfig /renew.',
  },
  {
    symptom: 'VLAN mismatch',
    causes: 'Puertos trunk/access mal configurados entre switches.',
    solution: 'Iguala la VLAN nativa y permite las VLANs necesarias en el trunk.',
  },
  {
    symptom: 'ERR_NAME_NOT_RESOLVED',
    causes: 'DNS apagado o registro A/CNAME inexistente.',
    solution: 'Activa DNS en el servidor y agrega el registro con la IP correcta.',
  },
  {
    symptom: 'Connection refused (HTTP)',
    causes: 'Servicio HTTP deshabilitado o puerto incorrecto.',
    solution: 'Activa el servicio web en el servidor y verifica el puerto 80.',
  },
  {
    symptom: 'Cable Cat6 > 100 m',
    causes: 'Excede el límite de canal de cobre.',
    solution: 'Usa fibra óptica o intercala un switch para regenerar la señal.',
  },
];
