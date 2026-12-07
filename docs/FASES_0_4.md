# Historial de fases (0–5)

Este documento resume el trabajo realizado después de la primera entrega de **Network Design** y sirve como referencia para mantenimiento futuro.

## Fase 0 — Base asíncrona y servicios

Objetivo: evitar bloqueos del hilo principal y completar servicios vistos en clases.

- Simulación de paquetes movida a `src/workers/simulation.worker.ts` con cliente `src/engine/simulationClient.ts`.
- Autosave local con `src/store/autosave.ts` usando la clave `network-design:workspace:v1`.
- NAT/PAT y DHCP Relay integrados en el motor de paquetes.
- CLI mejorada con ayuda `?`, autocompletado con `Tab` y preview antes de ejecutar.
- Scripts añadidos a `package.json`: `test`, `test:watch`, `typecheck`.

Validación: typecheck, tests y build correctos.

## Fase 1 — UI y rendimiento

Objetivo: hacer visible la información de red y reducir el bundle inicial.

- `PacketTracePanel` y `PacketMonitorConsole` muestran el resultado de NAT en la traza.
- Modales y vistas secundarias cargados con `React.lazy` en `src/App.tsx`.
- `vite.config.ts` incluye `manualChunks` para separar React, React Flow, xterm, iconos y librerías comunes.

Validación: typecheck, tests y build correctos; chunks separados confirmados en `dist/`.

## Fase 2 — STP/RSTP y RIP

Objetivo: añadir capa 2 con prevención de loops y primer protocolo dinámico.

- `src/engine/topologyEngine.ts`: calcula puentes, puertos designados y bloquea enlaces redundantes con lógica STP/RSTP simplificada.
- `src/engine/routingEngine.ts`: `computeRipTables` con distance-vector, split horizon y poison reverse.
- CLI: `router rip`, `network`, `show ip route` con entradas `R`, `no shutdown`/`shutdown` y `show spanning-tree`.
- Inspector: secciones “Spanning Tree” y “RIP”.
- Tests: `topologyEngine.test.ts` y `routingEngine.test.ts`.

## Fase 3 — OSPF, failover WAN y QoS

Objetivo: enrutamiento de estado de enlace, alta disponibilidad y prioridad de tráfico.

### Tipos y estado

- `OspfRoute`, `OspfConfig`, `WanFailoverConfig` y `LinkQos` en `src/types/network.ts`.
- `DeviceConfig` incorpora `ospf` y `wanFailover`.
- `Link` incorpora `qos`.
- Defaults y clonado actualizados en `src/engine/deviceFactory.ts` y normalización en `src/store/useNetworkStore.ts`.

### Motor

- `computeOspfTables` usa Dijkstra con coste `100 / bandwidthMbps`.
- Solo participan enlaces `up` e interfaces operativas.
- Orden de rutas: conectada > estática > OSPF > RIP > failover WAN.
- Failover WAN instala ruta por defecto cuando no hay otra ruta y la interfaz secundaria está disponible.
- QoS reduce pérdida ×0.2 y serialización ×0.25 para tráfico prioritario, con marca `QoS EF` en la traza.

### CLI y UI

- `router ospf <id>`, `network <red> <wildcard> area <area>` y `show ip route` con entradas `O`.
- `wan failover primary|backup ...` y entradas `W*` en la tabla de rutas.
- Secciones “OSPF”, “Failover WAN” y “QoS (cola de prioridad)” en `RightInspector.tsx`.
- Tests: `ospfRouting.test.ts`, `wanFailover.test.ts`, `qos.test.ts`.

Incidencias resueltas:

- `TS2783` en `RightInspector.tsx` por pasar `enabled` antes de un spread de `wanFailover`.
- Un test de failover esperaba `no-route` pero obtenía `link-down`; se corrigió la topología del fixture.

## Fase 4 — BGP eBGP

Objetivo: path-vector, redistribución y selección de mejores rutas entre sistemas autónomos.

### Tipos y motor

- `BgpNeighbor`, `BgpRoute` y `BgpConfig` en `src/types/network.ts`.
- `DeviceConfig.bgp` con `asn`, `routerId`, `localPref`, `neighbors`, `networks` y `redistribute`.
- `src/engine/bgpEngine.ts` implementa convergencia eBGP, vecinos por IP/AS, prevención de loops por AS-PATH y redistribución OSPF/RIP.
- Selección: AS-PATH más corto > `localPref` mayor > origen > siguiente salto.
- Fix importante: normalizar AS-PATH para no duplicar el ASN local al propagar rutas.

### Orden final de rutas

```text
conectada > estática > BGP > OSPF > RIP > failover WAN
```

### CLI y UI

