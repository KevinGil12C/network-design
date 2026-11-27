/* ==========================================================================
 * Motores de servicios: DHCP, DNS (A/CNAME/MX), HTTP/HTTPS + Proxy Reverso,
 * Base de Datos SQL, Correo (SMTP/IMAP/POP3), Archivos (FTP/SFTP/SMB), Syslog y PBX
 * Autor: Kevin Jesus Coyote Gil (KevinGil12C) — MIT License 2026
 * ========================================================================== */

import type {
  DatabaseEngine,
  Device,
  DhcpLease,
  DhcpPool,
  DnsRecord,
  DnsRecordType,
  Link,
  MailMessage,
  PacketResult,
  SharedFile,
  SyslogEntry,
  SyslogSeverity,
  WebConfig,
} from '../types/network';
import {
  deriveApipa,
  intToIp,
  ipInSubnet,
  ipToInt,
  isValidIp,
  nextIp,
  parseCidr,
  prefixToMask,
} from './subnetting';
import { deviceIp, simulatePacket } from './packetEngine';

export interface DhcpPhase {
  phase: 'DISCOVER' | 'OFFER' | 'REQUEST' | 'ACK' | 'NAK' | 'RELEASE' | 'INFO';
  detail: string;
  tone: 'info' | 'ok' | 'warn' | 'error';
}

export interface DhcpResult {
  success: boolean;
  ip?: string;
  mask?: string;
  gateway?: string;
  dns?: string;
  serverId?: string;
  serverName?: string;
  poolId?: string;
  poolName?: string;
  reserved: boolean;
  steps: DhcpPhase[];
  message: string;
}

export interface DnsLookupResult {
  success: boolean;
  name: string;
  ip?: string;
  record?: DnsRecord;
  serverId?: string;
  serverName?: string;
  steps: string[];
  message: string;
}

export interface WebFetchResult {
  success: boolean;
  status: 'ok' | 'dns' | 'refused' | 'timeout' | 'blocked' | 'forbidden' | 'bad-gateway' | 'unavailable' | 'network';
  httpStatus?: number;
  contentType?: 'text/html' | 'application/json' | 'text/plain';
  title: string;
  html: string;
  ip?: string;
  serverName?: string;
  errorCode?: string;
  message: string;
  packetResult?: PacketResult;
}

export interface DbQueryResult {
  success: boolean;
  engine?: DatabaseEngine;
  serverId?: string;
  serverName?: string;
  ip?: string;
  columns?: string[];
  rows?: string[][];
  message: string;
  errorCode?: string;
  packetResult?: PacketResult;
}

export interface MailActionResult {
  success: boolean;
  serverId?: string;
  serverName?: string;
  ip?: string;
  message: string;
  errorCode?: string;
  dnsSteps: string[];
  mailMessage?: MailMessage;
  inbox?: MailMessage[];
  sent?: MailMessage[];
  packetResult?: PacketResult;
}

export interface FileActionResult {
  success: boolean;
  serverId?: string;
  serverName?: string;
  ip?: string;
  protocol?: string;
  permission?: 'read' | 'read-write' | 'admin';
  files?: SharedFile[];
  downloadedFile?: SharedFile;
  uploadedFile?: SharedFile;
  message: string;
  errorCode?: string;
  packetResult?: PacketResult;
}

export function usedIps(devices: Device[], excludeDeviceId?: string): Set<string> {
  const set = new Set<string>();
  for (const device of devices) {
    if (device.id === excludeDeviceId) continue;
    for (const iface of device.interfaces) {
      if (iface.ip && isValidIp(iface.ip)) set.add(iface.ip);
    }
    for (const lease of device.config.services.dhcp.leases) {
      if (isValidIp(lease.ip)) set.add(lease.ip);
    }
  }
  return set;
}

export function findDhcpServers(devices: Device[]): Device[] {
  return devices.filter(
    (d) => d.config.services.dhcp.enabled && d.config.services.dhcp.pools.some((p) => p.enabled),
  );
}

export function pickDhcpPool(
  servers: Device[],
  clientMac: string,
  clientIp?: string,
): { server: Device; pool: DhcpPool } | null {
  let fallback: { server: Device; pool: DhcpPool } | null = null;
  for (const server of servers) {
    for (const pool of server.config.services.dhcp.pools) {
      if (!pool.enabled) continue;
      if (pool.reservations.some((r) => r.mac.toUpperCase() === clientMac.toUpperCase())) {
        return { server, pool };
      }
      if (clientIp && ipInSubnet(clientIp, pool.network, maskToPrefixSafe(pool.mask))) {
        return { server, pool };
      }
      if (!fallback) fallback = { server, pool };
    }
  }
  return fallback;
}

export function allocatePoolIp(
  pool: DhcpPool,
  clientMac: string,
  used: Set<string>,
): { ip: string; reserved: boolean } | null {
  const reservation = pool.reservations.find(
    (r) => r.mac.toUpperCase() === clientMac.toUpperCase() && isValidIp(r.ip),
  );
  if (reservation) {
    return { ip: reservation.ip, reserved: true };
  }

  const prefix = maskToPrefixSafe(pool.mask);
  if (!isValidIp(pool.startIp) || !isValidIp(pool.endIp)) return null;
  const start = ipToInt(pool.startIp);
  const end = ipToInt(pool.endIp);
  if (start === null || end === null || end < start) return null;

  const reservedIps = new Set(pool.reservations.map((r) => r.ip));
  const gateway = pool.gateway;
  const limit = Math.min(end - start, 4096);
  for (let offset = 0; offset <= limit; offset += 1) {
    const candidate = intToIp((start + offset) >>> 0);
    if (candidate === gateway) continue;
    if (reservedIps.has(candidate)) continue;
    if (used.has(candidate)) continue;
    if (!ipInSubnet(candidate, pool.network, prefix)) continue;
    return { ip: candidate, reserved: false };
  }
  return null;
}

