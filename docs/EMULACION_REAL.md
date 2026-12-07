# Emulación real (Python + Docker)

Esta guía explica cómo ejecutar **Network Design** en modo de **emulación real**, donde los dispositivos dejan de ser solo lógica en el navegador y pasan a ejecutar procesos y redes reales en contenedores.

## 1. Qué significa “emulación real”

El proyecto tiene dos modos complementarios:

| Modo | Dónde corre | Qué hace | Requisitos |
| --- | --- | --- | --- |
| **Simulación** | Navegador (Web Worker) | Calcula rutas, paquetes, NAT, DHCP, STP, RIP, OSPF, BGP, WAN y QoS de forma determinista. | Solo `npm install`. |
| **Emulación real** | Agente Python + Docker | Crea bridges y contenedores reales, configura interfaces IP y ejecuta FRR/Alpine. | Python 3.10+, Docker y permisos para crear redes. |

La emulación real usa:

- **FRR** (`frrouting/frr:latest`) para routers, firewall, balanceador, MikroTik simulado y ONT.
- **Alpine Linux** (`alpine:3.20`) para PCs, laptops, servidores y demás hosts.
- **Open vSwitch** (`openvswitch/ovs:3.3.0`) para switches reales cuando se activa el modo OVS (opt-in).
- **Docker bridge networks** para cada segmento/enlace.
- **`vtysh`** para routers y **`sh`** para hosts.

> No se incluyen imágenes de Cisco IOS porque son propietarias. Para IOS real se requiere una imagen licenciada, Cisco CML o una imagen propia compatible.

## 2. Requisitos previos

### Obligatorio para simulación

- Node.js 18 o superior.
- npm 9 o superior.

### Adicional para emulación real

- Python 3.10 o superior (probado con Python 3.12).
- Docker Engine 24+ o Docker Desktop con el daemon iniciado.
- Permisos para ejecutar `docker network create`, `docker run` y `docker exec`.

El instalador de Electron no incluye Docker ni el agente Python: usa el Docker Desktop instalado en el equipo y mantén el daemon iniciado. La simulación normal no requiere ninguno de los dos.

Comprueba los requisitos:

```bash
node --version
npm --version
python --version
docker version
```

Si `docker version` falla con `docker: command not found`, instala Docker Desktop o ejecuta el agente dentro de una distro WSL2 con Docker Engine. Si el comando existe pero aparece un error de `npipe:////./pipe/docker_engine`, el CLI está instalado pero el daemon no está iniciado; consulta la sección 9.

## 3. Instalación

```bash
git clone https://github.com/KevinGil12C/network-design.git
cd network-design

npm install
python -m pip install --upgrade pip
```

Descarga las imágenes una sola vez:

```bash
docker pull frrouting/frr:latest
docker pull alpine:3.20
docker pull openvswitch/ovs:3.3.0
```

## 4. Ejecución

Necesitas **dos terminales**.

### Terminal 1: agente Python

```bash
npm run emulator
```

Equivale a:

```bash
python -m emulator.agent --host 127.0.0.1 --port 8765
```

Verifica que esté vivo:

```bash
curl http://127.0.0.1:8765/health
```

Respuesta esperada:

```json
{"ok": true, "backend": "docker", "message": "Docker disponible"}
```

### Terminal 2: frontend

```bash
npm run dev
```

Abre `http://localhost:5173`.

### Con la app de escritorio

```bash
docker info
python -m emulator.agent --host 127.0.0.1 --port 8765
release\win-unpacked\Network Design.exe
```

También puedes instalar `release\Network Design Setup 1.0.0.exe` y abrir **Network Design** desde el menú de Windows. El agente debe seguir ejecutándose en `127.0.0.1:8765` mientras dure la emulación; Docker Desktop debe estar iniciado.

Si el agente está en otro equipo, define `VITE_EMULATOR_URL` **antes** de crear el instalador, porque Vite lo incorpora al build:

```bash
VITE_EMULATOR_URL=http://192.168.1.50:8765 npm run electron:package
```

### Iniciar la emulación

1. Diseña o carga una topología en el lienzo.
2. Pulsa el botón **Emular** en la barra superior.
3. El agente crea los contenedores y aplica las configuraciones.
4. Abre el escritorio de un dispositivo con doble clic. El terminal ejecutará comandos reales dentro del contenedor mientras la emulación esté activa.
5. Pulsa **Detener emulación** para eliminar contenedores y redes gestionadas.

Para confirmar los contenedores creados:

```bash
docker ps --filter label=nd.managed=true
docker network ls --filter label=nd.managed=true
```

## 5. Configuración del frontend

Por defecto el frontend habla con `http://127.0.0.1:8765`. Si el agente corre en otro equipo o puerto, crea `.env.local` en la raíz:

```env
VITE_EMULATOR_URL=http://192.168.1.50:8765
```

