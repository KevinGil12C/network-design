import ipaddress
from dataclasses import dataclass, field
from typing import Any

FRR_IMAGE = "frrouting/frr:latest"
HOST_IMAGE = "alpine:3.20"
OVS_IMAGE = "openvswitch/ovs:3.3.0"
ROUTER_TYPES = {"router", "mikrotik", "load-balancer", "firewall", "modem-ont"}
SWITCH_TYPES = {"switch-l2", "switch-l3", "switch"}
CLOUD_TYPES = {"cloud"}


@dataclass
class Interface:
    id: str
    name: str
    ip: str | None = None
    mask: str | None = None
    gateway: str | None = None
    enabled: bool = True
    kind: str = "ethernet"
    vlan: int | None = None
    mode: str | None = None

    @property
    def prefix(self) -> int:
        if not self.mask:
            return 24
        try:
            return ipaddress.IPv4Network(f"0.0.0.0/{self.mask}").prefixlen
        except ValueError:
            return 24

    @property
    def cidr(self) -> str | None:
        if not self.ip:
            return None
        return f"{self.ip}/{self.prefix}"


@dataclass
class Device:
    id: str
    name: str
    type: str
    interfaces: list[Interface] = field(default_factory=list)
    config: dict[str, Any] = field(default_factory=dict)

    @property
    def has_real_services(self) -> bool:
        services = self.config.get("services") or {}
        http_on = bool((services.get("http") or {}).get("enabled"))
        dns_on = bool((services.get("dns") or {}).get("enabled"))
        return http_on or dns_on or self.type == "server-web"

    @property
    def is_cloud(self) -> bool:
        return self.type in CLOUD_TYPES

    @property
    def image(self) -> str:
        if self.type in ROUTER_TYPES or self.is_cloud or self.has_real_services:
            return FRR_IMAGE
        if self.is_switch and bool(self.config.get("ovs")):
            return OVS_IMAGE
        return HOST_IMAGE

    @property
    def is_router(self) -> bool:
        return self.type in ROUTER_TYPES

    @property
    def is_switch(self) -> bool:
        return self.type in SWITCH_TYPES


@dataclass
class Link:
    id: str
    source: str
    source_interface: str
    target: str
    target_interface: str
    status: str = "up"
    latency_ms: float | None = None
    bandwidth_mbps: float | None = None
    packet_loss_percent: float | None = None


@dataclass
class Topology:
    devices: list[Device] = field(default_factory=list)
    links: list[Link] = field(default_factory=list)
    options: dict[str, Any] = field(default_factory=dict)

    def device(self, device_id: str) -> Device | None:
        for item in self.devices:
            if item.id == device_id:
                return item
        return None

    def interface(self, device_id: str, interface_id: str) -> Interface | None:
        device = self.device(device_id)
        if not device:
            return None
        for item in device.interfaces:
            if item.id == interface_id:
                return item
        return None


def parse_topology(payload: dict[str, Any]) -> Topology:
    options = payload.get("options") or {}
    if not isinstance(options, dict):
        options = {}
    ovs_enabled = bool(options.get("ovs"))

    devices: list[Device] = []
    for raw in payload.get("devices", []):
        interfaces = []
        for raw_iface in raw.get("interfaces", []):
            vlan = raw_iface.get("vlan")
            interfaces.append(
                Interface(
                    id=str(raw_iface.get("id", "")),
                    name=str(raw_iface.get("name", "")),
                    ip=raw_iface.get("ip"),
                    mask=raw_iface.get("mask"),
                    gateway=raw_iface.get("gateway"),
                    enabled=bool(raw_iface.get("enabled", True)),
                    kind=str(raw_iface.get("kind", "ethernet")),
                    vlan=int(vlan) if vlan is not None else None,
                    mode=raw_iface.get("mode"),
                )
            )
        device_type = str(raw.get("type", "pc"))
        config = dict(raw.get("config") or {})
        if ovs_enabled and device_type in SWITCH_TYPES:
            config["ovs"] = True
        devices.append(
            Device(
                id=str(raw.get("id", "")),
                name=str(raw.get("name", raw.get("id", "device"))),
                type=device_type,
                interfaces=interfaces,
                config=config,
            )
        )

    links: list[Link] = []
    for raw in payload.get("links", []):
        links.append(
            Link(
                id=str(raw.get("id", "")),
                source=str(raw.get("source", "")),
                source_interface=str(raw.get("sourceInterface", "")),
                target=str(raw.get("target", "")),
                target_interface=str(raw.get("targetInterface", "")),
                status=str(raw.get("status", "up")),
                latency_ms=raw.get("latencyMs"),
                bandwidth_mbps=raw.get("bandwidthMbps"),
                packet_loss_percent=raw.get("packetLossPercent"),
            )
        )
    return Topology(devices=devices, links=links, options=options)


def _synthetic_ovs_subnet(link_id: str) -> ipaddress.IPv4Network:
    digest = sum((index + 1) * ord(char) for index, char in enumerate(link_id))
    third = (digest % 250) + 1
    return ipaddress.IPv4Network(f"169.254.{third}.0/30", strict=False)


