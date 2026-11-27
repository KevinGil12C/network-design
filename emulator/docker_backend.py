import shutil
import subprocess
from dataclasses import dataclass, field
from typing import Any

from .config import (
    HOST_IMAGE,
    OVS_IMAGE,
    Device,
    Interface,
    Topology,
    container_name,
    frr_commands,
    host_commands,
    link_network,
    network_name,
    ovs_commands,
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
                mapping[attachment.interface.id] = f"eth{len(mapping)}"
    return list(plans.values()), interface_maps


class DockerBackend:
    def __init__(self, label: str = "nd.managed=true") -> None:
        self.label = label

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
                "none",
                "--cap-add",
                "NET_ADMIN",
                "--cap-add",
                "NET_RAW",
                "--cap-add",
                "SYS_ADMIN",
                "--label",
                self.label,
            ]
            if device.image == HOST_IMAGE:
                args.extend(["--entrypoint", "/bin/sh", device.image, "-c", "sleep infinity"])
            elif device.image == OVS_IMAGE:
                args.extend(["--entrypoint", "/bin/sh", device.image, "-c", "sleep infinity"])
            else:
                startup = (
                    "sed -i 's/^bgpd=no/bgpd=yes/;s/^ospfd=no/ospfd=yes/;s/^ripd=no/ripd=yes/'"
                    " /etc/frr/daemons && exec /usr/lib/frr/docker-start"
                )
                args.extend(["--entrypoint", "/bin/sh", device.image, "-c", startup])
            self._run(args)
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
            self._run(
                ["docker", "exec", name, "ip", "-4", "route", "flush", "table", "main"],
                check=False,
            )

        for device in topology.devices:
            if device.is_switch and not _is_ovs_switch(device):
                continue
            mapping = interface_maps.get(device.id, {})
            if _is_ovs_switch(device):
                commands = ovs_commands(device, mapping)
            elif device.is_router:
                commands = frr_commands(device, mapping)
            else:
                commands = host_commands(device, mapping)
            if commands:
                self.apply_config(device, commands)

        return self.status()

    def stop(self) -> dict[str, Any]:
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