Si usas WSL2 y el frontend corre en Windows, normalmente `127.0.0.1:8765` funciona. Si no, lanza el agente con:

```bash
python -m emulator.agent --host 0.0.0.0 --port 8765
```

y apunta `VITE_EMULATOR_URL` a la IP WSL mostrada por `ip addr` dentro de WSL.

## 6. API del agente

El agente expone un servidor HTTP con CORS.

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/health` | Comprueba que Docker esté disponible. |
| `GET` | `/api/status` | Lista contenedores gestionados con su estado. |
| `GET` | `/api/topology` | Devuelve la última topología recibida. |
| `POST` | `/api/topology/start` | Crea redes/contenedores y aplica configuración. |
| `POST` | `/api/topology/stop` | Elimina contenedores y redes con label `nd.managed=true`. |
| `POST` | `/api/exec` | Ejecuta un comando real en un dispositivo. |
| `POST` | `/api/link/impairment` | Aplica o limpia `tc netem` (`latencyMs`, `bandwidthMbps`, `packetLossPercent`) en un enlace vivo. |
| `POST` | `/api/capture` | Captura paquetes reales (`AF_PACKET`) en un contenedor y los devuelve para `PcapViewer`. |
| `GET` | `/ws/terminal` | Consola interactiva WebSocket PTY (`vtysh` en routers FRR, `sh -i` en hosts/OVS). |

Los comandos `/api/exec` se cortan a los 12 s en el agente; el terminal de la app usa `AbortController` con el mismo timeout y permite cancelarlos con `Ctrl+C`.

Ejemplo de arranque manual:

```bash
curl -X POST http://127.0.0.1:8765/api/topology/start \
  -H "Content-Type: application/json" \
  --data-binary @topology.json
```

Ejemplo de comando real:

```bash
curl -X POST http://127.0.0.1:8765/api/exec \
  -H "Content-Type: application/json" \
  -d '{"deviceId":"r1","command":"show ip route"}'
```

## 7. Mapeo de dispositivos

| Tipo en la app | Contenedor | Comportamiento |
| --- | --- | --- |
| `router`, `mikrotik`, `load-balancer`, `firewall`, `modem-ont` | FRR | Interfaces IP, rutas estáticas, RIP, OSPF y BGP reales vía `vtysh`; en `firewall` se aplican reglas `iptables` y NAT `MASQUERADE`. |
| `switch`, `switch-l2`, `switch-l3` | Sin contenedor (default) | Se modelan como redes bridge de Docker compartidas por los enlaces. |
| `switch`, `switch-l2`, `switch-l3` con `options.ovs=true` | Open vSwitch | Se crea contenedor OVS, `br0`, STP opcional, puertos access `tag=<vlan>` y trunks `trunks=10,20`. |
| `server-web` o servidores con HTTP/DNS activos | FRR (`sleep infinity`) | Interfaces IP + servidor HTTP (`python3 -m http.server`) y/o DNS UDP (`53`) reales. |
| `cloud` | FRR (`sleep infinity`) | Conecta `eth0` al `bridge` Docker con `--sysctl net.ipv4.ip_forward=1`, `eth1+` a la topología y `MASQUERADE`. |
| PCs, laptops, servidores sin servicios, impresoras, cámaras, etc. | Alpine | Interfaces IP y gateway por defecto con `ip addr` / `ip route`. |

Cada interfaz del lienzo se numera como `eth0`, `eth1`, etc., en el orden en que aparece en los enlaces. Cada enlace con IP genera una red bridge gestionada. Esa red es **IPv6-interna** (`fd00:dead:<índice>::/64`) para que Docker no reserve la `.1` de la subred; las IPv4 del lienzo se asignan manualmente dentro de los contenedores con `ip addr` y se conectan al bridge con `--ip6`.

> OVS es **opt-in**: sin `options.ovs=true` el comportamiento actual se mantiene. En modo OVS, los enlaces switch↔switch sin IP usan una subred sintética estable solo para crear el bridge Docker.

## 8. Configuración generada

Para routers se generan bloques FRR equivalentes a:

```text
interface eth0
 ip address 192.168.1.1/24
!
ip route 172.16.0.0/16 10.0.0.2
!
router rip
 version 2
 network 10.0.0.0/8
!
router ospf
 network 10.0.0.0/30 area 0
!
router bgp 65000
 bgp router-id 1.1.1.1
 neighbor 10.0.0.2 remote-as 65001
 network 192.168.1.0/24
 redistribute ospf