def link_network(link: Link, topology: Topology) -> ipaddress.IPv4Network:
    source_iface = topology.interface(link.source, link.source_interface)
    target_iface = topology.interface(link.target, link.target_interface)
    candidates = [item for item in (source_iface, target_iface) if item and item.ip]
    if not candidates:
        source = topology.device(link.source)
        target = topology.device(link.target)
        if topology.options.get("ovs") and source and target and source.is_switch and target.is_switch:
            return _synthetic_ovs_subnet(link.id)
        raise ValueError(f"Enlace {link.id} sin IPs para derivar la subred")
    iface = candidates[0]
    return ipaddress.IPv4Network(f"{iface.ip}/{iface.prefix}", strict=False)


def container_name(device: Device) -> str:
    safe = "".join(char if char.isalnum() else "-" for char in device.id).strip("-")
    return f"nd-{safe or 'device'}"


def network_name(name: str) -> str:
    safe = "".join(char if char.isalnum() else "-" for char in name).strip("-")
    return f"nd-{safe or 'net'}"


def _cidr_entries(values: list[Any]) -> list[str]:
    entries: list[str] = []
    for value in values or []:
        text = str(value)
        if "/" in text:
            entries.append(text)
            continue
        parts = text.split()
        if len(parts) >= 2:
            try:
                prefix = ipaddress.IPv4Network(f"0.0.0.0/{parts[1]}").prefixlen
                entries.append(f"{parts[0]}/{prefix}")
            except ValueError:
                continue
    return entries


def frr_commands(device: Device, interface_map: dict[str, str]) -> list[str]:
    commands = ["configure terminal"]
    for iface in device.interfaces:
        container_iface = interface_map.get(iface.id)
        if not container_iface or not iface.enabled or not iface.cidr:
            continue
        commands.extend(
            [
                f"interface {container_iface}",
                f" ip address {iface.cidr}",
                " no shutdown",
                " exit",
            ]
        )

    for route in device.config.get("staticRoutes", []):
        destination = route.get("destination")
        prefix = route.get("prefix")
        next_hop = route.get("nextHop")
        if destination and prefix is not None and next_hop:
            commands.append(f"ip route {destination}/{prefix} {next_hop}")

    rip = device.config.get("rip") or {}
    if rip.get("enabled"):
        commands.extend(["router rip", " version 2"])
        for network in _cidr_entries(rip.get("networks", [])):
            commands.append(f" network {network}")
        commands.append(" exit")

    ospf = device.config.get("ospf") or {}
    if ospf.get("enabled"):
        area = ospf.get("area", 0)
        commands.append("router ospf")
        for network in _cidr_entries(ospf.get("networks", [])):
            commands.append(f" network {network} area {area}")
        commands.append(" exit")

    bgp = device.config.get("bgp") or {}
    if bgp.get("enabled"):
        commands.append(f"router bgp {bgp.get('asn', 65000)}")
        if bgp.get("routerId"):
            commands.append(f" bgp router-id {bgp['routerId']}")
        for neighbor in bgp.get("neighbors", []):
            commands.append(
                f" neighbor {neighbor.get('ip')} remote-as {neighbor.get('remoteAs')}"
            )
        for network in _cidr_entries(bgp.get("networks", [])):
            commands.append(f" network {network}")
        redistribute = bgp.get("redistribute") or {}
        if redistribute.get("ospf"):
            commands.append(" redistribute ospf")
        if redistribute.get("rip"):
            commands.append(" redistribute rip")
        commands.append(" exit")

    commands.extend(["end", "write memory"])
    return commands


def host_commands(device: Device, interface_map: dict[str, str]) -> list[str]:
    commands: list[str] = []
    default_gateway: str | None = None
    for iface in device.interfaces:
        container_iface = interface_map.get(iface.id)
        if not container_iface or not iface.enabled or not iface.cidr:
            continue
        commands.extend(
            [
                f"ip addr add {iface.cidr} dev {container_iface}",
                f"ip link set {container_iface} up",
            ]
        )
        if iface.gateway and not default_gateway:
            default_gateway = iface.gateway
    if default_gateway:
        commands.append(f"ip route add default via {default_gateway}")
    return commands


def ovs_commands(device: Device, interface_map: dict[str, str]) -> list[str]:
    bridge = "br0"
    commands = [
        "/usr/share/openvswitch/scripts/ovs-ctl start --system-id=random",
        f"ovs-vsctl --may-exist add-br {bridge}",
    ]
    stp = device.config.get("stp") or {}
    if stp.get("enabled"):
        commands.append(f"ovs-vsctl set bridge {bridge} stp_enable=true")
    for iface in device.interfaces:
        container_iface = interface_map.get(iface.id)
        if not container_iface or not iface.enabled:
            continue
        add = f"ovs-vsctl --may-exist add-port {bridge} {container_iface}"
        if iface.mode == "access" and iface.vlan is not None:
            add += f" tag={int(iface.vlan)}"
        elif iface.mode == "trunk":
            trunks = device.config.get("trunkVlans") or [10, 20]
            trunk_values = ",".join(str(int(value)) for value in trunks)
            add += f" trunks={trunk_values}"
        commands.append(add)
    return commands