- `router bgp <asn>`, `neighbor <ip> remote-as <asn>`, `bgp router-id`, `redistribute ospf|rip` y `network <red> mask <máscara>`.
- `show ip bgp` y entradas `B` en `show ip route`.
- `CiscoSession.protocol` pasa a `'rip' | 'ospf' | 'bgp'`.
- Sección “BGP” en `RightInspector.tsx` con AS, local pref, router-id, redistribución, vecinos y redes.
- Tests: `bgpEngine.test.ts` y caso CLI BGP.

Incidencias resueltas:

- `findRoute(..., {}, ...)` cambiado por `findRoute(..., [], ...)`.
- Completions esperados del comando `router` actualizados a `['rip', 'ospf', 'bgp']`.

## Fase 5 — Emulación real

Objetivo: salir del navegador y ejecutar dispositivos reales sin depender de Packet Tracer ni GNS3.

- Agente Python stdlib en `emulator/agent.py` con API HTTP en el puerto `8765`.
- `emulator/config.py` parsea la topología y genera comandos FRR/Linux.
- `emulator/docker_backend.py` crea bridges y contenedores con label `nd.managed=true`.
- Imágenes usadas: `frrouting/frr:latest` y `alpine:3.20`.
- Cliente TypeScript `src/engine/emulationClient.ts`.
- Botón **Emular** en `TopBar.tsx`.
- El terminal de `DeviceDesktopModal.tsx` ejecuta comandos reales vía `/api/exec` cuando `emulatorRunning` es `true`.
- `useNetworkStore.ts` añade `emulatorRunning` y `setEmulatorRunning`.
- Scripts: `npm run emulator` y `npm run test:python`.
- Tests: `tests/test_emulator.py` y `src/engine/__tests__/emulationClient.test.ts`.

Detalles completos de instalación, uso, API y solución de problemas: [EMULACION_REAL.md](./EMULACION_REAL.md).

> Nota: en una primera fase del entorno no había Docker (`docker: command not found`), pero después se validó la emulación real con contenedores FRR/Alpine y pings entre equipos. La documentación de instalación sigue siendo necesaria porque depende de Docker en PATH.

## Trabajo posterior a la fase 5

- Menús y pestañas filtradas por tipo de equipo en `DeviceDesktopModal.tsx` y `RightInspector.tsx`.
- Copiar/pegar centralizado en `src/utils/clipboard.ts`, con fallback por textarea cuando `navigator.clipboard` no está disponible.
- Campo `Dominio local` y cliente de correo con resolución `MX`/`A`.
- Enlaces Wi-Fi opcionales con puntos animados en el lienzo.
- Ping simulado a IP pública sin falsos errores de DNS y ping real limitado a cuatro ecos.
- Timeout de 12 s en el agente Python y cancelación con `Ctrl+C` mediante `AbortController` en el cliente.
- Modo laboratorio con 6 escenarios, validadores puros, pistas, puntaje, progreso persistido y solución de referencia.
- Informe HTML autocontenido con tablas, resultados de ping/traza, vista previa, descarga e impresión/PDF.
- ISP simulado con DNS público, hosts web, relay de correo y NAT hacia la plantilla “Matriz + ISP simulado”.
- Syslog centralizado en el store y monitor con pestañas `Paquetes`, `Syslog` y `Alertas`.
- Versiones guardadas con nombre, diff de altas/bajas/cambios y restauración confirmada.
- Importación YAML/Mermaid con validación previa y exportación Mermaid desde `TopBar`.
- Visor PCAP con filtros, streams y exportación CSV/JSON/PCAP.
- Switches OVS opcionales con VLAN/trunk/STP, activados por `options.ovs` y `config.ovs`.
- Tests de componentes con jsdom, specs Playwright, `docs_check.py` y CI en GitHub Actions.
- Interfaz bilingüe español/inglés con preferencia persistida, conmutador en `TopBar` y traducción de textos heredados en UI.
- Sincronización del workspace entre pestañas mediante `BroadcastChannel` y resolución por revisión.
- Registro de plugins de dispositivos desde manifiestos JSON, con capacidades y toolbox extensible.
- Empaquetado Electron con rutas relativas, `electron:dir` portable y `electron:package` NSIS; la emulación real usa Docker Desktop local y agente Python externo.

## Validación global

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

Último resultado:

- TypeScript: OK.
- Vitest: **256 tests en 44 archivos**.
- Build: OK.
- Playwright: **8 tests en 5 specs e2e**.
- Electron: `electron:dir` genera `release/win-unpacked` y `electron:package` genera `release\Network Design Setup 1.0.0.exe`.
- Python unittest: **20 tests**.
- Docs-check: OK.

Sin commits realizados; todos los cambios quedaron en el árbol de trabajo.