```

Para hosts:

```text
ip addr add 192.168.1.10/24 dev eth0
ip link set eth0 up
ip route add default via 192.168.1.1
```

Para switches OVS (opt-in):

```text
/usr/share/openvswitch/scripts/ovs-ctl start --system-id=random
ovs-vsctl --may-exist add-br br0
ovs-vsctl set bridge br0 stp_enable=true
ovs-vsctl --may-exist add-port br0 eth0 tag=10
ovs-vsctl --may-exist add-port br0 eth1 trunks=10,20
```

## 9. Solución de problemas

### El botón Emular muestra “Emulador no disponible”

Comprueba `/health`. Causas habituales:

- Docker no instalado o daemon apagado.
- Usuario sin permisos para hablar con `/var/run/docker.sock`.
- Agente Python detenido.
- `VITE_EMULATOR_URL` apuntando a otra IP/puerto.

### `docker: command not found`

Instala Docker Desktop o usa WSL2 con Docker Engine. En este entorno de desarrollo no había Docker instalado, por lo que la emulación real no se pudo validar con contenedores, aunque sí se verificaron el agente y la generación de configuración.

### Error `failed to connect to the docker API at npipe:////./pipe/docker_engine`

Aparece en Windows cuando el **CLI de Docker existe pero Docker Desktop/daemon no está corriendo**. No es un problema del agente Python ni del frontend.

1. Abre Docker Desktop desde el menú de inicio y espera a que el ícono de la bandeja quede estable.
2. Si no está instalado, instálalo desde `https://www.docker.com/products/docker-desktop/`.
3. Si ya tienes WSL2, ve a **Settings → Resources → WSL Integration**, activa tu distro y pulsa **Apply & Restart**. Si WSL **no está instalado**, sigue la sección “Windows sin WSL” más abajo.
4. Comprueba que use contenedores Linux: clic derecho en el ícono de Docker → **Switch to Linux containers**.
5. Verifica antes de continuar:

```powershell
docker version
docker info
```

Cuando `docker info` termine sin errores, repite:

```powershell
docker pull frrouting/frr:latest
docker pull alpine:3.20
npm run emulator
npm run dev
```

### Windows sin WSL

Si `wsl --status` indica que WSL no está instalado, tienes dos rutas.

#### Opción A: Hyper-V (Windows Pro, Enterprise o Education)

1. Abre **PowerShell como Administrador** y ejecuta:

```powershell
bcdedit /set hypervisorlaunchtype auto
Enable-WindowsOptionalFeature -Online -FeatureName Microsoft-Hyper-V-All, HypervisorPlatform -All
```

2. Reinicia Windows.
3. En Docker Desktop: **Settings → General → Use Hyper-V** (desactiva la opción WSL2) y pulsa **Apply & Restart**.
4. Verifica con `docker info`.

#### Opción B: instalar WSL2 (recomendado, funciona en Windows Home)

```powershell
wsl --install
```

Reinicia cuando Windows lo pida, abre Docker Desktop y activa la integración con la distro instalada.

#### Opción C: VM Linux con Docker

Si no quieres WSL ni Hyper-V, crea una VM con VirtualBox/VMware con Linux, instala Docker Engine dentro y ejecuta el agente allí:

```bash
python -m emulator.agent --host 0.0.0.0 --port 8765
```

Luego apunta el frontend a la IP de la VM:

```env
VITE_EMULATOR_URL=http://<ip-de-la-vm>:8765
```

### Conflicto de nombres o subredes

El agente hace `stop()` antes de `start()`, por lo que elimina recursos con `label=nd.managed=true`. Si tienes otra Docker network con la misma subred, detén esa red o cambia las IPs de la topología.

### El terminal muestra `[emulación real]` pero un comando falla

Recuerda que dentro del contenedor se ejecuta **FRR/Alpine**, no Cisco IOS. Usa comandos compatibles:

```text
show ip route
show ip ospf neighbor
show ip bgp
show running-config
ping 10.0.0.2
ip addr
ip route
```

Los comandos proprietary de IOS (`show ip nat translations`, `show ip dhcp binding`, etc.) siguen disponibles solo en el modo simulación del navegador.

## 10. Pruebas y mantenimiento

```bash
npm run typecheck
npm test
npm run test:watch
npm run build
npm run test:e2e:install
npm run test:e2e
npm run test:python
```

Estado verificado:

- TypeScript: OK.
- Vitest: 256 tests en 44 archivos.
- Build de producción: OK.
- Playwright: 8 tests en 5 specs e2e.
- Python `unittest`: 20 tests.

## 11. Archivos implicados

```text
emulator/
├── __init__.py          # Paquete Python.
├── __main__.py          # Permite python -m emulator.
├── agent.py             # Servidor HTTP y endpoints.
├── config.py            # Parseo de topología y generación de configs.
└── docker_backend.py    # Creación/eliminación de redes y contenedores.

src/engine/emulationClient.ts
src/components/layout/TopBar.tsx
src/components/desktop/DeviceDesktopModal.tsx
src/store/useNetworkStore.ts
tests/test_emulator.py
```
