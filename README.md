<div align="center">

# Network Design

**Simulador, diseñador y laboratorio interactivo de redes de ingeniería — 100% en el navegador**

Una mezcla práctica entre **Cisco Packet Tracer**, **GNS3** y **documentación real de sites de comunicaciones** con motor estricto de subredes, servicios empresariales reales, pérdida de paquetes, GUI de Omada SDN y rack 19".

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3b82f6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-3b82f6?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5-646cff?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e?style=flat-square)](./LICENSE)

**Autor:** Kevin Jesus Coyote Gil ([@KevinGil12C](https://github.com/KevinGil12C)) · [kevscl.com](https://kevscl.com)  
**Repositorio:** [github.com/KevinGil12C/network-design](https://github.com/KevinGil12C/network-design)

</div>

---

## Tabla de contenidos

- [Descripción general](#descripción-general)
- [Características principales](#características-principales)
- [Catálogo de 39 equipos reales](#catálogo-de-39-equipos-reales)
- [Motor de simulación y servicios empresariales](#motor-de-simulación-y-servicios-empresariales)
- [Stack tecnológico](#stack-tecnológico)
- [Instalación y ejecución](#instalación-y-ejecución)
- [Guía rápida de uso y atajos](#guía-rápida-de-uso-y-atajos)
- [Referencia rápida de máscaras CIDR](#referencia-rápida-de-máscaras-cidr)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Licencia](#licencia)

---

## Descripción general

**Network Design** es una herramienta web open-source diseñada para estudiantes, técnicos de soporte, ingenieros de redes y arquitectos de infraestructura. No requiere backend ni instalación pesada: todo el motor matemático IPv4/VLSM, el simulador de paquetes L1–L4, los servidores empresariales y la persistencia local corren directamente en el navegador.

Su interfaz sigue un diseño técnico sobrio inspirado en **Linear, Figma y JetBrains IDEs**, con soporte nativo para **Modo Oscuro (Carbon)** y **Modo Claro (Papel Técnico)**.

---

## Características principales

### 1. Lienzo de Topología Profesional
- **39 tipos de equipos reales** con íconos SVG técnicos de hardware y guía integrada de *"Dónde se usa normalmente"* al pasar el cursor o seleccionarlo.
- **Menú contextual (clic derecho)** en nodos, cables y lienzo: renombrar inline (`F2`), abrir escritorio/CLI, iniciar Ping desde un nodo, renovar DHCP, copiar IP, apagar/encender cables, duplicar y agregar equipos en coordenadas exactas.
- **Notas redimensionables, etiquetas y colores:** agrega sticky notes con colores en el lienzo y etiquetas personalizadas (`Piso 2`, `ISP`, `Crítico`) con acento visual en cada equipo.
- **Zonas de subred y Rack 19" (42U):** delimita segmentos con VLAN y auto-asignación de IPs, o cambia a vista **Rack 19"** e inventario **IPAM** con exportación CSV.

### 2. Calculadora VLSM con Prediseños y Generación Automática
- **Prediseños listos en 1 clic:** *Oficina PyME (`/24`)*, *Empresa Corporativa (`/22`)*, *Campus Universitario (`/21`)* y *Matriz + Sucursales (`/24`)*.
- **Aplicar con topología completa:** genera automáticamente el Router Core con todos los gateways, Switches L2 por VLAN, Servidores, Access Points, PCs, Laptops y enlaces WAN ya cableados y listos para hacer Ping.
- **Atajos de máscaras en el Inspector:** botones de 1 clic (`/24`, `/25`, `/26`, `/27`, `/28`, `/30`) con advertencia automática si intentas asignar la IP de Red (`.0`) o de Broadcast (`.255`).

### 3. Motor Estricto de Paquetes, Packet Loss y Monitor en Vivo
- **Validación estricta de segmentos (`AND` bit a bit):** si origen y destino están en distintas subredes y no existe un Default Gateway válido, el paquete se rechaza inmediatamente en origen con el diagnóstico exacto.
- **Detección de VLANs aisladas e ICMP Destination Unreachable:** identifica puertos en VLANs distintas sin Trunk/Inter-VLAN Routing, ausencia de rutas en Routers y reglas ACL/Firewall por protocolo y puerto.
- **Calidad de enlace realista:** cada cable permite configurar `packetLossPercent` (0–100%), `latencyMs` y `bandwidthMbps` con presets (`LAN`, `WAN`, `Degradado`).
- **Ráfagas de Ping (`1x / 4x / 10x` y CLI):** ejecuta `ping -n 10 <ip>` (Windows), `ping -c 10 <ip>` (Linux) o `ping <ip> repeat 10` (Cisco) calculando `Enviados`, `Recibidos`, `Perdidos (%)` y `mín/máx/prom ms`.
- **Feedback visual + Monitor en vivo:** check verde (`✓`) en entregas exitosas, cruz roja (`✗`) en el nodo/cable exacto donde cayó el paquete, y consola inferior colapsable **Monitor de Paquetes y Ping**.

### 4. Servicios Empresariales y Escritorio Virtual
- **Terminal real (`xterm.js`):** Cisco IOS, Linux Bash y Windows CMD sincronizados con el estado de la topología.
- **Servidor de Bases de Datos (`MySQL 8.0` / `PostgreSQL 16` / `SQL Server 2022`):** puerto configurable, credenciales, lista de BDs, whitelist (`bind-address`) y **Cliente BD SQL** en PCs/Laptops (`SHOW DATABASES;`, `SELECT * FROM usuarios;`, etc.).
- **Servidor de Correo (`SMTP:25` / `IMAP:143` / `POP3:110`):** buzones reales, resolución DNS `MX`/`A` y **Cliente de Correo** para enviar y recibir mensajes entre equipos de la red.
- **Servidor de Archivos (`FTP` / `SFTP` / `SMB`):** usuarios con permisos, carga y descarga de archivos desde el **Cliente FTP / Explorador de Red**.
- **Servidor Web Avanzado (`HTTP/HTTPS`) + Proxy Reverso:** rutas virtuales y APIs REST (`/api/status`, `/intranet`, `/admin`) con códigos `200`, `403`, `502` y `503`.
- **TP-Link Omada SDN Controller GUI:** panel interactivo accesible desde cualquier PC o Servidor para conectar con una **Omada OC200**, adoptar APs **Omada EAP** / Switches PoE en vivo y administrar SSIDs y clientes Wi-Fi.

---

## Catálogo de 39 equipos reales

| Categoría | Equipos incluidos |
| --- | --- |
| **Routing, WAN y GNS3** | Router Empresarial (Cisco), MikroTik RouterOS (5x Eth + SFP), Balanceador Multi-WAN, Firewall Next-Gen, Módem / ONT Fibra ISP, Nube Internet WAN |
| **Switching, Omada y Wi-Fi** | Switch L2, Switch L3, Switch PoE, Controladora Omada OC200, Access Point Omada EAP, Access Point Wi-Fi, Repetidor Wi-Fi, Antena Radioenlace PtP |
| **Servidores, Licencias y NAS** | Servidor Multi-NIC, Servidor Web/Proxy, Servidor BD SQL, Servidor Correo, Hipervisor Proxmox/ESXi, Servidor de Licencias (CONTPAQi/KMS), NAS Storage, NAS de Respaldo (Backup) |
| **Telefonía y Conmutadores** | Conmutador Panasonic (PBX), Teléfono VoIP SIP, Teléfono Digital Multilínea (BLF), Teléfono Análogo (RJ11) |
| **Terminales y Oficina** | PC Escritorio, Laptop, Móvil Wi-Fi, Impresora de Red, Multifuncional Red (MFP) |
| **Seguridad, CCTV y Site** | NVR CCTV, Cámara IP PoE, Cámara Domo PTZ 360°, Panel de Alarma IP, Biométrico / Control Acceso, UPS Rack 2U, Patch Panel 24P, Roseta RJ45 |

---

## Stack tecnológico

| Capa | Tecnología |
| --- | --- |
| Framework UI | React 18 + TypeScript 5 |
| Bundler | Vite 5 |
| Estilos | Tailwind CSS 3 (Variables CSS Carbon / Papel Técnico) |
| Lienzo interactivo | `@xyflow/react` (React Flow) |
| Terminal emulada | `@xterm/xterm` + `@xterm/addon-fit` |
| Estado global | Zustand |
| Iconografía | SVGs técnicos de hardware propios + Lucide React |

---

## Instalación y ejecución

```bash
# 1. Clonar el repositorio
git clone https://github.com/KevinGil12C/network-design.git
cd network-design

# 2. Instalar dependencias
npm install

# 3. Iniciar servidor de desarrollo
npm run dev
```

Abre `http://localhost:5173` en tu navegador.

### Scripts disponibles

```bash
npm run dev        # Entorno de desarrollo con HMR
npm run typecheck  # Verificación estricta de TypeScript (tsc --noEmit)
npm run build      # Typecheck + compilación de producción en dist/
npm run preview    # Vista previa local del build de producción
```

---

## Guía rápida de uso y atajos

### Plantillas precargadas
1. **Red Básica de Casa:** Fibra ISP → Módem ONT (`192.168.1.1/24` DHCP) → Switch, Repetidor Wi-Fi, PC, Laptop, Celular e Impresora, con nota explicativa.
2. **Oficina PyME:** Red completa con servidor todo-en-uno (DHCP, DNS con MX, HTTP/HTTPS + `/api/status`, MySQL, Correo SMTP/IMAP, FTP y PBX).
3. **Red con VLANs:** Segmentación 802.1Q (Ventas, Administración, Servidores) con enrutamiento Inter-VLAN y servidor PostgreSQL/SFTP.
4. **Dual-WAN con Servidor Multi-NIC:** Alta disponibilidad con dos proveedores ISP.
5. **DMZ Empresarial:** Firewall Next-Gen con NAT estático y reglas ACL entre LAN, DMZ e Internet.

### Atajos de teclado

| Atajo | Acción |
| --- | --- |
| `Clic derecho` | Menú contextual en nodos, cables o lienzo |
| `F2` | Renombrar nodo seleccionado directamente en el lienzo |
| `Doble clic` | Abrir escritorio virtual (Red, Terminal, Navegador, BD, Correo, FTP, Omada) |
| `Ctrl / Cmd + Z` | Deshacer |
| `Ctrl / Cmd + Y` | Rehacer |
| `Supr` / `Backspace` | Eliminar nodo, enlace, zona o nota seleccionada |
| `Esc` | Cancelar herramienta activa y limpiar selección |

---

## Referencia rápida de máscaras CIDR

> **¿Por qué no se usan la primera ni la última IP de una subred?**  
> La **primera IP** (ej. `.0`) es el **ID de Red** que identifica al segmento completo; la **última IP** (ej. `.255`) es la dirección de **Broadcast** para enviar mensajes a todos los hosts. Por eso los equipos siempre usan `2^n - 2` direcciones útiles.

| CIDR | Máscara Decimal | Hosts útiles | Uso típico |
| :---: | :---: | :---: | --- |
| `/24` | `255.255.255.0` | **254** | Red doméstica o LAN de oficina estándar |
| `/25` | `255.255.255.128` | **126** | Departamento grande (mitad de un `/24`) |
| `/26` | `255.255.255.192` | **62** | Piso de oficina o red Wi-Fi |
| `/27` | `255.255.255.224` | **30** | Área pequeña, administración o CCTV |
| `/28` | `255.255.255.240` | **14** | DMZ o segmento de servidores |
| `/30` | `255.255.255.252` | **2** | Enlace punto a punto entre 2 Routers (WAN) |

---

## Estructura del proyecto

```text
src/
├── components/
│   ├── canvas/        # NetworkCanvas, DeviceNode, NoteNode, SubnetZoneNode, PacketMonitorConsole, PacketTracePanel
│   ├── desktop/       # DeviceDesktopModal, EnterpriseClients (BD/Mail/FTP), EnterpriseServerTabs, OmadaControllerApp
│   ├── layout/        # TopBar, LeftToolbox, RightInspector, WelcomeModal
│   ├── rack/          # RackView (Rack 19" 42U)
│   ├── tools/         # VlsmCalculatorModal, IpamTableView, CheatsheetModal, CreditsModal
│   ├── ui/            # Primitivas de interfaz (Modal, Button, Input, Toggle, Badge)
│   └── DeviceIcon.tsx # 39 íconos técnicos SVG de hardware real
├── data/              # Plantillas (templates.ts), tutoriales y diccionario CLI (tutorials.ts)
├── engine/            # subnetting.ts, packetEngine.ts, servicesEngine.ts, cliParser.ts, deviceFactory.ts
├── store/             # useNetworkStore.ts (Zustand + historial Undo/Redo + persistencia JSON)
└── types/             # network.ts (modelos de dominio TypeScript)
```

---

## Licencia

Distribuido bajo la **Licencia MIT**. Consulta el archivo [LICENSE](./LICENSE) para más información.  
Creado con pasión por la ingeniería de redes por **Kevin Jesus Coyote Gil ([@KevinGil12C](https://github.com/KevinGil12C))**.
