import argparse
import base64
import hashlib
import hmac
import os
import secrets
import struct
import threading
from dataclasses import asdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from json import dumps, loads
from urllib.parse import parse_qs, urlparse

from .config import parse_topology
from .docker_backend import DockerBackend

STATE = {
    "backend": DockerBackend(),
    "topology": None,
    "token": os.environ.get("ND_EMULATOR_TOKEN", "").strip() or None,
}
LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}
WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def ws_accept_key(client_key: str) -> str:
    digest = hashlib.sha1((client_key.strip() + WS_GUID).encode("utf-8")).digest()
    return base64.b64encode(digest).decode("ascii")


def _recv_exact(sock, size: int) -> bytes | None:
    chunks: list[bytes] = []
    remaining = size
    while remaining > 0:
        chunk = sock.recv(remaining)
        if not chunk:
            return None
        chunks.append(chunk)
        remaining -= len(chunk)
    return b"".join(chunks)


def ws_recv_frame(sock) -> tuple[int, bytes] | None:
    header = _recv_exact(sock, 2)
    if not header:
        return None
    b1, b2 = header[0], header[1]
    opcode = b1 & 0x0F
    masked = bool(b2 & 0x80)
    length = b2 & 0x7F
    if length == 126:
        ext = _recv_exact(sock, 2)
        if not ext:
            return None
        length = struct.unpack("!H", ext)[0]
    elif length == 127:
        ext = _recv_exact(sock, 8)
        if not ext:
            return None
        length = struct.unpack("!Q", ext)[0]
    mask = _recv_exact(sock, 4) if masked else b""
    if masked and not mask:
        return None
    payload = _recv_exact(sock, length) if length > 0 else b""
    if payload is None:
        return None
    if masked:
        payload = bytes(payload[i] ^ mask[i % 4] for i in range(length))
    return opcode, payload


