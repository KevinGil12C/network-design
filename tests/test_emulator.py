import ipaddress
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from emulator.config import (
    FRR_IMAGE,
    OVS_IMAGE,
    cloud_nat_commands,
    firewall_iptables_commands,
    frr_commands,
    host_commands,
    link_network,
    netem_args,
    ovs_commands,
    parse_topology,
    service_commands,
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
        self.assertEqual(topology.options, {})

    def test_link_network_uses_source_subnet(self):
        topology = parse_topology(sample_payload())
        network = link_network(topology.links[0], topology)
        self.assertEqual(network, ipaddress.IPv4Network("192.168.1.0/24", strict=False))

    def test_parse_topology_preserves_options_vlan_mode_and_ovs(self):
        topology = parse_topology(ovs_payload())
        self.assertEqual(topology.options, {"ovs": True})
        sw1 = topology.device("sw1")
        self.assertTrue(sw1.config.get("ovs"))
        self.assertEqual(sw1.interfaces[0].vlan, 10)
        self.assertEqual(sw1.interfaces[0].mode, "access")
        self.assertEqual(sw1.interfaces[1].mode, "trunk")

    def test_ovs_commands_access_trunk_stp(self):
        topology = parse_topology(ovs_payload())
        sw1 = topology.device("sw1")
        commands = ovs_commands(sw1, {"p1": "eth0", "p2": "eth1"})
        joined = "\n".join(commands)
        self.assertIn("ovs-vsctl --may-exist add-br br0", joined)
        self.assertIn("stp_enable=true", joined)
        self.assertIn("add-port br0 eth0 tag=10", joined)
        self.assertIn("add-port br0 eth1 trunks=10,20", joined)

    def test_link_switch_switch_without_ip_does_not_fail_in_ovs_mode(self):
        topology = parse_topology(ovs_payload())
        network = link_network(topology.links[1], topology)
        self.assertEqual(network.prefixlen, 30)
        self.assertTrue(str(network).startswith("169.254."))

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

    def test_build_plan_ovs_maps_switch_interfaces(self):
        topology = parse_topology(ovs_payload())
        plans, interfaces = build_plan(topology)
        self.assertEqual(interfaces["sw1"], {"p1": "eth0", "p2": "eth1"})
        self.assertEqual(interfaces["sw2"], {"p1": "eth0"})
        self.assertEqual(interfaces["pc1"], {"eth0": "eth0"})
        self.assertTrue(any(plan.name == "nd-link-l2" for plan in plans))


def ovs_payload():
    return {
        "options": {"ovs": True},
        "devices": [
            {
                "id": "sw1",
                "name": "SW1",
                "type": "switch-l2",
                "interfaces": [
                    {"id": "p1", "name": "Fa0/1", "vlan": 10, "mode": "access"},
                    {"id": "p2", "name": "Fa0/2", "mode": "trunk"},
                ],
                "config": {"stp": {"enabled": True}, "trunkVlans": [10, 20]},
            },
            {
                "id": "sw2",
                "name": "SW2",
                "type": "switch-l2",
                "interfaces": [
                    {"id": "p1", "name": "Fa0/1", "mode": "trunk"},
                ],
                "config": {"trunkVlans": [10, 20]},
            },
            {
                "id": "pc1",
                "name": "PC1",
                "type": "pc",
                "interfaces": [
                    {"id": "eth0", "name": "eth0", "ip": "192.168.10.10", "mask": "255.255.255.0", "gateway": "192.168.10.1"}
                ],
                "config": {},
            },
        ],
        "links": [
            {
                "id": "l1",
                "source": "pc1",
                "sourceInterface": "eth0",
                "target": "sw1",
                "targetInterface": "p1",
                "status": "up",
            },
            {
                "id": "l2",
                "source": "sw1",
                "sourceInterface": "p2",
                "target": "sw2",
                "targetInterface": "p1",
                "status": "up",
            },
        ],
    }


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

    def test_default_without_flag_does_not_create_ovs_containers(self):
        payload = sample_payload()
        payload["devices"].append(
            {
                "id": "sw1",
                "name": "SW1",
                "type": "switch-l2",
                "interfaces": [{"id": "p1", "name": "Fa0/1"}],
                "config": {},
            }
        )
        topology = parse_topology(payload)
        calls: list[list[str]] = []

        def fake_run(self, args, check=True, input=None, timeout=None):
            calls.append(args)
            return SimpleNamespace(returncode=0, stdout="", stderr="")

        with (
            patch("emulator.docker_backend.shutil.which", return_value="docker"),
            patch.object(DockerBackend, "_run", fake_run),
        ):
            DockerBackend().start(topology)

        run_calls = [args for args in calls if args[:2] == ["docker", "run"]]
        self.assertFalse(any(OVS_IMAGE in args for args in run_calls))
        self.assertFalse(any("ovs-vsctl" in " ".join(args) for args in calls))

    def test_start_with_ovs_flag_creates_switch_connects_and_applies_config(self):
        topology = parse_topology(ovs_payload())
        calls: list[list[str]] = []

        def fake_run(self, args, check=True, input=None, timeout=None):
            calls.append(args)
            return SimpleNamespace(returncode=0, stdout="", stderr="")

        with (
            patch("emulator.docker_backend.shutil.which", return_value="docker"),
            patch.object(DockerBackend, "_run", fake_run),
        ):
            DockerBackend().start(topology)

        run_calls = [args for args in calls if args[:2] == ["docker", "run"]]
        self.assertTrue(any("nd-sw1" in args and OVS_IMAGE in args for args in run_calls))
        self.assertTrue(
            any(
                args[:3] == ["docker", "network", "connect"] and args[-1] == "nd-sw1"
                for args in calls
            )
        )
        self.assertTrue(
            any(
                args[:3] == ["docker", "exec", "nd-sw1"]
                and "ovs-vsctl --may-exist add-br br0" in " ".join(args)
                for args in calls
            )
        )

    def test_exec_ovs_command_uses_switch_shell_with_timeout(self):
        topology = parse_topology(ovs_payload())
        calls: list[tuple[list[str], int | None]] = []

        def fake_run(self, args, check=True, input=None, timeout=None):
            calls.append((args, timeout))
            return SimpleNamespace(returncode=0, stdout="Bridge br0", stderr="")

        with patch.object(DockerBackend, "_run", fake_run):
            output = DockerBackend().exec_command(topology.device("sw1"), "ovs-vsctl show")

        self.assertIn("Bridge br0", output)
        self.assertIn(
            (["docker", "exec", "nd-sw1", "sh", "-c", "ovs-vsctl show"], 12),
            calls,
        )


class AgentAuthTests(unittest.TestCase):
    def test_is_authorized_with_and_without_token(self):
        from emulator.agent import is_authorized

        self.assertTrue(is_authorized({}, None))
        self.assertFalse(is_authorized({}, "mi-token"))
        self.assertFalse(is_authorized({"Authorization": "Bearer otro"}, "mi-token"))
        self.assertTrue(is_authorized({"Authorization": "Bearer mi-token"}, "mi-token"))
        self.assertTrue(is_authorized({"X-ND-Token": "mi-token"}, "mi-token"))


class NetemAndCaptureTests(unittest.TestCase):
    def test_netem_args_and_impairment_application(self):
        payload = sample_payload()
        payload["links"][0]["latencyMs"] = 45
        payload["links"][0]["packetLossPercent"] = 2.5
        payload["links"][0]["bandwidthMbps"] = 10
        topology = parse_topology(payload)

        self.assertEqual(
            netem_args(topology.links[0]),
            ["delay", "45ms", "loss", "2.5%", "rate", "10mbit"],
        )

        calls: list[list[str]] = []

        def fake_run(self, args, check=True, input=None, timeout=None):
            calls.append(args)
            return SimpleNamespace(returncode=0, stdout="", stderr="")

        with (
            patch("emulator.docker_backend.shutil.which", return_value="docker"),
            patch.object(DockerBackend, "_run", fake_run),
        ):
            backend = DockerBackend()
            backend.start(topology)
            res = backend.update_link_impairment(topology, "l1", latency_ms=20)

        self.assertTrue(any("netem" in args and "45ms" in args for args in calls))
        self.assertTrue(res["applied"])
        self.assertEqual(res["args"], ["delay", "20ms"])

    def test_capture_packets_parses_json_output(self):
        topology = parse_topology(sample_payload())

        def fake_run(self, args, check=True, input=None, timeout=None):
            return SimpleNamespace(
                returncode=0,
                stdout='[{"timeAbsoluteMs": 1000, "source": "192.168.1.10", "destination": "10.0.0.2", "protocol": "ICMP", "length": 98, "ttl": 63, "info": "Echo (ping) request"}]',
                stderr="",
            )

        with patch.object(DockerBackend, "_run", fake_run):
            backend = DockerBackend()
            backend.interface_maps = {"pc1": {"eth0": "eth0"}}
            result = backend.capture_packets(topology.device("pc1"), duration_sec=1.0)

        self.assertEqual(result["deviceId"], "pc1")
        self.assertEqual(result["interface"], "eth0")
        self.assertEqual(len(result["packets"]), 1)
        self.assertEqual(result["packets"][0]["protocol"], "ICMP")

    def test_websocket_helpers_and_query_token_auth(self):
        import socket
        from emulator.agent import is_authorized, ws_accept_key, ws_recv_frame, ws_send_frame

        self.assertEqual(
            ws_accept_key("dGhlIHNhbXBsZSBub25jZQ=="),
            "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=",
        )
        self.assertTrue(is_authorized({}, "mi-token", "mi-token"))
        self.assertFalse(is_authorized({}, "mi-token", "malo"))

        a, b = socket.socketpair()
        try:
            ws_send_frame(a, 0x1, b"show version\n")
            frame = ws_recv_frame(b)
            self.assertEqual(frame, (0x1, b"show version\n"))
        finally:
            a.close()
            b.close()

    def test_firewall_iptables_and_service_commands(self):
        topology = parse_topology(
            {
                "devices": [
                    {
                        "id": "fw1",
                        "name": "FW1",
                        "type": "firewall",
                        "interfaces": [
                            {"id": "wan", "name": "eth0", "ip": "203.0.113.2", "mask": "255.255.255.0"}
                        ],
                        "config": {
                            "firewallRules": [
                                {"action": "allow", "protocol": "tcp", "destinationIp": "10.0.1.10", "port": 80},
                                {"action": "deny", "protocol": "icmp", "sourceIp": "10.0.2.0/24"},
                            ],
                            "nat": {"enabled": True, "wanInterfaceId": "wan"},
                        },
                    },
                    {
                        "id": "srv1",
                        "name": "WebDNS",
                        "type": "server-web",
                        "interfaces": [
                            {"id": "e0", "name": "eth0", "ip": "10.0.1.10", "mask": "255.255.255.0"}
                        ],
                        "config": {
                            "services": {
                                "http": {"enabled": True, "port": 8080},
                                "dns": {"enabled": True, "records": [{"host": "web.local", "ip": "10.0.1.10"}]},
                            }
                        },
                    },
                ],
                "links": [],
            }
        )
        fw_cmds = firewall_iptables_commands(topology.device("fw1"), {"wan": "eth0"})
        self.assertEqual(
            fw_cmds,
            [
                "iptables -A FORWARD -p tcp -d 10.0.1.10 --dport 80 -j ACCEPT",
                "iptables -A FORWARD -p icmp -s 10.0.2.0/24 -j DROP",
                "iptables -t nat -A POSTROUTING -o eth0 -j MASQUERADE",
            ],
        )
        srv = topology.device("srv1")
        self.assertEqual(srv.image, FRR_IMAGE)
        srv_cmds = service_commands(srv)
        self.assertTrue(any("http.server 8080" in cmd for cmd in srv_cmds))
        self.assertTrue(any("web.local" in cmd for cmd in srv_cmds))

    def test_cloud_nat_reserves_eth0_for_bridge(self):
        topology = parse_topology(
            {
                "devices": [
                    {
                        "id": "c1",
                        "name": "Cloud",
                        "type": "cloud",
                        "interfaces": [{"id": "lan", "name": "eth1", "ip": "10.0.99.1", "mask": "255.255.255.0"}],
                    },
                    {
                        "id": "pc1",
                        "name": "PC1",
                        "type": "pc",
                        "interfaces": [{"id": "e0", "name": "eth0", "ip": "10.0.99.10", "mask": "255.255.255.0", "gateway": "10.0.99.1"}],
                    },
                ],
                "links": [
                    {"id": "l1", "source": "c1", "sourceInterface": "lan", "target": "pc1", "targetInterface": "e0", "status": "up"}
                ],
            }
        )
        _, interface_maps = build_plan(topology)
        self.assertEqual(interface_maps["c1"], {"lan": "eth1"})
        cmds = cloud_nat_commands(topology.device("c1"), interface_maps["c1"])
        self.assertIn("iptables -t nat -A POSTROUTING -o eth0 -j MASQUERADE", cmds)
        self.assertIn("ip addr add 10.0.99.1/24 dev eth1", cmds)


if __name__ == "__main__":
    unittest.main()