def netem_args(link: Link) -> list[str]:
    """Build `tc netem` arguments for latency, packet loss, and bandwidth."""
    args: list[str] = []
    if link.latency_ms is not None and float(link.latency_ms) > 0:
        args.extend(["delay", f"{float(link.latency_ms):g}ms"])
    if link.packet_loss_percent is not None and float(link.packet_loss_percent) > 0:
        args.extend(["loss", f"{float(link.packet_loss_percent):g}%"])
    if link.bandwidth_mbps is not None and float(link.bandwidth_mbps) > 0:
        args.extend(["rate", f"{float(link.bandwidth_mbps):g}mbit"])
    return args


def firewall_iptables_commands(device: Device, interface_map: dict[str, str]) -> list[str]:
    """Generate real Linux iptables rules for firewall ACLs and NAT/PAT."""
    commands: list[str] = []
    rules = device.config.get("firewallRules") or []
    for rule in rules:
        if not isinstance(rule, dict):
            continue
        action = "ACCEPT" if str(rule.get("action", "allow")).lower() == "allow" else "DROP"
        proto = str(rule.get("protocol", "ip")).lower()
        parts = ["iptables", "-A", "FORWARD"]
        if proto in {"icmp", "tcp", "udp"}:
            parts.extend(["-p", proto])
        src_ip = str(rule.get("sourceIp") or "").strip()
        if src_ip and src_ip != "any":
            parts.extend(["-s", src_ip])
        dst_ip = str(rule.get("destinationIp") or "").strip()
        if dst_ip and dst_ip != "any":
            parts.extend(["-d", dst_ip])
        port = rule.get("port")
        if port is not None and proto in {"tcp", "udp"}:
            parts.extend(["--dport", str(int(port))])
        parts.extend(["-j", action])
        commands.append(" ".join(parts))

    nat = device.config.get("nat") or {}
    if nat.get("enabled"):
        wan_id = str(nat.get("wanInterfaceId") or "")
        wan_iface = interface_map.get(wan_id) or next(iter(interface_map.values()), None)
        if wan_iface:
            commands.append(f"iptables -t nat -A POSTROUTING -o {wan_iface} -j MASQUERADE")
    return commands


def service_commands(device: Device) -> list[str]:
    """Generate real HTTP and DNS daemon startup commands for server containers."""
    commands: list[str] = []
    services = device.config.get("services") or {}
    http_cfg = services.get("http") or {}
    if http_cfg.get("enabled") or device.type == "server-web":
        port = int(http_cfg.get("port") or 80)
        title = str(http_cfg.get("title") or device.name).replace("'", "")
        html = f"<html><body><h1>{title}</h1><p>Network Design Docker HTTP</p></body></html>"
        commands.append(
            f"mkdir -p /srv/www && printf '%s' '{html}' > /srv/www/index.html && "
            f"nohup python3 -m http.server {port} --directory /srv/www >/tmp/http.log 2>&1 &"
        )

    dns_cfg = services.get("dns") or {}
    if dns_cfg.get("enabled"):
        records: dict[str, str] = {}
        for rec in dns_cfg.get("records") or []:
            if isinstance(rec, dict) and rec.get("host") and rec.get("ip"):
                records[str(rec["host"]).rstrip(".").lower()] = str(rec["ip"])
        if records:
            script = (
                "import socket, struct\n"
                f"RECS = {records!r}\n"
                "s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)\n"
                "s.bind(('0.0.0.0', 53))\n"
                "while True:\n"
                "    data, addr = s.recvfrom(512)\n"
                "    if len(data) < 12: continue\n"
                "    tid = data[:2]\n"
                "    i = 12; labels = []\n"
                "    while i < len(data) and data[i] != 0:\n"
                "        n = data[i]; labels.append(data[i+1:i+1+n].decode('ascii', 'ignore')); i += 1 + n\n"
                "    qend = i + 5; qname = '.'.join(labels).lower()\n"
                "    ip = RECS.get(qname)\n"
                "    if ip:\n"
                "        resp = tid + b'\\x81\\x80\\x00\\x01\\x00\\x01\\x00\\x00\\x00\\x00' + data[12:qend] + b'\\xc0\\x0c\\x00\\x01\\x00\\x01\\x00\\x00\\x00\\x3c\\x00\\x04' + socket.inet_aton(ip)\n"
                "    else:\n"
                "        resp = tid + b'\\x81\\x83\\x00\\x01\\x00\\x00\\x00\\x00\\x00\\x00' + data[12:qend]\n"
                "    s.sendto(resp, addr)\n"
            )
            commands.append(f"nohup python3 -c {script!r} >/tmp/dns.log 2>&1 &")
    return commands


def cloud_nat_commands(device: Device, interface_map: dict[str, str]) -> list[str]:
    """Configure Cloud container as a real NAT gateway via its eth0 bridge uplink."""
    commands = host_commands(device, interface_map)
    commands.append("iptables -t nat -A POSTROUTING -o eth0 -j MASQUERADE")
    return commands