export function requestDhcpForDevice(client: Device, devices: Device[]): DhcpResult {
  const iface = client.interfaces.find((i) => i.enabled) ?? client.interfaces[0];
  const steps: DhcpPhase[] = [];
  const mac = iface?.mac ?? '00:00:00:00:00:00';

  steps.push({
    phase: 'DISCOVER',
    detail: `${client.name} (${mac}) difunde DHCPDISCOVER desde ${iface?.name ?? 'eth0'}`,
    tone: 'info',
  });

  let servers = findDhcpServers(devices);
  const helper = iface?.dhcpHelper;
  if (helper && isValidIp(helper)) {
    const helperServer = devices.find(
      (d) =>
        d.config.services.dhcp.enabled &&
        d.config.services.dhcp.pools.some((p) => p.enabled) &&
        d.interfaces.some((i) => i.ip === helper),
    );
    if (helperServer) {
      servers = [helperServer];
      steps.push({
        phase: 'DISCOVER',
        detail: `DHCPRELAY: ${client.name} reenvía el DISCOVER vía helper-address ${helper} hacia ${helperServer.name}`,
        tone: 'info',
      });
    } else {
      steps.push({
        phase: 'INFO',
        detail: `Helper-address ${helper} no apunta a un servidor DHCP con pools activos; se usa difusión local.`,
        tone: 'warn',
      });
    }
  }
  if (servers.length === 0) {
    const apipa = deriveApipa(mac);
    steps.push({
      phase: 'NAK',
      detail: 'Ningún servidor DHCP disponible. El cliente se auto-asigna APIPA.',
      tone: 'error',
    });
    return {
      success: false,
      ip: apipa,
      mask: '255.255.0.0',
      reserved: false,
      steps,
      message: `Sin servidor DHCP. Se asignó APIPA ${apipa} (169.254.0.0/16).`,
    };
  }

  const selection = pickDhcpPool(servers, mac, iface?.ip);
  if (!selection) {
    steps.push({
      phase: 'NAK',
      detail: 'Servidores DHCP encontrados, pero sin pools habilitados.',
      tone: 'error',
    });
    return {
      success: false,
      ip: deriveApipa(mac),
      mask: '255.255.0.0',
      reserved: false,
      steps,
      message: 'No hay pools DHCP habilitados.',
    };
  }

  const { server, pool } = selection;
  const used = usedIps(devices, client.id);
  const offer = allocatePoolIp(pool, mac, used);
  if (!offer) {
    steps.push({
      phase: 'NAK',
      detail: `El pool "${pool.name}" está agotado o es inválido.`,
      tone: 'error',
    });
    return {
      success: false,
      ip: deriveApipa(mac),
      mask: '255.255.0.0',
      reserved: false,
      steps,
      message: `Pool DHCP "${pool.name}" sin direcciones disponibles.`,
    };
  }

  steps.push({
    phase: 'OFFER',
    detail: `${server.name} ofrece ${offer.ip}/${maskToPrefixSafe(pool.mask)} desde el pool "${pool.name}"`,
    tone: 'ok',
  });
  steps.push({
    phase: 'REQUEST',
    detail: `${client.name} solicita formalmente la IP ${offer.ip} (DHCPREQUEST)`,
    tone: 'info',
  });
  steps.push({
    phase: 'ACK',
    detail: `DHCPACK: IP ${offer.ip}, máscara ${pool.mask}, gateway ${pool.gateway}, DNS ${pool.dnsServer}${
      offer.reserved ? ' · reserva por MAC aplicada' : ''
    }`,
    tone: 'ok',
  });

  return {
    success: true,
    ip: offer.ip,
    mask: pool.mask,
    gateway: pool.gateway,
    dns: pool.dnsServer,
    serverId: server.id,
    serverName: server.name,
    poolId: pool.id,
    poolName: pool.name,
    reserved: offer.reserved,
    steps,
    message: `Concesión DHCP exitosa: ${offer.ip}/${maskToPrefixSafe(pool.mask)}`,
  };
}

export function releaseDhcpLease(
  client: Device,
  devices: Device[],
): { removed: number; steps: DhcpPhase[] } {
  const macs = client.interfaces.map((i) => i.mac.toUpperCase());
  let removed = 0;
  const steps: DhcpPhase[] = [];
  for (const device of devices) {
    const leases = device.config.services.dhcp.leases;
    const kept = leases.filter((lease) => {
      const match = macs.includes(lease.mac.toUpperCase());
      if (match) removed += 1;
      return !match;
    });
    if (kept.length !== leases.length) {
      steps.push({
        phase: 'RELEASE',
        detail: `${device.name} liberó ${leases.length - kept.length} concesión(es)`,
        tone: 'warn',
      });
    }
  }
  if (removed === 0) {
    steps.push({
      phase: 'INFO',
      detail: 'No había concesiones DHCP activas para este cliente.',
      tone: 'info',
    });
  }
  return { removed, steps };
}

export function applyDhcpResult(
  devices: Device[],
  clientId: string,
  result: DhcpResult,
): Device[] {
  const client = devices.find((d) => d.id === clientId);
  if (!client) return devices;
  const server = result.serverId ? devices.find((d) => d.id === result.serverId) : undefined;
  const pool = server?.config.services.dhcp.pools.find((p) => p.id === result.poolId);

  return devices.map((device) => {
    if (device.id === clientId) {
      const ifaces = device.interfaces.map((iface, index) =>
        index === 0
          ? {
              ...iface,
              ip: result.ip,
              mask: result.mask ?? '255.255.0.0',
              gateway: result.success ? result.gateway : undefined,
              dhcp: true,
            }
          : iface,
      );
      return { ...device, interfaces: ifaces };
    }
    if (server && pool && device.id === server.id && result.success && result.ip) {
      const iface = client.interfaces[0];
      const mac = iface?.mac ?? '00:00:00:00:00:00';
      const existing = device.config.services.dhcp.leases.filter(
        (l) => l.mac.toUpperCase() !== mac.toUpperCase(),
      );
      return {
        ...device,
        config: {
          ...device.config,
          services: {
            ...device.config.services,
            dhcp: {
              ...device.config.services.dhcp,
              leases: [makeLease(client, server, pool, result.ip), ...existing],
            },
          },
        },
      };
    }
    return device;
  });
}

export function applyDhcpRelease(devices: Device[], clientId: string): Device[] {
  const client = devices.find((d) => d.id === clientId);
  if (!client) return devices;
  const macs = client.interfaces.map((i) => i.mac.toUpperCase());
  return devices.map((device) => {
    if (device.id === clientId) {
      return {
        ...device,
        interfaces: device.interfaces.map((iface, index) =>
          index === 0 ? { ...iface, ip: undefined, gateway: undefined, dhcp: true } : iface,
        ),
      };
    }
    const leases = device.config.services.dhcp.leases;
    const kept = leases.filter((l) => !macs.includes(l.mac.toUpperCase()));
    if (kept.length === leases.length) return device;
    return {
      ...device,
      config: {
        ...device.config,
        services: {
          ...device.config.services,
          dhcp: { ...device.config.services.dhcp, leases: kept },
        },
      },
    };
  });
}

