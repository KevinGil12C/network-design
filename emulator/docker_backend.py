import json
import shutil
import subprocess
from dataclasses import dataclass, field
from typing import Any

from .config import (
    FRR_IMAGE,
    HOST_IMAGE,
    OVS_IMAGE,
    Device,
    Interface,
    Link,
    Topology,
    cloud_nat_commands,
    container_name,
    firewall_iptables_commands,
    frr_commands,
    host_commands,
    link_network,
    netem_args,
    network_name,
    ovs_commands,
    service_commands,
)


@dataclass
class Attachment:
    device: Device
    interface: Interface
    ip: str


@dataclass
class NetworkPlan:
    name: str
    subnet: str
    ipv6_prefix: str = ""
    attachments: list[Attachment] = field(default_factory=list)


class DockerError(RuntimeError):
    pass


def _is_ovs_switch(device: Device | None) -> bool:
    return bool(device and device.is_switch and device.config.get("ovs"))


def build_plan(topology: Topology) -> tuple[list[NetworkPlan], dict[str, dict[str, str]]]:
    plans: dict[str, NetworkPlan] = {}
    for link in topology.links:
        if link.status != "up":
            continue
        source = topology.device(link.source)
        target = topology.device(link.target)
        if not source or not target:
            continue
        source_ovs = _is_ovs_switch(source)
        target_ovs = _is_ovs_switch(target)
        if source.is_switch and not source_ovs:
            name = network_name(f"switch-{source.id}")
        elif target.is_switch and not target_ovs:
            name = network_name(f"switch-{target.id}")
        else:
            name = network_name(f"link-{link.id}")
        subnet = str(link_network(link, topology))
        plan = plans.get(name)
        if not plan:
            plan = NetworkPlan(name=name, subnet=subnet)
            plans[name] = plan
        for device, interface_id in (
            (source, link.source_interface),
            (target, link.target_interface),
        ):
            if device.is_switch and not _is_ovs_switch(device):
                continue
            iface = topology.interface(device.id, interface_id)
            if not iface:
                continue
            if not iface.ip and not _is_ovs_switch(device):
                continue
            plan.attachments.append(
                Attachment(device=device, interface=iface, ip=iface.ip or "")
            )

    interface_maps: dict[str, dict[str, str]] = {
        device.id: {}
        for device in topology.devices
        if not device.is_switch or _is_ovs_switch(device)
    }
    for plan in plans.values():
        for attachment in plan.attachments:
            mapping = interface_maps.setdefault(attachment.device.id, {})
            if attachment.interface.id not in mapping:
                offset = 1 if attachment.device.is_cloud else 0
                mapping[attachment.interface.id] = f"eth{len(mapping) + offset}"
    return list(plans.values()), interface_maps


