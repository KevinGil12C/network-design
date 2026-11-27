import argparse
from dataclasses import asdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from json import dumps, loads
from urllib.parse import urlparse

from .config import parse_topology
from .docker_backend import DockerBackend

STATE = {"backend": DockerBackend(), "topology": None}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        return

    def _cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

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

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        backend = STATE["backend"]
        try:
            if path == "/health":
                self._send(
                    200,
                    {
                        "ok": backend.available(),
                        "backend": "docker",
                        "message": "Docker disponible" if backend.available() else "Docker no disponible",
                    },
                )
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
            self._send(404, {"error": "Ruta no encontrada"})
        except Exception as error:
            self._send(500, {"error": str(error)})


def main() -> None:
    parser = argparse.ArgumentParser(prog="network-design-emulator")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Emulador Network Design en http://{args.host}:{args.port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