export function makeLease(
  client: Device,
  server: Device,
  pool: DhcpPool,
  ip: string,
): DhcpLease {
  const iface = client.interfaces.find((i) => i.enabled) ?? client.interfaces[0];
  return {
    id: `lease-${Math.random().toString(36).slice(2, 9)}`,
    mac: iface?.mac ?? '00:00:00:00:00:00',
    ip,
    hostname: client.name,
    poolId: pool.id,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  };
}

function resolveDnsInRecords(
  clean: string,
  preferredType: DnsRecordType | undefined,
  server: Device,
  records: DnsRecord[],
  steps: string[],
  responseLabel: string,
): DnsLookupResult | null {
  const record = records.find(
    (r) =>
      r.name.toLowerCase().replace(/\.$/, '') === clean &&
      (!preferredType || r.type === preferredType),
  );
  if (!record) return null;
  steps.push(responseLabel);
  if (record.type === 'A') {
    if (!isValidIp(record.value)) {
      steps.push(`Registro A inválido: ${record.value}`);
      return null;
    }
    steps.push(`A ${record.name} → ${record.value} (TTL ${record.ttl})`);
    return {
      success: true,
      name: clean,
      ip: record.value,
      record,
      serverId: server.id,
      serverName: server.name,
      steps,
      message: `${clean} resuelve a ${record.value}`,
    };
  }
  if (record.type === 'MX') {
    const mxTarget = record.value.trim().toLowerCase().replace(/\.$/, '');
    steps.push(`MX ${record.name} → ${mxTarget}`);
    if (isValidIp(mxTarget)) {
      return {
        success: true,
        name: clean,
        ip: mxTarget,
        record,
        serverId: server.id,
        serverName: server.name,
        steps,
        message: `MX ${clean} resuelve a ${mxTarget}`,
      };
    }
    const aRec = records.find(
      (r) => r.type === 'A' && r.name.toLowerCase().replace(/\.$/, '') === mxTarget,
    );
    if (aRec && isValidIp(aRec.value)) {
      steps.push(`A ${aRec.name} → ${aRec.value}`);
      return {
        success: true,
        name: clean,
        ip: aRec.value,
        record: aRec,
        serverId: server.id,
        serverName: server.name,
        steps,
        message: `MX ${clean} → ${mxTarget} (${aRec.value})`,
      };
    }
    steps.push(`MX ${record.name} → ${mxTarget} sin registro A resoluble`);
    return null;
  }
  const alias = records.find(
    (r) => r.name.toLowerCase().replace(/\.$/, '') === record.value.toLowerCase().replace(/\.$/, ''),
  );
  if (alias && alias.type === 'A' && isValidIp(alias.value)) {
    steps.push(`CNAME ${record.name} → ${record.value}`);
    steps.push(`A ${alias.name} → ${alias.value}`);
    return {
      success: true,
      name: clean,
      ip: alias.value,
      record: alias,
      serverId: server.id,
      serverName: server.name,
      steps,
      message: `${clean} resuelve a ${alias.value} vía CNAME`,
    };
  }
  steps.push(`CNAME ${record.name} → ${record.value} sin registro A resoluble`);
  return null;
}

export function resolveDns(
  name: string,
  devices: Device[],
  preferredType?: DnsRecordType,
): DnsLookupResult {
  const clean = name.trim().toLowerCase().replace(/\.$/, '');
  const steps: string[] = [];
  if (!clean) {
    return {
      success: false,
      name,
      steps: ['Nombre vacío'],
      message: 'Nombre DNS inválido',
    };
  }
  steps.push(`Consulta DNS${preferredType ? ` (${preferredType})` : ''}: ${clean}`);

  for (const device of devices) {
    const dns = device.config.services.dns;
    if (!dns.enabled) continue;
    const result = resolveDnsInRecords(
      clean,
      preferredType,
      device,
      dns.records,
      steps,
      `Respuesta autoritativa de ${device.name}`,
    );
    if (result) return result;
  }

  for (const device of devices) {
    if (device.type !== 'cloud') continue;
    const isp = device.config.services.isp;
    if (!isp) continue;
    const result = resolveDnsInRecords(
      clean,
      preferredType,
      device,
      isp.publicWebHosts,
      steps,
      `Respuesta DNS pública de ${device.name}`,
    );
    if (result) return result;
  }

  steps.push('NXDOMAIN: el nombre no existe en ningún servidor DNS habilitado');
  return {
    success: false,
    name: clean,
    steps,
    message: `ERR_NAME_NOT_RESOLVED: ${clean}`,
  };
}

export function resolveMailDns(domain: string, devices: Device[]): DnsLookupResult {
  const cleanDomain = domain.trim().toLowerCase();
  const mx = resolveDns(cleanDomain, devices, 'MX');
  if (mx.success && mx.ip) return mx;
  const mailHost = resolveDns(`mail.${cleanDomain}`, devices, 'A');
  if (mailHost.success && mailHost.ip) {
    return {
      ...mailHost,
      steps: [...mx.steps, ...mailHost.steps],
    };
  }
  const direct = resolveDns(cleanDomain, devices, 'A');
  if (direct.success && direct.ip) {
    return {
      ...direct,
      steps: [...mx.steps, ...direct.steps],
    };
  }
  return {
    success: false,
    name: cleanDomain,
    steps: [...mx.steps, `No se encontró registro MX ni A para ${cleanDomain} o mail.${cleanDomain}`],
    message: `ERR_MAIL_DNS: No existe registro MX/A válido para @${cleanDomain}`,
  };
}

export function findDeviceByIp(devices: Device[], ip: string): Device | undefined {
  return devices.find((d) =>
    d.interfaces.some((i) => i.enabled && i.ip === ip),
  );
}

