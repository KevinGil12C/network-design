import ipaddress
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from emulator.config import (
    frr_commands,
    host_commands,
    link_network,
    parse_topology,
)
from emulator.docker_backend import DockerBackend, build_plan


def sample_payload():
    return {
        "devices": [
            {
                "id": "r1",
                "name": "R1",
                "type": "router",
                "interfaces": [
                    {"id": "g0", "name": "GigabitEthernet0/0", "ip": "192.168.1.1", "mask": "255.255.255.0"},
                    {"id": "g1", "name": "GigabitEthernet0/1", "ip": "10.0.0.1", "mask": "255.255.255.252"},
                ],
                "config": {
                    "staticRoutes": [
                        {"destination": "172.16.0.0", "prefix": 16, "nextHop": "10.0.0.2"}
                    ],
                    "ospf": {"enabled": True, "area": 0, "networks": ["10.0.0.0/30"]},
                    "bgp": {
                        "enabled": True,
                        "asn": 65000,
                        "routerId": "1.1.1.1",
                        "neighbors": [{"ip": "10.0.0.2", "remoteAs": 65001}],
                        "networks": ["192.168.1.0/24"],
                        "redistribute": {"ospf": True, "rip": False},
                    },
                },
            },
            {
                "id": "r2",
                "name": "R2",
                "type": "router",
                "interfaces": [
                    {"id": "g0", "name": "GigabitEthernet0/0", "ip": "10.0.0.2", "mask": "255.255.255.252"}
                ],
                "config": {},
            },
            {
                "id": "pc1",
                "name": "PC1",
                "type": "pc",
                "interfaces": [
                    {"id": "eth0", "name": "eth0", "ip": "192.168.1.10", "mask": "255.255.255.0", "gateway": "192.168.1.1"}
                ],
                "config": {},
            },
        ],
        "links": [
            {
                "id": "l1",
                "source": "pc1",
                "sourceInterface": "eth0",
                "target": "r1",
                "targetInterface": "g0",
                "status": "up",
            },
            {
                "id": "l2",
                "source": "r1",
                "sourceInterface": "g1",
                "target": "r2",
                "targetInterface": "g0",
                "status": "up",
            },
        ],
    }


class ConfigTests(unittest.TestCase):
    def test_parse_topology(self):
        topology = parse_topology(sample_payload())
        self.assertEqual(len(topology.devices), 3)
        self.assertEqual(len(topology.links), 2)
        self.assertEqual(topology.interface("r1", "g1").prefix, 30)

    def test_link_network_uses_source_subnet(self):
        topology = parse_topology(sample_payload())
        network = link_network(topology.links[0], topology)
        self.assertEqual(network, ipaddress.IPv4Network("192.168.1.0/24", strict=False))

    def test_frr_commands(self):
        topology = parse_topology(sample_payload())
        router = topology.device("r1")
        commands = frr_commands(router, {"g0": "eth0", "g1": "eth1"})
        joined = "\n".join(commands)
        self.assertIn("interface eth1", joined)
        self.assertIn("ip address 10.0.0.1/30", joined)
        self.assertIn("ip route 172.16.0.0/16 10.0.0.2", joined)
        self.assertIn("network 10.0.0.0/30 area 0", joined)
        self.assertIn("router bgp 65000", joined)
        self.assertIn("neighbor 10.0.0.2 remote-as 65001", joined)
        self.assertIn("redistribute ospf", joined)

    def test_host_commands(self):
        topology = parse_topology(sample_payload())
        pc = topology.device("pc1")
        commands = host_commands(pc, {"eth0": "eth0"})
        joined = "\n".join(commands)
        self.assertIn("ip addr add 192.168.1.10/24 dev eth0", joined)
        self.assertIn("ip route add default via 192.168.1.1", joined)


class PlanTests(unittest.TestCase):
    def test_build_plan_assigns_interfaces_in_order(self):
        topology = parse_topology(sample_payload())
        plans, interfaces = build_plan(topology)
        self.assertEqual(interfaces["r1"], {"g0": "eth0", "g1": "eth1"})
        self.assertEqual(interfaces["pc1"], {"eth0": "eth0"})
        self.assertEqual(len(plans), 2)
        self.assertTrue(any(plan.subnet == "10.0.0.0/30" for plan in plans))


class BackendTests(unittest.TestCase):
    def test_start_uses_isolated_networks_and_manual_ipv4(self):
        topology = parse_topology(sample_payload())
        calls: list[list[str]] = []

        def fake_run(self, args, check=True, input=None):
            calls.append(args)
            return SimpleNamespace(returncode=0, stdout="", stderr="")

        with (
            patch("emulator.docker_backend.shutil.which", return_value="docker"),
            patch.object(DockerBackend, "_run", fake_run),
        ):
            DockerBackend().start(topology)

        run_index = next(
            index
            for index, args in enumerate(calls)
            if args[:2] == ["docker", "run"] and "nd-r1" in args
        )
        self.assertEqual(
            calls[run_index + 1],
            ["docker", "network", "disconnect", "none", "nd-r1"],
        )

        run_calls = [args for args in calls if args[:2] == ["docker", "run"]]
        create_calls = [args for args in calls if args[:3] == ["docker", "network", "create"]]
        connect_calls = [args for args in calls if args[:3] == ["docker", "network", "connect"]]
        self.assertTrue(
            all(
                "--cap-add" in args and "NET_ADMIN" in args and "SYS_ADMIN" in args
                for args in run_calls
            )
        )
        self.assertTrue(all("--ipv6" in args for args in create_calls))
        self.assertTrue(
            all("--ip6" in args and "--ip" not in args for args in connect_calls)
        )
        self.assertTrue(
            any(
                args[:5] == ["docker", "exec", "nd-pc1", "ip", "-4"]
                and "flush" in args
                for args in calls
            )
        )

    def test_exec_command_limits_real_command_time(self):
        calls: list[tuple[list[str], int | None]] = []

        def fake_run(self, args, check=True, input=None, timeout=None):
            calls.append((args, timeout))
            return SimpleNamespace(returncode=0, stdout="PING 8.8.8.8", stderr="")

        topology = parse_topology(sample_payload())
        with patch.object(DockerBackend, "_run", fake_run):
            output = DockerBackend().exec_command(topology.device("pc1"), "ping 8.8.8.8 -c 4")

        self.assertIn("PING 8.8.8.8", output)
        self.assertIn(
            (["docker", "exec", "nd-pc1", "sh", "-c", "ping 8.8.8.8 -c 4"], 12),
            calls,
        )


if __name__ == "__main__":
    unittest.main()