class DockerBackend:
    def __init__(self, label: str = "nd.managed=true") -> None:
        self.label = label
        self.interface_maps: dict[str, dict[str, str]] = {}

    def available(self) -> bool:
        if not shutil.which("docker"):
            return False
        result = self._run(["docker", "info"], check=False)
        return result.returncode == 0

    def start(self, topology: Topology) -> dict[str, Any]:
        if not self.available():
            raise DockerError("Docker no está disponible en este host")
        self.stop()
        plans, interface_maps = build_plan(topology)
        self.interface_maps = interface_maps

        for index, plan in enumerate(plans, start=1):
            plan.ipv6_prefix = f"fd00:dead:{index:x}"
            self._run(
                [
                    "docker",
                    "network",
                    "create",
                    "--driver",
                    "bridge",
                    "--ipv6",
                    "--subnet",
                    f"{plan.ipv6_prefix}::/64",
                    "--label",
                    self.label,
                    plan.name,
                ]
            )

        for device in topology.devices:
            if device.is_switch and not _is_ovs_switch(device):
                continue
            args = [
                "docker",
                "run",
                "-d",
                "--name",
                container_name(device),
                "--network",
                "bridge" if device.is_cloud else "none",
                "--cap-add",
                "NET_ADMIN",
                "--cap-add",
                "NET_RAW",
                "--cap-add",
                "SYS_ADMIN",
                "--label",
                self.label,
            ]
            if device.is_cloud:
                args.extend(["--sysctl", "net.ipv4.ip_forward=1"])
            if not device.is_router:
                args.extend(["--entrypoint", "/bin/sh", device.image, "-c", "sleep infinity"])
            else:
                startup = (
                    "sed -i 's/^bgpd=no/bgpd=yes/;s/^ospfd=no/ospfd=yes/;s/^ripd=no/ripd=yes/'"
                    " /etc/frr/daemons && exec /usr/lib/frr/docker-start"
                )
                args.extend(["--entrypoint", "/bin/sh", device.image, "-c", startup])
            self._run(args)
            if not device.is_cloud:
                self._run(
                    ["docker", "network", "disconnect", "none", container_name(device)],
                    check=False,
                )

        for plan in plans:
            for host_index, attachment in enumerate(plan.attachments, start=2):
                self._run(
                    [
                        "docker",
                        "network",
                        "connect",
                        "--ip6",
                        f"{plan.ipv6_prefix}::{host_index:x}",
                        plan.name,
                        container_name(attachment.device),
                    ]
                )

        for device in topology.devices:
            if device.is_switch and not _is_ovs_switch(device):
                continue
            name = container_name(device)
            for container_iface in interface_maps.get(device.id, {}).values():
                self._run(
                    ["docker", "exec", name, "ip", "-4", "addr", "flush", "dev", container_iface],
                    check=False,
                )
            if not device.is_cloud:
                self._run(
                    ["docker", "exec", name, "ip", "-4", "route", "flush", "table", "main"],
                    check=False,
                )

        for device in topology.devices:
            if device.is_switch and not _is_ovs_switch(device):
                continue
            mapping = interface_maps.get(device.id, {})
            if device.is_cloud:
                commands = cloud_nat_commands(device, mapping)
            elif _is_ovs_switch(device):
                commands = ovs_commands(device, mapping)
            elif device.is_router:
                commands = frr_commands(device, mapping)
            else:
                commands = host_commands(device, mapping) + service_commands(device)
            if commands:
                self.apply_config(device, commands)
            if device.is_router:
                fw_commands = firewall_iptables_commands(device, mapping)
                if fw_commands:
                    self._run(["docker", "exec", container_name(device), "sh", "-c", " && ".join(fw_commands)])

        self.apply_link_impairment(topology, interface_maps)
        return self.status()

    def stop(self) -> dict[str, Any]:
        self.interface_maps = {}
        containers = self._run(
            ["docker", "ps", "-aq", "--filter", f"label={self.label}"], check=False
        ).stdout.split()
        for container in containers:
            self._run(["docker", "rm", "-f", container], check=False)
        networks = self._run(
            ["docker", "network", "ls", "-q", "--filter", f"label={self.label}"],
            check=False,
        ).stdout.split()
        for network in networks:
            self._run(["docker", "network", "rm", network], check=False)
        return {"removedContainers": len(containers), "removedNetworks": len(networks)}

    def status(self) -> dict[str, Any]:
        result = self._run(
            [
                "docker",
                "ps",
                "-a",
                "--filter",
                f"label={self.label}",
                "--format",
                "{{.Names}}\t{{.Status}}\t{{.ID}}",
            ],
            check=False,
        )
        devices: dict[str, Any] = {}
        for line in result.stdout.splitlines():
            parts = line.split("\t")
            if len(parts) < 3:
                continue
            devices[parts[0]] = {
                "status": parts[1],
                "containerId": parts[2],
                "running": parts[1].startswith("Up"),
            }
        return {"backend": "docker", "devices": devices}

    def apply_config(self, device: Device, commands: list[str]) -> None:
        name = container_name(device)
        if device.is_router:
            payload = "\n".join(commands) + "\n"
            self._run(["docker", "exec", "-i", name, "vtysh"], input=payload)
            return
        script = " && ".join(commands)
        self._run(["docker", "exec", name, "sh", "-c", script])

    def exec_command(self, device: Device, command: str) -> str:
        name = container_name(device)
        stripped = command.strip()
        if device.is_router and not stripped.startswith("ovs-"):
            result = self._run(
                ["docker", "exec", name, "vtysh", "-c", command], check=False, timeout=12
            )
        else:
            result = self._run(
                ["docker", "exec", name, "sh", "-c", command], check=False, timeout=12
            )
        output = result.stdout
        if result.returncode == 124:
            output = f"{output}\n[timeout] El comando excedió 12 s y se detuvo."
        return output

    def open_interactive_process(self, device: Device) -> subprocess.Popen[bytes]:
        name = container_name(device)
        if device.is_router:
            args = [
                "docker",
                "exec",
                "-i",
                name,
                "python3",
                "-c",
                "import pty; pty.spawn(['vtysh'])",
            ]
        else:
            args = ["docker", "exec", "-i", name, "sh", "-i"]
        return subprocess.Popen(
            args,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            bufsize=0,
        )

    def _resolve_link_tc_target(
        self,
        topology: Topology,
        link: Link,
        interface_maps: dict[str, dict[str, str]],
    ) -> tuple[Device, str] | None:
        candidates: list[tuple[Device, str]] = []
        for dev_id, iface_id in (
            (link.source, link.source_interface),
            (link.target, link.target_interface),
        ):
            device = topology.device(dev_id)
            if not device or (device.is_switch and not _is_ovs_switch(device)):
                continue
            linux_iface = interface_maps.get(device.id, {}).get(iface_id)
            if linux_iface:
                candidates.append((device, linux_iface))
        if not candidates:
            return None
        for device, linux_iface in candidates:
            if device.is_router:
                return device, linux_iface
        return candidates[0]

    def _run_tc(self, device: Device, tc_args: list[str]) -> None:
        name = container_name(device)
        if device.is_router:
            self._run(["docker", "exec", name, "tc", *tc_args], check=False)
            return
        self._run(
            [
                "docker",
                "run",
                "--rm",
                "--net",
                f"container:{name}",
                "--cap-add",
                "NET_ADMIN",
                "--cap-add",
                "SYS_ADMIN",
                "--entrypoint",
                "/sbin/tc",
                FRR_IMAGE,
                *tc_args,
            ],
            check=False,
        )

    def apply_link_impairment(
        self,
        topology: Topology,
        interface_maps: dict[str, dict[str, str]] | None = None,
    ) -> None:
        maps = interface_maps if interface_maps is not None else self.interface_maps
        for link in topology.links:
            if link.status != "up":
                continue
            args = netem_args(link)
            if not args:
                continue
            target = self._resolve_link_tc_target(topology, link, maps)
            if not target:
                continue
            device, linux_iface = target
            self._run_tc(device, ["qdisc", "replace", "dev", linux_iface, "root", "netem", *args])

    def update_link_impairment(
        self,
        topology: Topology,
        link_id: str,
        latency_ms: float | None = None,
        bandwidth_mbps: float | None = None,
        packet_loss_percent: float | None = None,
    ) -> dict[str, Any]:
        link = next((item for item in topology.links if item.id == link_id), None)
        if not link:
            raise DockerError(f"Enlace {link_id} no encontrado")
        link.latency_ms = latency_ms
        link.bandwidth_mbps = bandwidth_mbps
        link.packet_loss_percent = packet_loss_percent
        target = self._resolve_link_tc_target(topology, link, self.interface_maps)
        if not target:
            return {"linkId": link_id, "applied": False, "args": []}
        device, linux_iface = target
        args = netem_args(link)
        if args:
            self._run_tc(device, ["qdisc", "replace", "dev", linux_iface, "root", "netem", *args])
        else:
            self._run_tc(device, ["qdisc", "del", "dev", linux_iface, "root"])
        return {
            "linkId": link_id,
            "applied": True,
            "deviceId": device.id,
            "interface": linux_iface,
            "args": args,
        }

    def capture_packets(
        self,
        device: Device,
        interface_id: str | None = None,
        duration_sec: float = 3.0,
        max_packets: int = 80,
    ) -> dict[str, Any]:
        name = container_name(device)
        device_map = self.interface_maps.get(device.id, {})
        linux_iface = (
            device_map.get(interface_id)
            if interface_id
            else next(iter(device_map.values()), None)
        ) or "eth0"
        duration = max(0.5, min(float(duration_sec), 10.0))
        limit = max(1, min(int(max_packets), 300))
        sniffer = (
            "import json, socket, struct, time\n"
            f"iface = {linux_iface!r}\n"
            f"deadline = time.monotonic() + {duration}\n"
            f"limit = {limit}\n"
            "s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.ntohs(3))\n"
            "s.bind((iface, 0))\n"
            "s.settimeout(0.2)\n"
            "rows = []\n"
            "while time.monotonic() < deadline and len(rows) < limit:\n"
            "    try:\n"
            "        frame, _ = s.recvfrom(65535)\n"
            "    except socket.timeout:\n"
            "        continue\n"
            "    if len(frame) < 14:\n"
            "        continue\n"
            "    ts = int(time.time() * 1000)\n"
            "    eth_proto = struct.unpack('!H', frame[12:14])[0]\n"
            "    if eth_proto == 0x0806 and len(frame) >= 42:\n"
            "        op = struct.unpack('!H', frame[20:22])[0]\n"
            "        spa = socket.inet_ntoa(frame[28:32])\n"
            "        tpa = socket.inet_ntoa(frame[38:42])\n"
            "        info = f'Who has {tpa}? Tell {spa}' if op == 1 else f'{spa} is at ' + ':'.join(f'{b:02x}' for b in frame[22:28])\n"
            "        rows.append({'timeAbsoluteMs': ts, 'source': spa, 'destination': tpa, 'protocol': 'ARP', 'length': len(frame), 'ttl': 64, 'info': info})\n"
            "    elif eth_proto == 0x0800 and len(frame) >= 34:\n"
            "        ihl = (frame[14] & 0x0f) * 4\n"
            "        if len(frame) < 14 + ihl:\n"
            "            continue\n"
            "        ttl = frame[22]\n"
            "        proto = frame[23]\n"
            "        src = socket.inet_ntoa(frame[26:30])\n"
            "        dst = socket.inet_ntoa(frame[30:34])\n"
            "        off = 14 + ihl\n"
            "        entry = {'timeAbsoluteMs': ts, 'source': src, 'destination': dst, 'protocol': f'IP({proto})', 'length': len(frame), 'ttl': ttl, 'info': f'IPv4 proto={proto}'}\n"
            "        if proto == 1 and len(frame) >= off + 4:\n"
            "            itype = frame[off]\n"
            "            entry['protocol'] = 'ICMP'\n"
            "            entry['info'] = 'Echo (ping) request' if itype == 8 else ('Echo (ping) reply' if itype == 0 else f'ICMP type={itype}')\n"
            "        elif proto == 6 and len(frame) >= off + 14:\n"
            "            sp, dp = struct.unpack('!HH', frame[off:off+4])\n"
            "            entry['protocol'] = 'TCP'\n"
            "            entry['sourcePort'] = sp\n"
            "            entry['destinationPort'] = dp\n"
            "            entry['info'] = f'{sp} -> {dp}'\n"
            "        elif proto == 17 and len(frame) >= off + 8:\n"
            "            sp, dp = struct.unpack('!HH', frame[off:off+4])\n"
            "            entry['protocol'] = 'DNS' if (sp == 53 or dp == 53) else 'UDP'\n"
            "            entry['sourcePort'] = sp\n"
            "            entry['destinationPort'] = dp\n"
            "            entry['info'] = f'{sp} -> {dp}'\n"
            "        rows.append(entry)\n"
            "s.close()\n"
            "print(json.dumps(rows))\n"
        )
        result = self._run(
            [
                "docker",
                "run",
                "--rm",
                "--net",
                f"container:{name}",
                "--cap-add",
                "NET_RAW",
                "--cap-add",
                "NET_ADMIN",
                "--cap-add",
                "SYS_ADMIN",
                "--entrypoint",
                "/usr/bin/python3",
                FRR_IMAGE,
                "-c",
                sniffer,
            ],
            check=False,
            timeout=int(duration) + 8,
        )
        packets: list[dict[str, Any]] = []
        if result.stdout.strip():
            try:
                parsed = json.loads(result.stdout.strip())
                if isinstance(parsed, list):
                    packets = parsed
            except json.JSONDecodeError:
                packets = []
        return {
            "deviceId": device.id,
            "interface": linux_iface,
            "durationSec": duration,
            "packets": packets,
        }

    @staticmethod
    def _run(
        args: list[str],
        check: bool = True,
        input: str | None = None,
        timeout: int | None = None,
    ):
        try:
            result = subprocess.run(
                args,
                input=input,
                text=True,
                capture_output=True,
                check=False,
                timeout=timeout,
            )
        except subprocess.TimeoutExpired as exc:
            stdout = exc.stdout or ''
            if isinstance(stdout, bytes):
                stdout = stdout.decode('utf-8', 'replace')
            return subprocess.CompletedProcess(args, 124, stdout, '')
        if check and result.returncode != 0:
            raise DockerError(
                f"{' '.join(args)}: {result.stderr.strip() or result.stdout.strip()}"
            )
        return result