function parseUrlTarget(raw: string): {
  isHttps: boolean;
  host: string;
  port?: number;
  path: string;
} {
  const trimmed = raw.trim();
  const isHttps = /^https:\/\//i.test(trimmed);
  const withoutProto = trimmed.replace(/^https?:\/\//i, '');
  const slashIdx = withoutProto.indexOf('/');
  const authority = slashIdx === -1 ? withoutProto : withoutProto.slice(0, slashIdx);
  const path = slashIdx === -1 ? '/' : withoutProto.slice(slashIdx) || '/';
  const [host, portStr] = authority.split(':');
  const port = portStr ? Number(portStr) : undefined;
  return {
    isHttps,
    host: host.trim(),
    port: port && Number.isInteger(port) ? port : undefined,
    path,
  };
}

export function fetchWebByHost(
  hostInput: string,
  devices: Device[],
  client?: Device,
  links?: Link[],
): WebFetchResult {
  const parsed = parseUrlTarget(hostInput);
  if (isValidIp(parsed.host)) {
    return fetchWebByIp(parsed.host, devices, client, links, {
      isHttps: parsed.isHttps,
      port: parsed.port,
      path: parsed.path,
      hostHeader: parsed.host,
    });
  }
  const dns = resolveDns(parsed.host, devices);
  if (!dns.success || !dns.ip) {
    return {
      success: false,
      status: 'dns',
      httpStatus: 0,
      title: 'No se puede acceder al sitio',
      html: '',
      errorCode: 'ERR_NAME_NOT_RESOLVED',
      message: `No se pudo resolver ${parsed.host}. Verifica el servidor DNS y el registro A/CNAME.`,
    };
  }
  return fetchWebByIp(dns.ip, devices, client, links, {
    isHttps: parsed.isHttps,
    port: parsed.port,
    path: parsed.path,
    hostHeader: parsed.host,
  });
}

export function fetchWebByIp(
  ip: string,
  devices: Device[],
  client?: Device,
  links?: Link[],
  options?: { isHttps?: boolean; port?: number; path?: string; hostHeader?: string },
): WebFetchResult {
  const server = findDeviceByIp(devices, ip);
  if (!server) {
    return {
      success: false,
      status: 'timeout',
      httpStatus: 0,
      title: 'Tiempo de espera agotado',
      html: '',
      ip,
      errorCode: 'ERR_CONNECTION_TIMED_OUT',
      message: `No hay ningún dispositivo con la IP ${ip}.`,
    };
  }
  const web = server.config.services.http;
  const isHttps = Boolean(options?.isHttps);
  const requestedPort = options?.port ?? (isHttps ? web.httpsPort ?? 443 : web.port || 80);
  const reqPath = options?.path ?? '/';

  // Validación estricta de conectividad en red (subredes, gateway, VLANs, firewall, packet loss)
  let packetResult: PacketResult | undefined;
  if (client && links) {
    packetResult = simulatePacket(client.id, server.id, devices, links, {
      protocol: 'TCP',
      port: requestedPort,
      serviceLabel: isHttps ? 'HTTPS' : 'HTTP',
      respectPacketLoss: true,
    });
    if (!packetResult.success) {
      return {
        success: false,
        status: packetResult.failureCategory === 'firewall' ? 'blocked' : 'network',
        httpStatus: 0,
        title:
          packetResult.failureCategory === 'firewall'
            ? 'Sitio bloqueado por Firewall'
            : packetResult.failureCategory === 'packet-loss'
              ? 'Tiempo de espera agotado (Packet Loss)'
              : 'Error de red / Conectividad',
        html: '',
        ip,
        serverName: server.name,
        errorCode: packetResult.statusLabel ?? 'ERR_NETWORK_UNREACHABLE',
        message: packetResult.diagnosis ?? 'No se pudo alcanzar el servidor web.',
        packetResult,
      };
    }
  }

  if (!web.enabled) {
    return {
      success: false,
      status: 'refused',
      httpStatus: 0,
      title: 'Conexión rechazada',
      html: '',
      ip,
      serverName: server.name,
      errorCode: 'ERR_CONNECTION_REFUSED',
      message: `${server.name} no tiene el servicio HTTP habilitado.`,
      packetResult,
    };
  }

  if (isHttps && !web.httpsEnabled) {
    return {
      success: false,
      status: 'refused',
      httpStatus: 0,
      title: 'HTTPS no habilitado',
      html: '',
      ip,
      serverName: server.name,
      errorCode: 'ERR_SSL_PROTOCOL_ERROR',
      message: `${server.name} no tiene HTTPS habilitado en el puerto ${web.httpsPort ?? 443}.`,
      packetResult,
    };
  }

  const expectedPort = isHttps ? web.httpsPort ?? 443 : web.port;
  if (options?.port && options.port !== expectedPort) {
    return {
      success: false,
      status: 'refused',
      httpStatus: 0,
      title: 'Puerto cerrado',
      html: '',
      ip,
      serverName: server.name,
      errorCode: `ERR_PORT_${options.port}_CLOSED`,
      message: `${server.name} escucha en el puerto ${expectedPort}, no en ${options.port}.`,
      packetResult,
    };
  }

  // Evaluar rutas virtuales / APIs REST / Proxy Reverso
  const routes = web.routes ?? [];
  const normalizedPath = reqPath.toLowerCase();
  const matchedRoute = routes.find((r) => {
    if (!r.enabled) return false;
    const hostOk =
      !r.host ||
      !options?.hostHeader ||
      r.host.toLowerCase() === options.hostHeader.toLowerCase();
    return hostOk && r.path.toLowerCase() === normalizedPath;
  });

  if (matchedRoute) {
    // Si tiene reverseProxyTarget, validar backend real
    if (matchedRoute.reverseProxyTarget && links) {
      const targetStr = matchedRoute.reverseProxyTarget.trim().replace(/^https?:\/\//i, '');
      const [backendHost, backendPortStr] = targetStr.split(':');
      const backendPort = backendPortStr ? Number(backendPortStr) : 80;
      const backendIp = isValidIp(backendHost)
        ? backendHost
        : resolveDns(backendHost, devices).ip;
      const backendDevice = backendIp ? findDeviceByIp(devices, backendIp) : undefined;
      if (!backendDevice) {
        return {
          success: false,
          status: 'bad-gateway',
          httpStatus: 502,
          title: '502 Bad Gateway',
          html: '',
          ip,
          serverName: server.name,
          errorCode: 'HTTP 502 BAD GATEWAY',
          message: `Proxy Reverso (${server.name}) no pudo conectar con el backend ${matchedRoute.reverseProxyTarget}.`,
          packetResult,
        };
      }
      const proxyCheck = simulatePacket(server.id, backendDevice.id, devices, links, {
        protocol: 'TCP',
        port: backendPort,
        serviceLabel: 'ReverseProxy',
        respectPacketLoss: true,
      });
      if (!proxyCheck.success) {
        return {
          success: false,
          status: 'bad-gateway',
          httpStatus: 502,
          title: '502 Bad Gateway',
          html: '',
          ip,
          serverName: server.name,
          errorCode: 'HTTP 502 BAD GATEWAY',
          message: `Proxy Reverso falló al alcanzar ${matchedRoute.reverseProxyTarget}: ${proxyCheck.diagnosis ?? 'Inalcanzable'}`,
          packetResult,
        };
      }
    }

    if (matchedRoute.statusCode === 403) {
      return {
        success: false,
        status: 'forbidden',
        httpStatus: 403,
        contentType: matchedRoute.contentType,
        title: '403 Forbidden',
        html: matchedRoute.body,
        ip,
        serverName: server.name,
        errorCode: 'HTTP 403 FORBIDDEN',
        message: `Acceso denegado a ${matchedRoute.path} en ${server.name}.`,
        packetResult,
      };
    }
    if (matchedRoute.statusCode === 502) {
      return {
        success: false,
        status: 'bad-gateway',
        httpStatus: 502,
        contentType: matchedRoute.contentType,
        title: '502 Bad Gateway',
        html: matchedRoute.body,
        ip,
        serverName: server.name,
        errorCode: 'HTTP 502 BAD GATEWAY',
        message: `El proxy reverso en ${server.name} recibió una respuesta inválida para ${matchedRoute.path}.`,
        packetResult,
      };
    }
    if (matchedRoute.statusCode === 503) {
      return {
        success: false,
        status: 'unavailable',
        httpStatus: 503,
        contentType: matchedRoute.contentType,
        title: '503 Service Unavailable',
        html: matchedRoute.body,
        ip,
        serverName: server.name,
        errorCode: 'HTTP 503 SERVICE UNAVAILABLE',
        message: `El servicio en ${matchedRoute.path} no está disponible temporalmente.`,
        packetResult,
      };
    }

    const bodyHtml =
      matchedRoute.contentType === 'application/json'
        ? `<div style="font-family:ui-monospace,monospace;background:#0b1220;color:#34d399;padding:20px;min-height:100vh"><div style="color:#94a3b8;font-size:12px;margin-bottom:10px">HTTP/1.1 200 OK · Content-Type: application/json · ${server.name}:${requestedPort}${matchedRoute.path}</div><pre style="white-space:pre-wrap;margin:0;font-size:13px">${matchedRoute.body}</pre></div>`
        : matchedRoute.body;

    return {
      success: true,
      status: 'ok',
      httpStatus: 200,
      contentType: matchedRoute.contentType,
      title: `${web.title} · ${matchedRoute.path}`,
      html: bodyHtml,
      ip,
      serverName: server.name,
      message: `200 OK · ${server.name}:${requestedPort}${matchedRoute.path}`,
      packetResult,
    };
  }

  return {
    success: true,
    status: 'ok',
    httpStatus: 200,
    contentType: 'text/html',
    title: web.title,
    html: web.html,
    ip,
    serverName: server.name,
    message: `200 OK · ${server.name}:${requestedPort}${reqPath}`,
    packetResult,
  };
}

// ============================================================================
// A. MOTOR DE BASE DE DATOS SIMULADO (MySQL / PostgreSQL / SQL Server)
// ============================================================================

export const DB_ENGINE_META: Record<DatabaseEngine, { label: string; version: string; defaultPort: number }> = {
  mysql: { label: 'MySQL 8.0', version: '8.0.36-Enterprise-NetworkDesign', defaultPort: 3306 },
  postgresql: { label: 'PostgreSQL 16', version: 'PostgreSQL 16.2 on x86_64-linux', defaultPort: 5432 },
  sqlserver: { label: 'SQL Server 2022', version: 'Microsoft SQL Server 2022 (RTM)', defaultPort: 1433 },
};

function ipAllowedByWhitelist(ip: string | undefined, whitelist: string[]): boolean {
  if (!whitelist || whitelist.length === 0) return true;
  if (!ip) return false;
  return whitelist.some((entry) => {
    const clean = entry.trim();
    if (!clean || clean === '*' || clean === 'any' || clean === '0.0.0.0/0' || clean === '0.0.0.0') {
      return true;
    }
    if (clean.includes('/')) {
      const parsed = parseCidr(clean);
      return parsed ? ipInSubnet(ip, parsed.ip, parsed.prefix) : false;
    }
    return clean === ip;
  });
}

export function queryDatabase(
  client: Device,
  devices: Device[],
  links: Link[],
  request: {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
    query: string;
  },
): DbQueryResult {
  const cleanHost = request.host.trim();
  const targetIp = isValidIp(cleanHost) ? cleanHost : resolveDns(cleanHost, devices).ip;
  if (!targetIp) {
    return {
      success: false,
      errorCode: 'ERR_DNS_NOT_RESOLVED',
      message: `No se pudo resolver el host de BD "${cleanHost}".`,
    };
  }
  const server = findDeviceByIp(devices, targetIp);
  if (!server) {
    return {
      success: false,
      ip: targetIp,
      errorCode: 'ERR_HOST_UNREACHABLE',
      message: `No existe ningún dispositivo con la IP ${targetIp}.`,
    };
  }

  const db = server.config.services.database;
  const engineMeta = DB_ENGINE_META[db.engine];

  const packetResult = simulatePacket(client.id, server.id, devices, links, {
    protocol: 'TCP',
    port: request.port,
    serviceLabel: engineMeta.label.split(' ')[0],
    respectPacketLoss: true,
  });

  if (!packetResult.success) {
    return {
      success: false,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      errorCode: packetResult.statusLabel ?? 'ERR_NETWORK',
      message: packetResult.diagnosis ?? 'No hay conectividad de red hacia el servidor de base de datos.',
      packetResult,
    };
  }

  if (!db.enabled) {
    return {
      success: false,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      errorCode: 'ERR_CONNECTION_REFUSED',
      message: `Puerto TCP:${request.port} cerrado: el servicio de Base de Datos está apagado en ${server.name}.`,
      packetResult: { ...packetResult, success: false, statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado' },
    };
  }

  if (request.port !== db.port) {
    return {
      success: false,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      errorCode: 'ERR_WRONG_PORT',
      message: `Conexión rechazada en puerto ${request.port}. ${engineMeta.label} en ${server.name} escucha en el puerto ${db.port}.`,
      packetResult: { ...packetResult, success: false, statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado' },
    };
  }

  const clientIp = deviceIp(client);
  if (!ipAllowedByWhitelist(clientIp, db.allowedIps)) {
    return {
      success: false,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      errorCode: 'ERR_HOST_NOT_ALLOWED',
      message: `Host '${clientIp ?? 'desconocido'}' no está permitido en la lista blanca (bind-address / whitelist) de ${server.name}.`,
      packetResult: { ...packetResult, success: false, statusLabel: 'RECHAZADO: IP fuera de Whitelist BD' },
    };
  }

  if (request.username.trim() !== db.username || request.password !== db.password) {
    return {
      success: false,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      errorCode: 'ERR_AUTH_FAILED',
      message: `Acceso denegado para el usuario '${request.username}'@'${clientIp ?? 'client'}' (credenciales inválidas).`,
      packetResult,
    };
  }

  const sql = request.query.trim().replace(/;+\s*$/, '');
  const upper = sql.toUpperCase();

  if (!sql || upper === 'SHOW DATABASES' || upper === '\\L' || upper.includes('PG_DATABASE')) {
    return {
      success: true,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      columns: ['Database'],
      rows: db.databases.map((d) => [d]),
      message: `${db.databases.length} base(s) de datos encontradas en ${server.name} (${engineMeta.label}) · RTT ${packetResult.rttMs} ms`,
      packetResult,
    };
  }

  if (request.database && !db.databases.includes(request.database)) {
    return {
      success: false,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      errorCode: 'ERR_UNKNOWN_DB',
      message: `Base de datos desconocida '${request.database}'. Disponibles: ${db.databases.join(', ')}`,
      packetResult,
    };
  }

  if (upper === 'SHOW TABLES' || upper === '\\DT') {
    return {
      success: true,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      columns: [`Tables_in_${request.database || db.databases[0] || 'default'}`],
      rows: [['usuarios'], ['productos'], ['ventas'], ['auditoria_red']],
      message: `4 tablas en ${request.database || db.databases[0]} · RTT ${packetResult.rttMs} ms`,
      packetResult,
    };
  }

  if (upper.includes('VERSION()') || upper === 'SELECT @@VERSION') {
    return {
      success: true,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      columns: ['version'],
      rows: [[engineMeta.version]],
      message: `Consulta ejecutada en ${packetResult.rttMs} ms`,
      packetResult,
    };
  }

  if (upper.includes('FROM USUARIOS')) {
    return {
      success: true,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      columns: ['id', 'nombre', 'rol', 'email', 'activo'],
      rows: [
        ['1', 'Kevin Gil', 'Admin Red', 'admin@empresa.local', 'true'],
        ['2', 'Ana López', 'Soporte TI', 'soporte@empresa.local', 'true'],
        ['3', 'Carlos Ruiz', 'Ventas', 'ventas@empresa.local', 'true'],
        ['4', 'María Pérez', 'Auditoría', 'auditoria@empresa.local', 'true'],
      ],
      message: `4 filas devueltas desde ${request.database || db.databases[0]}.usuarios · RTT ${packetResult.rttMs} ms`,
      packetResult,
    };
  }

  if (upper.includes('FROM PRODUCTOS') || upper.includes('FROM INVENTARIO')) {
    return {
      success: true,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      columns: ['sku', 'equipo', 'categoria', 'stock', 'precio_usd'],
      rows: [
        ['SW-2960X', 'Switch L2 24P PoE', 'Switching', '12', '890.00'],
        ['RT-ISR4331', 'Router Empresarial', 'Routing', '5', '1450.00'],
        ['FW-NGFW', 'Firewall Next-Gen', 'Seguridad', '3', '2100.00'],
        ['SFP-10G', 'Transceptor Fibra 10G', 'Óptica', '48', '65.00'],
      ],
      message: `4 filas devueltas desde ${request.database || db.databases[0]}.productos · RTT ${packetResult.rttMs} ms`,
      packetResult,
    };
  }

  if (upper.includes('FROM VENTAS')) {
    return {
      success: true,
      engine: db.engine,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      columns: ['id', 'cliente', 'total_usd', 'estado', 'fecha'],
      rows: [
        ['1001', 'Corp Norte SA', '4250.00', 'PAGADO', '2026-11-20'],
        ['1002', 'Logística Sur', '1890.00', 'PAGADO', '2026-11-22'],
        ['1003', 'DataCenter MX', '12400.00', 'PENDIENTE', '2026-11-25'],
      ],
      message: `3 filas devueltas desde ${request.database || db.databases[0]}.ventas · RTT ${packetResult.rttMs} ms`,
      packetResult,
    };
  }

  return {
    success: true,
    engine: db.engine,
    serverId: server.id,
    serverName: server.name,
    ip: targetIp,
    columns: ['status', 'server', 'database', 'query'],
    rows: [['OK', `${server.name} (${engineMeta.label})`, request.database || db.databases[0] || '—', sql]],
    message: `Consulta SQL ejecutada correctamente · RTT ${packetResult.rttMs} ms`,
    packetResult,
  };
}

// ============================================================================
// B. MOTOR DE CORREO ELECTRÓNICO (SMTP / IMAP / POP3)
// ============================================================================

export function sendMailMessage(
  client: Device,
  devices: Device[],
  links: Link[],
  payload: {
    from: string;
    to: string;
    subject: string;
    body: string;
  },
): MailActionResult {
  const fromAddr = payload.from.trim().toLowerCase();
  const toAddr = payload.to.trim().toLowerCase();
  if (!fromAddr.includes('@') || !toAddr.includes('@')) {
    return {
      success: false,
      dnsSteps: [],
      errorCode: 'ERR_INVALID_EMAIL',
      message: 'Especifica direcciones de correo válidas (ej. admin@empresa.local).',
    };
  }
  const domain = toAddr.split('@')[1];
  const dns = resolveMailDns(domain, devices);
  if (!dns.success || !dns.ip) {
    return {
      success: false,
      dnsSteps: dns.steps,
      errorCode: 'ERR_DNS_MX_NOT_FOUND',
      message: `${dns.message}. Crea un registro MX o A para "${domain}" o "mail.${domain}" en el servidor DNS.`,
    };
  }

  const server = findDeviceByIp(devices, dns.ip);
  if (!server) {
    return {
      success: false,
      ip: dns.ip,
      dnsSteps: dns.steps,
      errorCode: 'ERR_MAIL_HOST_NOT_FOUND',
      message: `El registro DNS apunta a ${dns.ip}, pero no hay un servidor activo con esa IP.`,
    };
  }

  const mail = server.config.services.mail;
  const smtpPort = mail.smtpPort || 25;

  const packetResult = simulatePacket(client.id, server.id, devices, links, {
    protocol: 'TCP',
    port: smtpPort,
    serviceLabel: 'SMTP',
    respectPacketLoss: true,
  });

  if (!packetResult.success) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: dns.ip,
      dnsSteps: dns.steps,
      errorCode: packetResult.statusLabel ?? 'ERR_SMTP_UNREACHABLE',
      message: packetResult.diagnosis ?? 'No hay conectividad SMTP hacia el servidor de correo.',
      packetResult,
    };
  }

  if (!mail.enabled) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: dns.ip,
      dnsSteps: dns.steps,
      errorCode: 'ERR_SMTP_REFUSED',
      message: `El servidor ${server.name} tiene el servicio de Correo (SMTP:${smtpPort}) apagado.`,
      packetResult: { ...packetResult, success: false, statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado' },
    };
  }

  const recipientExists = mail.accounts.some((a) => a.address.toLowerCase() === toAddr);
  if (!recipientExists) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: dns.ip,
      dnsSteps: dns.steps,
      errorCode: '550 5.1.1 User Unknown',
      message: `550 5.1.1 El buzón "${toAddr}" no existe en ${server.name}. Créalo en Servicios → Correo.`,
      packetResult,
    };
  }

  const mailMessage: MailMessage = {
    id: `mail-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    from: fromAddr,
    to: toAddr,
    subject: payload.subject.trim() || '(Sin asunto)',
    body: payload.body.trim(),
    timestamp: Date.now(),
    read: false,
  };

  return {
    success: true,
    serverId: server.id,
    serverName: server.name,
    ip: dns.ip,
    dnsSteps: dns.steps,
    mailMessage,
    message: `250 OK: Correo enviado vía ${server.name}:${smtpPort} (${dns.ip}) · RTT ${packetResult.rttMs} ms`,
    packetResult,
  };
}

export function fetchMailbox(
  client: Device,
  devices: Device[],
  links: Link[],
  credentials: {
    email: string;
    password?: string;
    hostOverride?: string;
  },
): MailActionResult {
  const cleanEmail = credentials.email.trim().toLowerCase();
  if (!cleanEmail.includes('@')) {
    return {
      success: false,
      dnsSteps: [],
      errorCode: 'ERR_INVALID_EMAIL',
      message: 'Ingresa un correo válido (ej. admin@empresa.local).',
    };
  }
  const domain = cleanEmail.split('@')[1];
  let targetIp: string | undefined;
  let dnsSteps: string[] = [];

  if (credentials.hostOverride && isValidIp(credentials.hostOverride.trim())) {
    targetIp = credentials.hostOverride.trim();
    dnsSteps = [`Conexión directa por IP: ${targetIp}`];
  } else {
    const dns = resolveMailDns(domain, devices);
    dnsSteps = dns.steps;
    if (!dns.success || !dns.ip) {
      return {
        success: false,
        dnsSteps,
        errorCode: 'ERR_DNS_MX_NOT_FOUND',
        message: dns.message,
      };
    }
    targetIp = dns.ip;
  }

  const server = findDeviceByIp(devices, targetIp);
  if (!server) {
    return {
      success: false,
      ip: targetIp,
      dnsSteps,
      errorCode: 'ERR_MAIL_HOST_NOT_FOUND',
      message: `No se encontró el servidor de correo en ${targetIp}.`,
    };
  }

  const mail = server.config.services.mail;
  const imapPort = mail.imapPort || 143;

  const packetResult = simulatePacket(client.id, server.id, devices, links, {
    protocol: 'TCP',
    port: imapPort,
    serviceLabel: 'IMAP',
    respectPacketLoss: true,
  });

  if (!packetResult.success) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      dnsSteps,
      errorCode: packetResult.statusLabel ?? 'ERR_IMAP_UNREACHABLE',
      message: packetResult.diagnosis ?? 'No hay conectividad IMAP hacia el servidor de correo.',
      packetResult,
    };
  }

  if (!mail.enabled) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      dnsSteps,
      errorCode: 'ERR_IMAP_REFUSED',
      message: `El servicio de correo está apagado en ${server.name}.`,
      packetResult: { ...packetResult, success: false, statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado' },
    };
  }

  const account = mail.accounts.find((a) => a.address.toLowerCase() === cleanEmail);
  if (!account) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      dnsSteps,
      errorCode: 'ERR_ACCOUNT_NOT_FOUND',
      message: `La cuenta "${cleanEmail}" no existe en ${server.name}.`,
      packetResult,
    };
  }

  if (credentials.password !== undefined && credentials.password !== '' && account.password !== credentials.password) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      dnsSteps,
      errorCode: 'ERR_IMAP_AUTH',
      message: `Contraseña incorrecta para ${cleanEmail}.`,
      packetResult,
    };
  }

  const inbox = mail.messages.filter((m) => m.to.toLowerCase() === cleanEmail);
  const sent = mail.messages.filter((m) => m.from.toLowerCase() === cleanEmail);

  return {
    success: true,
    serverId: server.id,
    serverName: server.name,
    ip: targetIp,
    dnsSteps,
    inbox,
    sent,
    message: `IMAP conectado a ${server.name}:${imapPort} (${inbox.length} recibidos, ${sent.length} enviados) · RTT ${packetResult.rttMs} ms`,
    packetResult,
  };
}

// ============================================================================
// C. MOTOR DE SERVIDOR DE ARCHIVOS (FTP / SFTP / SMB)
// ============================================================================

export function connectFileServer(
  client: Device,
  devices: Device[],
  links: Link[],
  request: {
    host: string;
    port?: number;
    username: string;
    password: string;
  },
): FileActionResult {
  const cleanHost = request.host.trim();
  const targetIp = isValidIp(cleanHost) ? cleanHost : resolveDns(cleanHost, devices).ip;
  if (!targetIp) {
    return {
      success: false,
      errorCode: 'ERR_DNS_NOT_RESOLVED',
      message: `No se pudo resolver el host "${cleanHost}".`,
    };
  }

  const server = findDeviceByIp(devices, targetIp);
  if (!server) {
    return {
      success: false,
      ip: targetIp,
      errorCode: 'ERR_HOST_UNREACHABLE',
      message: `No existe ningún dispositivo con la IP ${targetIp}.`,
    };
  }

  const fs = server.config.services.fileServer;
  const port = request.port || fs.port || 21;
  const protoLabel = fs.protocol.toUpperCase();

  const packetResult = simulatePacket(client.id, server.id, devices, links, {
    protocol: 'TCP',
    port,
    serviceLabel: protoLabel,
    respectPacketLoss: true,
  });

  if (!packetResult.success) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      protocol: protoLabel,
      errorCode: packetResult.statusLabel ?? 'ERR_NETWORK',
      message: packetResult.diagnosis ?? 'No hay conectividad hacia el servidor de archivos.',
      packetResult,
    };
  }

  if (!fs.enabled) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      protocol: protoLabel,
      errorCode: 'ERR_CONNECTION_REFUSED',
      message: `El servicio de Archivos (${protoLabel}:${fs.port}) está apagado en ${server.name}.`,
      packetResult: { ...packetResult, success: false, statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado' },
    };
  }

  if (port !== fs.port) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      protocol: protoLabel,
      errorCode: 'ERR_WRONG_PORT',
      message: `Puerto ${port} cerrado. ${server.name} escucha ${protoLabel} en el puerto ${fs.port}.`,
      packetResult: { ...packetResult, success: false, statusLabel: 'RECHAZADO: Firewall/Puerto Cerrado' },
    };
  }

  const user = fs.users.find(
    (u) => u.username === request.username.trim() && u.password === request.password,
  );
  if (!user) {
    return {
      success: false,
      serverId: server.id,
      serverName: server.name,
      ip: targetIp,
      protocol: protoLabel,
      errorCode: '530 Login incorrect',
      message: `530 Autenticación fallida para el usuario "${request.username}" en ${server.name}.`,
      packetResult,
    };
  }

  return {
    success: true,
    serverId: server.id,
    serverName: server.name,
    ip: targetIp,
    protocol: protoLabel,
    permission: user.permission,
    files: fs.files,
    message: `230 Conectado a ${server.name} (${protoLabel}:${fs.port}) · Permiso: ${user.permission} · RTT ${packetResult.rttMs} ms`,
    packetResult,
  };
}

export function uploadSharedFile(
  client: Device,
  devices: Device[],
  links: Link[],
  request: {
    host: string;
    port?: number;
    username: string;
    password: string;
    fileName: string;
    content: string;
  },
): FileActionResult {
  const conn = connectFileServer(client, devices, links, request);
  if (!conn.success) return conn;
  if (conn.permission === 'read') {
    return {
      ...conn,
      success: false,
      errorCode: '550 Permission denied',
      message: `550 Permiso denegado: el usuario "${request.username}" solo tiene permiso de lectura.`,
    };
  }
  const cleanName = request.fileName.trim() || `archivo-${Date.now().toString(36)}.txt`;
  const uploadedFile: SharedFile = {
    id: `file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: cleanName,
    sizeKb: Math.max(1, Math.ceil(new Blob([request.content]).size / 1024) + 12),
    updatedAt: Date.now(),
    owner: request.username.trim(),
    content: request.content || `Archivo subido desde ${client.name}`,
  };
  return {
    ...conn,
    uploadedFile,
    message: `226 Transferencia completada: "${cleanName}" subido a ${conn.serverName} · RTT ${conn.packetResult?.rttMs ?? 1} ms`,
  };
}