def ws_send_frame(sock, opcode: int, payload: bytes, lock=None) -> None:
    length = len(payload)
    header = bytearray([0x80 | (opcode & 0x0F)])
    if length < 126:
        header.append(length)
    elif length < 65536:
        header.append(126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", length))
    frame = bytes(header) + payload
    if lock is not None:
        with lock:
            sock.sendall(frame)
    else:
        sock.sendall(frame)


def is_authorized(headers, expected_token: str | None, query_token: str = "") -> bool:
    if not expected_token:
        return True
    auth = headers.get("Authorization", "")
    if auth.startswith("Bearer ") and hmac.compare_digest(auth[7:].strip(), expected_token):
        return True
    header_token = headers.get("X-ND-Token", "").strip()
    if header_token and hmac.compare_digest(header_token, expected_token):
        return True
    if query_token and hmac.compare_digest(query_token.strip(), expected_token):
        return True
    return False


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        return

    def _cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-ND-Token")

    def _send(self, status: int, payload: object) -> None:
        body = dumps(payload).encode("utf-8")
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if not length:
            return {}
        return loads(self.rfile.read(length).decode("utf-8"))

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _handle_ws_terminal(self, device_id: str) -> None:
        ws_key = self.headers.get("Sec-WebSocket-Key", "")
        if not ws_key:
            self._send(400, {"error": "Falta Sec-WebSocket-Key"})
            return
        topology = STATE["topology"]
        if not topology:
            self._send(400, {"error": "No hay topología iniciada"})
            return
        device = topology.device(device_id)
        if not device:
            self._send(404, {"error": "Dispositivo no encontrado"})
            return

        self.send_response(101, "Switching Protocols")
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", ws_accept_key(ws_key))
        self.end_headers()

        proc = STATE["backend"].open_interactive_process(device)
        send_lock = threading.Lock()
        closed = threading.Event()

        def pump_stdout() -> None:
            try:
                assert proc.stdout is not None
                fd = proc.stdout.fileno()
                while not closed.is_set():
                    chunk = os.read(fd, 4096)
                    if not chunk:
                        break
                    ws_send_frame(self.connection, 0x1, chunk, send_lock)
            except OSError:
                pass
            finally:
                if not closed.is_set():
                    closed.set()
                    try:
                        ws_send_frame(self.connection, 0x8, b"", send_lock)
                    except OSError:
                        pass

        reader = threading.Thread(target=pump_stdout, daemon=True)
        reader.start()

        try:
            while not closed.is_set():
                frame = ws_recv_frame(self.connection)
                if frame is None:
                    break
                opcode, payload = frame
                if opcode == 0x8:
                    break
                if opcode == 0x9:
                    ws_send_frame(self.connection, 0xA, payload, send_lock)
                    continue
                if opcode in (0x1, 0x2) and proc.stdin is not None:
                    proc.stdin.write(payload)
                    proc.stdin.flush()
        except OSError:
            pass
        finally:
            closed.set()
            try:
                proc.terminate()
                proc.wait(timeout=2)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)
        query_token = (qs.get("token") or [""])[0]
        backend = STATE["backend"]
        try:
            if path == "/health":
                self._send(
                    200,
                    {
                        "ok": backend.available(),
                        "backend": "docker",
                        "authRequired": bool(STATE["token"]),
                        "message": "Docker disponible" if backend.available() else "Docker no disponible",
                    },
                )
                return
            if not is_authorized(self.headers, STATE["token"], query_token):
                self._send(401, {"error": "Token de emulador inválido o faltante"})
                return
            if path == "/ws/terminal":
                device_id = (qs.get("deviceId") or [""])[0]
                self._handle_ws_terminal(device_id)
                return
            if path == "/api/status":
                self._send(200, backend.status())
                return
            if path == "/api/topology":
                topology = STATE["topology"]
                self._send(200, asdict(topology) if topology else {})
                return
            self._send(404, {"error": "Ruta no encontrada"})
        except Exception as error:
            self._send(500, {"error": str(error)})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        backend = STATE["backend"]
        try:
            if not is_authorized(self.headers, STATE["token"]):
                self._send(401, {"error": "Token de emulador inválido o faltante"})
                return
            body = self._body()
            if path == "/api/topology/start":
                topology = parse_topology(body)
                STATE["topology"] = topology
                self._send(200, backend.start(topology))
                return
            if path == "/api/topology/stop":
                self._send(200, backend.stop())
                return
            if path == "/api/exec":
                topology = STATE["topology"]
                if not topology:
                    self._send(400, {"error": "No hay topología iniciada"})
                    return
                device = topology.device(str(body.get("deviceId", "")))
                if not device:
                    self._send(404, {"error": "Dispositivo no encontrado"})
                    return
                output = backend.exec_command(device, str(body.get("command", "")))
                self._send(200, {"deviceId": device.id, "output": output})
                return
            if path == "/api/link/impairment":
                topology = STATE["topology"]
                if not topology:
                    self._send(400, {"error": "No hay topología iniciada"})
                    return
                result = backend.update_link_impairment(
                    topology,
                    str(body.get("linkId", "")),
                    latency_ms=body.get("latencyMs"),
                    bandwidth_mbps=body.get("bandwidthMbps"),
                    packet_loss_percent=body.get("packetLossPercent"),
                )
                self._send(200, result)
                return
            if path == "/api/capture":
                topology = STATE["topology"]
                if not topology:
                    self._send(400, {"error": "No hay topología iniciada"})
                    return
                device = topology.device(str(body.get("deviceId", "")))
                if not device:
                    self._send(404, {"error": "Dispositivo no encontrado"})
                    return
                result = backend.capture_packets(
                    device,
                    interface_id=body.get("interfaceId"),
                    duration_sec=float(body.get("durationSec", 3.0)),
                    max_packets=int(body.get("maxPackets", 80)),
                )
                self._send(200, result)
                return
            self._send(404, {"error": "Ruta no encontrada"})
        except Exception as error:
            self._send(500, {"error": str(error)})


def main() -> None:
    parser = argparse.ArgumentParser(prog="network-design-emulator")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--token", default=os.environ.get("ND_EMULATOR_TOKEN", ""))
    args = parser.parse_args()

    token = args.token.strip()
    if not token and args.host not in LOCAL_HOSTS:
        token = secrets.token_urlsafe(24)
        print(f"Token generado automáticamente para host remoto: {token}")
    STATE["token"] = token or None

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Emulador Network Design en http://{args.host}:{args.port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
