<div align="center">

# Network Design

**Simulador, diseñador y laboratorio interactivo de redes — 100% en el navegador con emulación real opcional**

Una herramienta práctica que combina lo visual de **Cisco Packet Tracer**, la profundidad de **GNS3**, documentación física de **rack 19"**, cálculo estricto de **VLSM/IPAM**, servicios empresariales simulados y un agente **Python + Docker** para ejecutar topologías reales con FRR y Alpine Linux.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3b82f6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-3b82f6?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5-646cff?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-107%20tests-6e9f18?style=flat-square)](https://vitest.dev/)
[![CI](https://github.com/KevinGil12C/network-design/actions/workflows/ci.yml/badge.svg)](https://github.com/KevinGil12C/network-design/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e?style=flat-square)](./LICENSE)

**Autor:** Kevin Jesus Coyote Gil ([@KevinGil12C](https://github.com/KevinGil12C)) · [kevscl.com](https://kevscl.com)  
**Repositorio:** [github.com/KevinGil12C/network-design](https://github.com/KevinGil12C/network-design)

</div>

---

## Tabla de contenidos

- [Descripción general](#descripción-general)
- [Novedades y alcance actual](#novedades-y-alcance-actual)
- [Características principales](#características-principales)
- [Catálogo de 39 equipos reales](#catálogo-de-39-equipos-reales)
- [Instalación y ejecución](#instalación-y-ejecución)
- [App de escritorio (Electron)](#app-de-escritorio-electron)
- [Guía rápida de uso](#guía-rápida-de-uso)
- [Atajos de teclado](#atajos-de-teclado)
- [Simulación y motores](#simulación-y-motores)
- [Servicios y escritorio por dispositivo](#servicios-y-escritorio-por-dispositivo)
- [Emulación real (Python + Docker)](#emulación-real-python--docker)
- [Referencia rápida de máscaras CIDR](#referencia-rápida-de-máscaras-cidr)
- [Arquitectura y estructura del proyecto](#arquitectura-y-estructura-del-proyecto)
- [Pruebas y estado de validación](#pruebas-y-estado-de-validación)
- [Documentación adicional](#documentación-adicional)
- [Licencia](#licencia)

---

## Descripción general

**Network Design** es una aplicación open-source para estudiantes, técnicos de soporte, ingenieros de redes y arquitectos de infraestructura.

Tiene dos modos complementarios:

| Modo | Dónde corre | Qué hace | Requisitos |
| --- | --- | --- | --- |
| **Simulación** | Navegador + Web Worker | Calcula subredes, rutas, paquetes, NAT/PAT, DHCP, STP, RIP, OSPF, BGP, QoS, failover WAN y servicios empresariales de forma determinista. | Solo `npm install`. |
| **Emulación real** | Agente Python + Docker | Crea bridges y contenedores reales, configura IP reales y ejecuta FRR/Alpine. | Python 3.10+, Docker CLI y permisos para crear redes. |

La interfaz usa un estilo técnico inspirado en **Linear, Figma y JetBrains IDEs**, con dos temas persistentes: **Carbon** (oscuro) y **Papel Técnico** (claro), y preferencia de idioma español/inglés. Todo el estado del proyecto puede guardarse localmente, sincronizarse entre pestañas, exportarse/importarse como JSON, importarse desde YAML/Mermaid y exportarse como CSV o Mermaid. También puede empaquetarse como aplicación de escritorio con Electron.

---

## Novedades y alcance actual

- **Menús por tipo de equipo:** el escritorio ya no muestra las mismas apps para todo. Un PC tiene `Red`, terminal, `Navegador` y `Correo`; Omada solo aparece en la controladora; `Servicios` solo aparece en servidores.
- **Pestañas de servicios filtradas:** un servidor web ve HTTP/DNS, uno de BD ve base de datos, NAS ve archivos, PBX ve telefonía, etc.
- **Copiar/pegar páginas y archivos:** en Servicios → Web se puede copiar/pegar HTML, publicar el portapapeles y guardar una página como archivo del servidor. El servidor de archivos también permite copiar/pegar contenido.
- **Dominio y correo:** identidad con hostname/dominio, cliente de correo SMTP/IMAP/POP3, DNS con registros `A`, `CNAME` y `MX`.
- **Enlaces inalámbricos como puntos:** los enlaces entre interfaces `wifi` se dibujan con puntos azules y etiqueta `Wi-Fi · ...`, no con cable. Se pueden forzar/desactivar al crear el enlace o desde el inspector.
- **CLI más realista:** `ping <IP pública>` ya no se trata como error DNS; muestra timeouts, estadísticas o “red inalcanzable” según corresponda.
- **Emulación Docker endurecida:** bridges IPv6 internos, IPv4 asignada manualmente dentro de los contenedores, desconexión de la red `none`, capabilities de red, daemons FRR activados y limpieza por label `nd.managed=true`.
- **Laboratorios evaluables:** 6 escenarios con objetivos automáticos, pistas, puntaje, persistencia y carga de solución de referencia.
- **Informes autocontenidos:** vista previa HTML, descarga y `Imprimir / Guardar PDF`, con credenciales redactadas.
- **ISP simulado:** DNS público, host web, relay de correo y pool NAT en la plantilla “Matriz + ISP simulado”.
- **Syslog y alertas:** monitor con pestañas `Paquetes`, `Syslog` y `Alertas`, filtros por severidad/equipo/texto y detección de incidencias.
- **Versiones locales:** guardar, comparar y restaurar snapshots con nombre sin alterar Undo/Redo.
- **Importación YAML/Mermaid:** topologías simples desde YAML o `flowchart`, validación antes de reemplazar el lienzo y exportación Mermaid.
- **Visor PCAP y captura real Docker:** captura simulada o en vivo desde contenedores Docker (`/api/capture`), filtros por IP/protocolo/estado, seguimiento de streams y exportación CSV/JSON/PCAP.
- **Simulación PDU paso a paso:** Event List e Inspector OSI (L1–L4) con avance salto a salto (*Capture / Forward*), TTL y trazas NAT (`SNAT`/`DNAT`).
- **Consola interactiva Docker (WebSocket PTY):** terminal `xterm` en vivo conectada por WebSocket a `vtysh` (FRR) o `sh` (Alpine/OVS) con soporte de `Tab`, `?` y `Ctrl+C`.
- **Degradación de enlaces (`tc netem`), servicios reales y Cloud NAT:** latencia/pérdida/ancho de banda reales en Docker, servidores HTTP/DNS reales, reglas `iptables`/NAT en firewall y nodo `cloud` con `MASQUERADE`.
- **Open vSwitch opcional:** switches como contenedores OVS con VLAN/trunk/STP cuando se activa `options.ovs`; el modo simple sigue igual por defecto.
- **Calidad automatizada:** tests de componentes con jsdom, specs Playwright y CI con GitHub Actions.
- **Interfaz bilingüe:** español por defecto, conmutador ES/EN en la barra superior, preferencia persistida y traducción de textos heredados en inspector, lienzo, toolbox y modales.
- **Sincronización entre pestañas:**
 el workspace se replica con `BroadcastChannel` y resolución last-write-win por revisión.
- **Plugins de dispositivos:** tipos externos registrados desde manifiestos JSON, con capacidades reutilizadas por los motores.
- **Empaquetado Electron:** build relativo y scripts para ejecutar o generar la app de escritorio.

---

## Características principales

### 1. Lienzo de topología profesional

- **39 tipos de equipos reales** con iconos SVG técnicos y guía integrada de *“Dónde se usa normalmente”*.
- **Menú contextual con clic derecho** en nodos, enlaces y lienzo: renombrar (`F2`), abrir escritorio/CLI, hacer ping, renovar DHCP, copiar IP, apagar/encender enlaces, duplicar, eliminar, ajustar vista y añadir equipos en coordenadas exactas.
- **Herramientas de diseño:** seleccionar, Ping/PDU, zonas de subred, notas redimensionables con colores y etiquetas personalizadas (`ISP`, `Piso 2`, `Crítico`).
- **Enlaces con calidad real:** medio (`auto`, `cat6`, `fiber`, `serial`, `console`), longitud, latencia, pérdida de paquetes, ancho de banda y QoS.
- **Enlaces Wi-Fi:** los puertos `wifi` se autodetectan y se dibujan con puntos; también hay un interruptor manual **Enlace inalámbrico** al crear o editar el enlace.
- **Controles de vista:** minimapa, zoom, pan, ajustar vista inicial y auto-fit al añadir el primer equipo.
- **Tres vistas:** `Topología`, `Rack 19" (42U)` e `IPAM`.

### 2. VLSM, CIDR, supernetting e IPAM

- **Calculadora VLSM/CIDR** con orden por hosts, alineación de bloques, desglose binario y detección de espacio insuficiente.
- **Prediseños en 1 clic:** *Oficina PyME*, *Empresa Corporativa*, *Campus Universitario* y *Matriz + Sucursales*.
- **Aplicar con topología completa:** genera Router Core, switches por VLAN, servidores, APs, PCs, laptops y enlaces WAN ya configurados.
- **Atajos de máscara en el inspector:** `/24`, `/25`, `/26`, `/27`, `/28` y `/30`, con avisos para IP de red, broadcast y conflictos.
- **IPAM avanzado:** búsqueda, filtros, paginación, estados, detección de conflictos/APIPA/DHCP y exportación CSV con BOM UTF-8.

### 3. Motor de paquetes L1–L4 y monitor en vivo

- **Validación estricta de segmento** con `AND` bit a bit: si no hay gateway o ruta válida, el paquete se descarta en origen con diagnóstico exacto.
- **Capa 2:** STP/RSTP simplificado, root bridge, puertos bloqueados, VLAN 802.1Q, trunks y detección de VLAN aisladas.
- **Capa 3:** rutas conectadas, estáticas, BGP, OSPF, RIP y failover WAN, además de NAT/PAT y DHCP Relay.
- **ACL/firewall** por protocolo, puerto, origen y destino.
- **Calidad de enlace:** latencia, `packetLossPercent`, ancho de banda y cola QoS con marca `QoS EF` para voz/tráfico crítico.
- **Ráfagas de ping `1x / 4x / 10x`** con `Enviados`, `Recibidos`, `Perdidos (%)`, `mín/máx/prom` y traceroute.
- **Feedback visual:** check verde en entregas correctas y cruz roja en el nodo/enlace exacto donde falló el paquete.
- **Monitor de paquetes y panel de traza** colapsables, con pestañas `Paquetes`, `Syslog` y `Alertas`.
- **Visor PCAP** con captura simulada, filtros, streams y exportación CSV/JSON/PCAP.

### 4. CLI y terminal real

- **Modos Cisco IOS:** usuario, privilegiado, configuración, interfaz, VLAN y router.
- **Shells Windows CMD y Linux Bash** sincronizados con la topología.
- **Ayuda `?`, autocompletado con `Tab`, historial con flechas, `Ctrl+C`, `Ctrl+L` y preview antes de ejecutar.
- **Comandos de enrutamiento:** `show ip route`, `show spanning-tree`, `router rip`, `router ospf`, `router bgp`, `network`, `neighbor`, `redistribute`, `wan failover`.
- **Generación de configuraciones** Cisco/Linux/Windows para exportar o usar en el emulador real.
- **Distinción IP vs DNS:** una IP pública desconocida produce timeouts/no route, no un error de resolución de nombre.

### 5. Servicios empresariales y escritorio por dispositivo

- **DHCP/DORA** con relay, reservas y APIPA.
- **DNS** con registros `A`, `CNAME`, `MX`, TTL y resolución usada por navegador/correo.
- **HTTP/HTTPS** con título, HTML editable, rutas virtuales, APIs REST, códigos `200/403/502/503` y proxy reverso.
- **Bases de datos** MySQL 8.0, PostgreSQL 16 y SQL Server 2022 con cliente SQL (`SHOW DATABASES;`, `SELECT ...`).
- **Correo** SMTP 25, IMAP 143 y POP3 110 con buzones, dominio y cliente corporativo.
- **Archivos** FTP/SFTP/SMB con usuarios, permisos, carga/descarga y portapapeles de contenido.
- **Syslog** y **PBX Panasonic** con extensiones.
- **Omada SDN Controller GUI:** adopción de EAPs/switches PoE, SSIDs, clientes Wi-Fi y estadísticas.
- **Escritorio contextual:** las apps se filtran por tipo de equipo; los servidores muestran solo las pestañas de servicios que les corresponden.

### 6. Persistencia, rendimiento y tema

- **Autosave local** en `network-design:workspace:v1`.
- **Guardado manual**, importación/exportación JSON, importación YAML/Mermaid, exportación Mermaid y CSV del IPAM.
- **Undo/Redo** con 60 snapshots; los comandos de terminal también entran en el historial.
- **Web Worker** para simulaciones iniciadas desde el store, con fallback síncrono si el worker falla.
- **Code splitting** de modales y vistas secundarias con `React.lazy` y `manualChunks` para React, React Flow, xterm, iconos y librerías comunes.

---

## Catálogo de 39 equipos reales

| Categoría | Equipos incluidos |
| --- | --- |
| **Routing, WAN y GNS3** | Router Empresarial Cisco, MikroTik RouterOS, Balanceador Multi-WAN, Firewall Next-Gen, Módem/ONT Fibra ISP, Nube Internet WAN. |
| **Switching, Omada y Wi-Fi** | Switch L2, Switch L3, Switch PoE, Controladora Omada OC200, Access Point Omada EAP, Access Point Wi-Fi, Repetidor Wi-Fi, Antena Radioenlace PtP. |
| **Servidores, licencias y NAS** | Servidor Multi-NIC, Servidor Web/Proxy, Servidor BD SQL, Servidor Correo, Hipervisor, Servidor de Licencias, NAS Storage, NAS de Respaldo. |
| **Telefonía y conmutadores** | PBX Panasonic, Teléfono VoIP SIP, Teléfono Digital Multilínea, Teléfono Análogo RJ11. |
| **Terminales y oficina** | PC Escritorio, Laptop, Móvil Wi-Fi, Impresora de Red, Multifuncional MFP. |
| **Seguridad, CCTV y site** | NVR CCTV, Cámara IP PoE, Cámara Domo PTZ, Panel de Alarma IP, Control de Acceso, UPS Rack 2U, Patch Panel 24P, Roseta RJ45. |

---

## Instalación y ejecución

### Requisitos

| Requisito | Versión recomendada | Para qué |
| --- | --- | --- |
| Node.js | 18+ | Frontend, tests y build. |
| npm | 9+ | Gestión de dependencias y scripts. |
| Python | 3.10+ (probado con 3.12) | Solo emulación real; usa stdlib, sin dependencias pip. |
| Docker Engine / Desktop | 24+ | Solo emulación real; debe estar iniciado y no se empaqueta en Electron. |

### Arranque en modo simulación

```bash
git clone https://github.com/KevinGil12C/network-design.git
cd network-design
npm install
npm run dev
```

Abre `http://localhost:5173`.

Desde la ventana de bienvenida puedes elegir una plantilla o empezar con un lienzo vacío.

### Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con HMR en `http://localhost:5173`. |
| `npm run typecheck` | Verificación estricta de TypeScript (`tsc --noEmit`). |
| `npm run build` | Typecheck + build de producción en `dist/`. |
| `npm run preview` | Vista previa local del build de producción. |
| `npm test` | 256 tests Vitest de motores, componentes, i18n, plugins, sincronización, CLI, laboratorios, lecciones, sanitizado, informes, ISP, alertas, PCAP, PDU y portapapeles. |
| `npm run test:watch` | Vitest en modo watch. |
| `npm run test:python` | 20 tests Python del generador/emulador, incluido OVS opcional, `tc netem`, captura, WebSocket PTY, servicios reales, firewall `iptables`, Cloud NAT y autenticación por token. |
| `npm run test:e2e` | 8 tests Playwright en 5 specs (requiere `npm run test:e2e:install` una vez). |
| `npm run test:e2e:install` | Instala el navegador Chromium para Playwright. |
| `npm run emulator` | Agente Python de emulación real en `127.0.0.1:8765`. |
| `npm run electron` | Abre la app de escritorio sobre `dist/`. |
| `npm run electron:dev` | Ejecuta Vite y Electron juntos con recarga. |
| `npm run electron:dir` | Genera el paquete sin instalador en `release/win-unpacked`. |
| `npm run electron:package` | Genera `release\Network Design Setup 1.0.0.exe`. |

### App de escritorio (Electron)

El proyecto ya puede ejecutarse y distribuirse como aplicación de escritorio usando el mismo build web.

| Necesidad | Comando | Resultado |
| --- | --- | --- |
| Desarrollar con recarga | `npm run electron:dev` | Vite en `5173` + ventana Electron. |
| Abrir sobre el build actual | `npm run build && npm run electron` | Usa `dist/`. |
| Probar empaquetado sin instalador | `npm run electron:dir` | `release/win-unpacked\Network Design.exe`. |
| Crear instalador Windows | `npm run electron:package` | `release\Network Design Setup 1.0.0.exe`. |

El instalador usa NSIS en modo usuario (`perMachine=false`), no está firmado y usa el icono por defecto de Electron; por eso Windows puede mostrar una advertencia de SmartScreen la primera vez. En Windows es habitual ver avisos `EPERM` al renombrar `release\win-unpacked.tmp`; `electron-builder` continúa con copy+delete y el resultado es válido.

La app de escritorio **no incluye Docker ni el agente Python**. La simulación funciona sin servicios externos; la emulación real usa el Docker Desktop instalado en la máquina y el agente Python en `127.0.0.1:8765`.

---

## Guía rápida de uso

1. **Elige una vista:** `Topología` para diseñar, `Rack 19"` para inventario físico o `IPAM` para direccionamiento.
2. **Añade equipos:** abre el panel izquierdo, selecciona un dispositivo y haz clic en el lienzo.
3. **Conecta puertos:** arrastra desde un puerto libre a otro. Si ambos son `wifi`, el enlace se dibujará como puntos; si no, usa el interruptor **Enlace inalámbrico**.
4. **Configura interfaces:** selecciona el equipo y edita IP, máscara, gateway, VLAN, DHCP, rutas, servicios y dominio en el inspector derecho.
5. **Abre el escritorio:** doble clic en el equipo. Las apps disponibles dependen del tipo de dispositivo.
6. **Prueba conectividad:** usa la herramienta Ping/PDU o el terminal con `ping`, `tracert`/`traceroute`, `show ip route`, etc.
7. **Observa la traza:** el monitor inferior y `PacketTracePanel` muestran dónde se entregó o descartó cada paquete.
8. **Guarda o exporta:** guarda en el navegador, exporta JSON/Mermaid del proyecto, importa JSON/YAML/Mermaid o exporta CSV del IPAM.
9. **Opcional:** pulsa **Emular** para levantar la topología en contenedores reales.

### Plantillas precargadas

- **Red Básica de Casa:** ISP → ONT → switch → repetidor Wi-Fi, PC, laptop, móvil e impresora.
- **Oficina PyME:** DHCP, DNS con MX, HTTP/HTTPS, base de datos, correo, FTP y PBX.
- **Red con VLANs:** Ventas, Administración y Servidores con trunk e inter-VLAN routing.
- **Dual-WAN con servidor multi-NIC:** dos ISP y failover.
- **DMZ Empresarial:** firewall, NAT estático y ACL entre LAN, DMZ e Internet.

---

## Atajos de teclado

| Atajo | Acción |
| --- | --- |
| `Clic derecho` | Menú contextual en nodos, enlaces o lienzo. |
| `F2` | Renombrar nodo seleccionado en el lienzo. |
| `Doble clic` | Abrir escritorio virtual del equipo. |
| `Ctrl / Cmd + Z` | Deshacer. |
| `Ctrl / Cmd + Y` o `Ctrl / Cmd + Shift + Z` | Rehacer. |
| `Supr` / `Backspace` | Eliminar nodo, enlace, zona o nota. |
| `Esc` | Cancelar herramienta activa, limpiar selección o cerrar menú contextual. |
| `Tab` | Autocompletado en terminal. |
| `↑` / `↓` | Historial de comandos en terminal. |
| `Ctrl + C` / `Ctrl + L` | Cancelar comando / limpiar terminal. |

---

## Simulación y motores

| Motor | Archivo | Responsabilidad |
| --- | --- | --- |
| Subnetting | `src/engine/subnetting.ts` | VLSM, CIDR, supernetting, máscaras, conflictos y APIPA. |
| Paquetes | `src/engine/packetEngine.ts` | L1–L4, NAT/PAT, DHCP Relay, VLAN, ACL, latencia, pérdida, QoS, ping y traceroute. |
| Topología | `src/engine/topologyEngine.ts` | STP/RSTP, root bridge y bloqueo de enlaces redundantes. |
| RIP | `src/engine/routingEngine.ts` | Distance-vector, métrica por saltos y prevención de loops. |
| OSPF | `src/engine/routingEngine.ts` | Dijkstra con coste `100 / bandwidthMbps`. |
| BGP | `src/engine/bgpEngine.ts` | eBGP, AS-PATH, `localPref`, redistribución y mejor ruta. |
| Servicios | `src/engine/servicesEngine.ts` | DHCP, DNS, HTTP, BD, correo, FTP y syslog. |
| CLI | `src/engine/cliParser.ts` | Cisco IOS, Windows CMD, Linux Bash y generación de configs. |
| Cliente de simulación | `src/engine/simulationClient.ts` | Web Worker con correlación de peticiones y fallback síncrono. |
| Cliente de emulación | `src/engine/emulationClient.ts` | Comunicación con el agente Python. |

Orden final de selección de ruta:

```text
conectada > estática > BGP > OSPF > RIP > failover WAN
```

---

## Servicios y escritorio por dispositivo

Las apps del escritorio se calculan en `desktopAppsFor()` (`src/components/desktop/DeviceDesktopModal.tsx`):

| Tipo de equipo | Apps disponibles |
| --- | --- |
| `pc`, `laptop`, `smartphone` | Red, terminal correspondiente, Navegador y Correo. |
| `omada-controller` | Red, terminal, Omada SDN y Servicios (HTTP/syslog). |
| Servidores y NAS | Red, terminal y Servicios con pestañas filtradas por tipo. |
| Routers, switches, firewalls y demás | Red y terminal cuando el dispositivo tiene shell. |

Pestañas de servicios por tipo:

| Equipo | Pestañas |
| --- | --- |
| Servidor Web | HTTP, DNS. |
| Servidor BD | Base de datos. |
| Servidor Correo | Correo, DNS. |
| NAS / NAS Respaldo | Archivos. |
| Omada OC200 | HTTP, syslog. |
| PBX Panasonic | PBX. |
| Hipervisor / Servidor de licencias | HTTP. |
| Servidor genérico | Todas. |

En **Servicios → Web** puedes copiar el HTML, pegarlo desde el portapapeles, publicar el contenido pegado y guardarlo como archivo del servidor. En **Archivos** puedes copiar/pegar el contenido de un archivo antes de crearlo. El campo **Dominio** está disponible en el inspector y en la pestaña Red del escritorio.

---

## Emulación real (Python + Docker)

> La app de escritorio Electron y el instalador **no incluyen Docker**. Usa el Docker Desktop instalado en el equipo, déjalo corriendo y ejecuta el agente Python antes de pulsar **Emular**.

### Requisitos y arranque

```bash
node --version
npm --version
python --version
docker version

docker pull frrouting/frr:latest
docker pull alpine:3.20
```

Terminal 1:

```bash
npm run emulator
```

Sin npm, por ejemplo desde una terminal del equipo donde está instalada la app:

```bash
python -m emulator.agent --host 127.0.0.1 --port 8765
```

Terminal 2:

```bash
npm run dev
```

Comprueba el agente:

```bash
curl http://127.0.0.1:8765/health
```

Abre `http://localhost:5173` (o `release\win-unpacked\Network Design.exe` / el instalador), pulsa **Emular** y luego **Detener emulación** para limpiar los recursos.

Si el agente corre en otro equipo:

```env
VITE_EMULATOR_URL=http://192.168.1.50:8765
```

o lanza el agente con `python -m emulator.agent --host 0.0.0.0 --port 8765`.

### API del agente

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/health` | Comprueba Docker y el backend. |
| `GET` | `/api/status` | Estado de contenedores gestionados. |
| `GET` | `/api/topology` | Última topología recibida. |
| `POST` | `/api/topology/start` | Crea redes/contenedores y aplica configuración. |
| `POST` | `/api/topology/stop` | Elimina recursos con label `nd.managed=true`. |
| `POST` | `/api/exec` | Ejecuta un comando real en un dispositivo. |
| `POST` | `/api/link/impairment` | Ajusta latencia, pérdida o ancho de banda (`tc netem`) en vivo. |
| `POST` | `/api/capture` | Captura paquetes reales (`AF_PACKET`) en un contenedor para `PcapViewer`. |
| `GET` | `/ws/terminal` | Consola interactiva WebSocket PTY (`vtysh` / `sh`) para `xterm`. |

### Comportamiento Docker

- Routers, firewall, balanceador, MikroTik, ONT, servidores con servicios HTTP/DNS activos y nodo `cloud` usan `frrouting/frr:latest`; hosts sin servicios usan `alpine:3.20`.
- Los switches no tienen contenedor: se modelan como bridges Docker (o contenedores Open vSwitch si `options.ovs=true`).
- Cada enlace `up` genera una red bridge gestionada y puede aplicar `tc netem` (`latencyMs`, `packetLossPercent`, `bandwidthMbps`).
- Los firewalls aplican reglas reales `iptables` (`FORWARD` y `MASQUERADE`), los servidores web/DNS levantan daemons reales y el nodo `cloud` conecta `eth0` al bridge Docker con `--sysctl net.ipv4.ip_forward=1` y NAT `MASQUERADE`.
- Los bridges son **IPv6-only** (`fd00:dead:<índice>::/64`) para evitar que Docker reserve la `.1` de cada subred.
- Las IPv4 se asignan manualmente dentro de los contenedores con `--ip6` en la conexión y `ip addr` tras limpiar direcciones/rutas IPv4 transitorias.
- Los contenedores se crean con `--network none`, se desconectan de `none` y reciben `--cap-add NET_ADMIN`, `NET_RAW` y `SYS_ADMIN`.
- FRR activa `bgpd`, `ospfd` y `ripd` y arranca con `/usr/lib/frr/docker-start`; Alpine queda en `sleep infinity`.
- `start()` hace `stop()` primero, por lo que limpia recursos anteriores con `label=nd.managed=true`.

### Solución rápida de problemas

- **“Emulador no disponible”:** revisa `/health`, que Docker esté corriendo y que `VITE_EMULATOR_URL` sea correcta.
- **`npipe:////./pipe/docker_engine`:** Docker CLI está instalado pero el daemon no inició. Abre Docker Desktop y verifica `docker info`.
- **Sin WSL:** usa Hyper-V en Windows Pro/Enterprise o instala WSL2 con `wsl --install`.
- **Comandos fallan dentro del contenedor:** recuerda que se ejecuta FRR/Alpine, no Cisco IOS. Usa `show ip route`, `show ip ospf neighbor`, `show ip bgp`, `ip addr`, `ip route`, `ping`.

> Guía completa: [docs/EMULACION_REAL.md](./docs/EMULACION_REAL.md).

---

## Referencia rápida de máscaras CIDR

> La primera IP es el **ID de red** y la última es el **broadcast**; por eso se usan `2^n - 2` direcciones por host.

| CIDR | Máscara | Hosts útiles | Uso típico |
| :---: | :--- | :---: | --- |
| `/24` | `255.255.255.0` | 254 | LAN doméstica o de oficina. |
| `/25` | `255.255.255.128` | 126 | Departamento grande. |
| `/26` | `255.255.255.192` | 62 | Piso de oficina o Wi-Fi. |
| `/27` | `255.255.255.224` | 30 | Administración, CCTV o área pequeña. |
| `/28` | `255.255.255.240` | 14 | DMZ o segmento de servidores. |
| `/30` | `255.255.255.252` | 2 | Enlace punto a punto entre routers. |

---

## Arquitectura y estructura del proyecto

```text
src/
├── components/
│   ├── canvas/        # NetworkCanvas, WirelessEdge, DeviceNode, NoteNode, SubnetZoneNode,
│   │                  # PacketMonitorConsole, PacketTracePanel, PortSelectorModal
│   ├── desktop/       # DeviceDesktopModal, EnterpriseClients, EnterpriseServerTabs,
│   │                  # OmadaControllerApp y apps de escritorio por dispositivo
│   ├── layout/        # TopBar, LeftToolbox, RightInspector, WelcomeModal y LanguageButton
│   ├── rack/          # RackView (Rack 19" 42U)
│   ├── tools/         # VlsmCalculatorModal, IpamTableView, CheatsheetModal, CreditsModal,
│   │                  # LabModal, LessonModal, ReportModal, SnapshotModal, PcapViewer y PduSimulationModal
│   ├── ui/            # Modal, Button, Input, Toggle, Badge y primitivas
│   ├── __tests__/     # 4 tests de componentes con jsdom
│   └── DeviceIcon.tsx # Iconos técnicos con fallback para plugins
├── data/              # Plantillas, tutoriales, laboratorios y diccionario CLI
├── engine/            # subnetting, packetEngine, pduStepEngine, routingEngine, bgpEngine,
│   │                  # topologyEngine, servicesEngine, cliParser, labEngine, lessonEngine,
│   │                  # reportEngine, alertEngine, snapshotEngine, importEngine, pcapEngine,
│   │                  # emulationClient y simulationClient
│   └── __tests__/     # 100 tests Vitest
├── i18n/              # Provider, diccionarios ES/EN, textos heredados y 8 tests Vitest
├── plugins/           # Registro, validación, builtins y 6 tests Vitest
├── store/             # useNetworkStore.ts, autosave.ts y tabSync.ts con 6 tests Vitest
├── types/             # network.ts: modelos de dominio
├── utils/             # clipboard.ts con fallback seguro y download.ts
│   └── __tests__/     # 3 tests Vitest
├── workers/           # simulation.worker.ts
├── App.tsx            # Vistas, temas, atajos globales y carga lazy
└── main.tsx           # Entrada React, provider i18n y sync entre pestañas
emulator/
├── agent.py           # Servidor HTTP y endpoints
├── config.py          # Parseo de topología y generación FRR/Linux/OVS
├── docker_backend.py  # Redes y contenedores Docker
├── __init__.py
└── __main__.py        # python -m emulator
tests/
└── test_emulator.py   # 14 tests Python
electron/
├── main.cjs           # Ventana Electron y carga de dist/
└── preload.cjs        # API mínima window.electronAPI
public/plugins/
└── router-vendor-x.json # Manifiesto de ejemplo
docs/
├── EMULACION_REAL.md  # Guía completa del emulador
└── FASES_0_4.md       # Historial de fases 0–13
e2e/                   # 7 tests Playwright
scripts/
└── docs_check.py      # Validación de enlaces, anclas y conteos
.github/workflows/
└── ci.yml             # Typecheck, tests, build, e2e, docs-check y diff
playwright.config.ts
vitest.config.ts
vite.config.ts
```

---

## Pruebas y estado de validación

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e:install
npm run test:e2e
npm run test:python
python scripts/docs_check.py --tests 256 --files 44 --python 20
git diff --check
```

Última verificación:

- **TypeScript:** OK.
- **Vitest:** 256 tests en 44 archivos.
- **Build de producción:** OK.
- **Playwright:** 8 tests en 5 specs e2e.
- **Electron:** `npm run electron:dir` genera `release/win-unpacked`.
- **Python unittest:** 20 tests.
- **Docs-check:** OK.
- **CI:** GitHub Actions configurada en `.github/workflows/ci.yml`.
- **Smoke test del frontend:** HTTP 200 en el servidor de desarrollo.

---

## Documentación adicional

- [Emulación real: instalación, API y troubleshooting](./docs/EMULACION_REAL.md)
- [Historial de fases 0–5 y validación](./docs/FASES_0_4.md)

---

## Licencia

Distribuido bajo la **Licencia MIT**. Consulta [LICENSE](./LICENSE) para más información.

Creado para la enseñanza y práctica de ingeniería de redes por **Kevin Jesus Coyote Gil ([@KevinGil12C](https://github.com/KevinGil12C))**.