export function downloadSharedFile(
  client: Device,
  devices: Device[],
  links: Link[],
  request: {
    host: string;
    port?: number;
    username: string;
    password: string;
    fileId: string;
  },
): FileActionResult {
  const conn = connectFileServer(client, devices, links, request);
  if (!conn.success) return conn;
  const file = conn.files?.find((f) => f.id === request.fileId);
  if (!file) {
    return {
      ...conn,
      success: false,
      errorCode: '550 File not found',
      message: 'El archivo solicitado ya no existe en el servidor.',
    };
  }
  return {
    ...conn,
    downloadedFile: file,
    message: `226 Descarga completada: "${file.name}" (${file.sizeKb} KB) desde ${conn.serverName} · RTT ${conn.packetResult?.rttMs ?? 1} ms`,
  };
}

export function findWebServers(devices: Device[]): Array<{ device: Device; web: WebConfig }> {
  return devices
    .filter((d) => d.config.services.http.enabled)
    .map((device) => ({ device, web: device.config.services.http }));
}

export function findDnsServers(devices: Device[]): Device[] {
  return devices.filter((d) => d.config.services.dns.enabled);
}

export function createSyslogEntry(
  source: string,
  message: string,
  severity: SyslogSeverity = 'info',
): SyslogEntry {
  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    severity,
    source,
    message,
  };
}

export function pushSyslog(device: Device, entry: SyslogEntry): void {
  if (!device.config.services.syslog.enabled) return;
  device.config.services.syslog.entries = [
    entry,
    ...device.config.services.syslog.entries,
  ].slice(0, 200);
}

export function broadcastSyslog(devices: Device[], source: string, message: string, severity: SyslogSeverity = 'info'): Device[] {
  return devices.map((device) => {
    if (!device.config.services.syslog.enabled) return device;
    const entry = createSyslogEntry(source, message, severity);
    return {
      ...device,
      config: {
        ...device.config,
        services: {
          ...device.config.services,
          syslog: {
            ...device.config.services.syslog,
            entries: [entry, ...device.config.services.syslog.entries].slice(0, 200),
          },
        },
      },
    };
  });
}

export function nextSipExtension(existing: string[]): string {
  let number = 100;
  while (existing.includes(String(number))) number += 1;
  return String(number);
}

export function defaultPoolForServer(server: Device): DhcpPool {
  const iface = server.interfaces.find((i) => i.enabled && i.ip) ?? server.interfaces[0];
  const prefix = 24;
  const base = iface?.ip ? iface.ip.split('.').slice(0, 3).join('.') : '192.168.1';
  return {
    id: `pool-${Math.random().toString(36).slice(2, 9)}`,
    name: 'LAN-POOL',
    network: `${base}.0`,
    mask: prefixToMask(prefix),
    gateway: `${base}.1`,
    dnsServer: iface?.ip ?? `${base}.10`,
    startIp: `${base}.100`,
    endIp: `${base}.200`,
    reservations: [],
    enabled: true,
  };
}

export function defaultDnsRecord(zone: string): DnsRecord {
  return {
    id: `dns-${Math.random().toString(36).slice(2, 9)}`,
    name: zone,
    type: 'A',
    value: '192.168.1.10',
    ttl: 3600,
  };
}

export function nextPoolIp(pool: DhcpPool): string {
  return nextIp(pool.startIp, 0);
}

function maskToPrefixSafe(mask: string): number {
  const octets = mask.split('.').map(Number);
  if (octets.length !== 4 || octets.some((o) => Number.isNaN(o))) return 24;
  let bits = 0;
  for (const octet of octets) {
    let n = octet;
    while (n > 0) {
      bits += n & 1;
      n >>>= 1;
    }
  }
  return bits;
}
