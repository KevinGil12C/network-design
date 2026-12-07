# Matriz de cobertura — Catálogo de minilaboratorios (153 IDs)

> **Punto de partida verificado (Fase 0):**
> - Commit base: `3236343` (`actualizacion error`, árbol limpio).
> - `npm run typecheck`: OK.
> - `npm test` (Vitest): **26 archivos / 127 tests** pasando.
> - `npm run test:python`: **14 tests** pasando.
> - `python scripts/docs_check.py --tests 127 --files 26 --python 14`: OK.
>
> **Regla de niveles de implementación:**
> 1. **Emulación real (Docker):** FRR, Alpine, OVS (opt-in) y software libre adicional verificado.
> 2. **Simulación funcional (`src/engine/`):** determinista y con pruebas unitarias.
> 3. **Simulación didáctica animada:** paso a paso en UI para tecnologías físicas/legacy/cuánticas.
> 4. **Actividad guiada (`G`):** cálculo, caso o rúbrica evaluable automáticamente.
>
> **Requisitos transversales (Fase 1):**
> - **D7:** Autenticación por token en `emulator/agent.py` y `src/engine/emulationClient.ts` antes de ampliar el agente.
> - **D8:** Sanitizado HTML antes de renderizar `srcDoc` o contenido de lecciones.
> - **Plantilla de lección (`content/<materia>/<id>/`):** teoría, ejemplo resuelto, diagrama Mermaid/SVG propio, minilaboratorio evaluable (escenario, topología inicial, reto, pistas, solución, retroalimentación), errores comunes, repaso, glosario y fuentes primarias (RFC/estándares).

---

## Resumen por materia y fase

| Materia | Total IDs | Soporte S | Soporte N | Soporte G | Fase asignada | Estado actual |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| **C. Redes y protocolos** | 33 | 17 | 14 | 2 | Fase 2 (y C4.1 en Fase 1 como plantilla) | Completado (33/33) |
| **B. Análisis y diseño de redes** | 34 | 19 | 6 | 9 | Fase 3 (y B1.1.3 en Fase 1 como plantilla) | Completado (34/34) |
| **E. Redes de área amplia** | 27 | 5 | 10 | 12 | Fase 4 | Completado (27/27) |
| **A. Administración (FCAPS, TMN, SNMP, IoT)** | 25 | 10 | 7 | 8 | Fase 5 | Completado (25/25) |
| **D. Seguridad de la información** | 34 | 3 | 18 | 13 | Fase 6 | Completado (34/34) |
| **Total** | **153** | **54** | **55** | **44** | **Fases 1–6** | **153/153 completos con lección (`C`, `B`, `E`, `A`, `D` al 100 %)** |

---

## C. Redes y protocolos (Fase 2 — 33 IDs)

| ID | Tema | Qué existe (verificado en el código) | Qué falta | Archivos a tocar | Fase | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| C1.1 | Protocolos y sociedad | `servicesEngine.ts` (DNS/HTTP), `lessonLabs_C1_C3.ts` (`lesson-c1-1`), `content/C/C1.1/lesson.json` | Completo | `content/C/C1.1/`, `src/data/lessonLabs_C1_C3.ts` | Fase 2 (U1) | Completado |
| C1.2 | OSI y TCP/IP | `pcapEngine.ts`, `lessonEngine.ts`, `content/C/C1.2/lesson.json` | Completo | `content/C/C1.2/` | Fase 2 (U1) | Completado |
| C1.3 | Topologías y tipos | `topologyEngine.ts`, `lessonLabs_C1_C3.ts` (`lesson-c1-3`), `content/C/C1.3/lesson.json` | Completo | `content/C/C1.3/`, `src/data/lessonLabs_C1_C3.ts` | Fase 2 (U1) | Completado |
| C2.1 | Ethernet | `packetEngine.ts`, `lessonLabs_C1_C3.ts` (`lesson-c2-1`), `content/C/C2.1/lesson.json` | Completo | `content/C/C2.1/`, `src/data/lessonLabs_C1_C3.ts` | Fase 2 (U1) | Completado |
| C2.2 | Wi-Fi | `WirelessEdge`, `lessonLabs_C1_C3.ts` (`lesson-c2-2`), `content/C/C2.2/lesson.json` | Completo | `content/C/C2.2/`, `src/data/lessonLabs_C1_C3.ts` | Fase 2 (U1) | Completado |
| C2.3 | Bluetooth | Simulación didáctica piconet + actividad evaluable en `content/C/C2.3/lesson.json` | Completo | `content/C/C2.3/` | Fase 2 (U1) | Completado |
| C2.4a | Token Ring y FDDI | Simulación didáctica doble anillo + actividad evaluable en `content/C/C2.4a/lesson.json` | Completo | `content/C/C2.4a/` | Fase 2 (U1) | Completado |
| C2.4b | HDLC y PPP | Enlace serial `/30`, `lessonLabs_C1_C3.ts` (`lesson-c2-4b`), `content/C/C2.4b/lesson.json` | Completo | `content/C/C2.4b/`, `src/data/lessonLabs_C1_C3.ts` | Fase 2 (U1) | Completado |
| C2.4c | VLAN | `packetEngine.ts` (802.1Q), `lessonLabs_C1_C3.ts` (`lesson-c2-4c`), `content/C/C2.4c/lesson.json` | Completo | `content/C/C2.4c/`, `src/data/lessonLabs_C1_C3.ts` | Fase 2 (U1) | Completado |
| C3.1 | Capa física | Actividad guiada selección de equipos físicos en `content/C/C3.1/lesson.json` | Completo | `content/C/C3.1/` | Fase 2 (U1) | Completado |
| C3.2 | Capa de enlace | Actividad guiada dominios de colisión en `content/C/C3.2/lesson.json` | Completo | `content/C/C3.2/` | Fase 2 (U1) | Completado |
| C3.3 | Capa de red | `packetEngine.ts`, `lessonLabs_C1_C3.ts` (`lesson-c3-3`), `content/C/C3.3/lesson.json` | Completo | `content/C/C3.3/`, `src/data/lessonLabs_C1_C3.ts` | Fase 2 (U1) | Completado |
| C3.4 | Capas superiores | `FirewallRule` en `packetEngine.ts`, `lessonLabs_C1_C3.ts` (`lesson-c3-4`), `content/C/C3.4/lesson.json` | Completo | `content/C/C3.4/`, `src/data/lessonLabs_C1_C3.ts` | Fase 2 (U1) | Completado |
| C4.1 | Subredes y agregación | `subnetting.ts`, `lessonLabs.ts` (`lesson-c4-1`), `content/C/C4.1/lesson.json` | Completo | `content/C/C4.1/`, `src/data/lessonLabs.ts` | Fase 1 (Plantilla) | Completado |
| C4.2a | ARP, DHCP, ICMP | `servicesEngine.ts` (DORA), `lessonLabs_C4_C5.ts` (`lesson-c4-2a`), `content/C/C4.2a/lesson.json` | Completo | `content/C/C4.2a/`, `src/data/lessonLabs_C4_C5.ts` | Fase 2 (U2) | Completado |
| C4.2b | RARP y BOOTP | Actividad guiada comparativa en `content/C/C4.2b/lesson.json` | Completo | `content/C/C4.2b/` | Fase 2 (U2) | Completado |
| C4.2c | IGMP | Simulación didáctica multicast + IGMP Snooping en `content/C/C4.2c/lesson.json` | Completo | `content/C/C4.2c/` | Fase 2 (U2) | Completado |
| C4.3a | RIP, OSPF, BGP | `routingEngine.ts`, `lessonLabs_C4_C5.ts` (`lesson-c4-3a`), `content/C/C4.3a/lesson.json` | Completo | `content/C/C4.3a/`, `src/data/lessonLabs_C4_C5.ts` | Fase 2 (U2) | Completado |
| C4.3b | IGRP y EIGRP | Simulación didáctica DUAL/AD<FD en `content/C/C4.3b/lesson.json` | Completo | `content/C/C4.3b/` | Fase 2 (U2) | Completado |
| C4.4 | IPv6 | `subnetting.ts` (`expandIpv6`/`isValidIpv6`), `packetEngine.ts` (`simulatePingIpv6`), `lessonLabs_C4_C5.ts`, `content/C/C4.4/lesson.json` | Completo | `content/C/C4.4/`, `src/engine/subnetting.ts`, `src/engine/packetEngine.ts` | Fase 2 (U2) | Completado |
| C4.5 | QoS | `LinkQos`, `lessonLabs_C4_C5.ts` (`lesson-c4-5`), `content/C/C4.5/lesson.json` | Completo | `content/C/C4.5/`, `src/data/lessonLabs_C4_C5.ts` | Fase 2 (U2) | Completado |
| C5.1 | Puertos | Actividad guiada puertos estándar en `content/C/C5.1/lesson.json` | Completo | `content/C/C5.1/` | Fase 2 (U2) | Completado |
| C5.2 | UDP, TCP, RTP | Simulación didáctica comparativa en `content/C/C5.2/lesson.json` | Completo | `content/C/C5.2/` | Fase 2 (U2) | Completado |
| C5.3 | Sockets | Actividad guiada Python/C eco TCP/UDP en `content/C/C5.3/lesson.json` | Completo | `content/C/C5.3/` | Fase 2 (U2) | Completado |
| C6.1 | DNS | `servicesEngine.ts` (A/CNAME/MX), `lessonLabs_C6_C7.ts` (`lesson-c6-1`), `content/C/C6.1/lesson.json` | Completo | `content/C/C6.1/`, `src/data/lessonLabs_C6_C7.ts` | Fase 2 (U3) | Completado |
| C6.2 | Telnet, SSH, VNC, RDP | `sshEnabled`, `lessonLabs_C6_C7.ts` (`lesson-c6-2`), `content/C/C6.2/lesson.json` | Completo | `content/C/C6.2/`, `src/data/lessonLabs_C6_C7.ts` | Fase 2 (U3) | Completado |
| C6.3a | FTP y SFTP | `servicesEngine.ts` (SFTP), `lessonLabs_C6_C7.ts` (`lesson-c6-3a`), `content/C/C6.3a/lesson.json` | Completo | `content/C/C6.3a/`, `src/data/lessonLabs_C6_C7.ts` | Fase 2 (U3) | Completado |
| C6.3b | FTPS y TFTP | Actividad guiada comparativa en `content/C/C6.3b/lesson.json` | Completo | `content/C/C6.3b/` | Fase 2 (U3) | Completado |
| C6.4 | SMTP, MIME, POP, IMAP | `servicesEngine.ts` (Mail), `lessonLabs_C6_C7.ts` (`lesson-c6-4`), `content/C/C6.4/lesson.json` | Completo | `content/C/C6.4/`, `src/data/lessonLabs_C6_C7.ts` | Fase 2 (U3) | Completado |
| C6.5 | HTTP y HTTPS | `servicesEngine.ts` (HTTP/HTTPS), `lessonLabs_C6_C7.ts` (`lesson-c6-5`), `content/C/C6.5/lesson.json` | Completo | `content/C/C6.5/`, `src/data/lessonLabs_C6_C7.ts` | Fase 2 (U3) | Completado |
| C6.6 | SIP y H.323 | Simulación didáctica INVITE/200 OK/ACK en `content/C/C6.6/lesson.json` | Completo | `content/C/C6.6/` | Fase 2 (U3) | Completado |
| C7.1 | IoT | `lessonLabs_C6_C7.ts` (`lesson-c7-1`), `content/C/C7.1/lesson.json` | Completo | `content/C/C7.1/`, `src/data/lessonLabs_C6_C7.ts` | Fase 2 (U3) | Completado |
| C7.2 | Internet móvil | Simulación didáctica Wi-Fi→5G/CGNAT en `content/C/C7.2/lesson.json` | Completo | `content/C/C7.2/` | Fase 2 (U3) | Completado |

---

## B. Análisis y diseño de redes (Fase 3 — 34 IDs)

| ID | Tema | Qué existe (verificado en el código) | Qué falta | Archivos a tocar | Fase | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| B1.1 | Top Down | Actividad guiada metodología Top-Down en `content/B/B1.1/lesson.json` | Completo | `content/B/B1.1/` | Fase 3 (U1) | Completado |
| B1.1.1 | Arquitectura voz/datos | `lessonLabs_B1.ts` (`lesson-b1-1-1`), `content/B/B1.1.1/lesson.json` | Completo | `content/B/B1.1.1/`, `src/data/lessonLabs_B1.ts` | Fase 3 (U1) | Completado |
| B1.1.2 | Requerimientos | Actividad guiada entrevista y métricas en `content/B/B1.1.2/lesson.json` | Completo | `content/B/B1.1.2/` | Fase 3 (U1) | Completado |
| B1.1.3 | Diseño lógico | `subnetting.ts`, `lessonLabs.ts` (`lesson-b1-1-3`), `content/B/B1.1.3/lesson.json` | Completo | `content/B/B1.1.3/`, `src/data/lessonLabs.ts` | Fase 1 (Plantilla) | Completado |
| B1.1.4 | Diseño físico | `RackView.tsx`, `lessonLabs_B1.ts` (`lesson-b1-1-4`), `content/B/B1.1.4/lesson.json` | Completo | `content/B/B1.1.4/`, `src/data/lessonLabs_B1.ts` | Fase 3 (U1) | Completado |
| B1.1.5 | Pruebas y documentación | `reportEngine.ts`, `lessonLabs_B1.ts` (`lesson-b1-1-5`), `content/B/B1.1.5/lesson.json` | Completo | `content/B/B1.1.5/`, `src/data/lessonLabs_B1.ts` | Fase 3 (U1) | Completado |
| B1.1.6 | Implementación | `snapshotEngine.ts`, `lessonLabs_B1.ts` (`lesson-b1-1-6`), `content/B/B1.1.6/lesson.json` | Completo | `content/B/B1.1.6/`, `src/data/lessonLabs_B1.ts` | Fase 3 (U1) | Completado |
| B1.1.7 | Monitoreo | `alertEngine.ts`, `lessonLabs_B1.ts` (`lesson-b1-1-7`), `content/B/B1.1.7/lesson.json` | Completo | `content/B/B1.1.7/`, `src/data/lessonLabs_B1.ts` | Fase 3 (U1) | Completado |
| B1.2.1 | Características | Actividad guiada SPOF y jerarquía en `content/B/B1.2.1/lesson.json` | Completo | `content/B/B1.2.1/` | Fase 3 (U1) | Completado |
| B1.2.2 | Acceso | `packetEngine.ts`, `lessonLabs_B1.ts` (`lesson-b1-2-2`), `content/B/B1.2.2/lesson.json` | Completo | `content/B/B1.2.2/`, `src/data/lessonLabs_B1.ts` | Fase 3 (U1) | Completado |
| B1.2.3 | Distribución | `packetEngine.ts` (inter-VLAN + ACL), `lessonLabs_B1.ts` (`lesson-b1-2-3`), `content/B/B1.2.3/lesson.json` | Completo | `content/B/B1.2.3/`, `src/data/lessonLabs_B1.ts` | Fase 3 (U1) | Completado |
| B1.2.4 | Núcleo | `routingEngine.ts` (OSPF), `lessonLabs_B1.ts` (`lesson-b1-2-4`), `content/B/B1.2.4/lesson.json` | Completo | `content/B/B1.2.4/`, `src/data/lessonLabs_B1.ts` | Fase 3 (U1) | Completado |
| B1.2.5 | Soporte IoT | `LinkQos`, `lessonLabs_B1.ts` (`lesson-b1-2-5`), `content/B/B1.2.5/lesson.json` | Completo | `content/B/B1.2.5/`, `src/data/lessonLabs_B1.ts` | Fase 3 (U1) | Completado |
| B2.1 | Categorización | Actividad guiada clasificación de requisitos en `content/B/B2.1/lesson.json` | Completo | `content/B/B2.1/` | Fase 3 (U2) | Completado |
| B2.2 | Evaluación | Actividad guiada matriz impacto/costo en `content/B/B2.2/lesson.json` | Completo | `content/B/B2.2/` | Fase 3 (U2) | Completado |
| B2.3 | Métricas | `lessonLabs_B2_B3.ts` (`lesson-b2-3`), `content/B/B2.3/lesson.json` | Completo | `content/B/B2.3/`, `src/data/lessonLabs_B2_B3.ts` | Fase 3 (U2) | Completado |
| B2.4 | Planificación | Actividad guiada ruta crítica CPM en `content/B/B2.4/lesson.json` | Completo | `content/B/B2.4/` | Fase 3 (U2) | Completado |
| B3.1.1 | Firewall perimetral | `lessonLabs_B2_B3.ts` (`lesson-b3-1-1`), `content/B/B3.1.1/lesson.json` | Completo | `content/B/B3.1.1/`, `src/data/lessonLabs_B2_B3.ts` | Fase 3 (U2) | Completado |
| B3.1.2 | Analizador de contenidos | `lessonLabs_B2_B3.ts` (`lesson-b3-1-2`), `content/B/B3.1.2/lesson.json` | Completo | `content/B/B3.1.2/`, `src/data/lessonLabs_B2_B3.ts` | Fase 3 (U2) | Completado |
| B3.1.3 | Políticas de servicios | `lessonLabs_B2_B3.ts` (`lesson-b3-1-3`), `content/B/B3.1.3/lesson.json` | Completo | `content/B/B3.1.3/`, `src/data/lessonLabs_B2_B3.ts` | Fase 3 (U2) | Completado |
| B3.1.4 | Correlacionador | `lessonLabs_B2_B3.ts` (`lesson-b3-1-4`), `content/B/B3.1.4/lesson.json` | Completo | `content/B/B3.1.4/`, `src/data/lessonLabs_B2_B3.ts` | Fase 3 (U2) | Completado |
| B3.2 | Red alambrada voz/datos | `lessonLabs_B2_B3.ts` (`lesson-b3-2`), `content/B/B3.2/lesson.json` | Completo | `content/B/B3.2/`, `src/data/lessonLabs_B2_B3.ts` | Fase 3 (U2) | Completado |
| B3.3 | Red inalámbrica voz/datos | `lessonLabs_B2_B3.ts` (`lesson-b3-3`), `content/B/B3.3/lesson.json` | Completo | `content/B/B3.3/`, `src/data/lessonLabs_B2_B3.ts` | Fase 3 (U2) | Completado |
| B3.3b | Pruebas y documentación | `lessonLabs_B2_B3.ts` (`lesson-b3-3b`), `content/B/B3.3b/lesson.json` | Completo | `content/B/B3.3b/`, `src/data/lessonLabs_B2_B3.ts` | Fase 3 (U2) | Completado |
| B4.1 | Tecnologías LAN | `lessonLabs_B4_B5.ts` (`lesson-b4-1`), `content/B/B4.1/lesson.json` | Completo | `content/B/B4.1/`, `src/data/lessonLabs_B4_B5.ts` | Fase 3 (U3) | Completado |
| B4.2 | Tecnologías WAN | `content/B/B4.2/lesson.json` (actividad guiada) | Completo | `content/B/B4.2/` | Fase 3 (U3) | Completado |
| B4.3 | Diseño físico | `lessonLabs_B4_B5.ts` (`lesson-b4-3`), `content/B/B4.3/lesson.json` | Completo | `content/B/B4.3/`, `src/data/lessonLabs_B4_B5.ts` | Fase 3 (U3) | Completado |
| B4.4 | Trayectorias ANSI/TIA | `lessonLabs_B4_B5.ts` (`lesson-b4-4`), `content/B/B4.4/lesson.json` | Completo | `content/B/B4.4/`, `src/data/lessonLabs_B4_B5.ts` | Fase 3 (U3) | Completado |
| B5.1 | Propuesta técnica | `lessonLabs_B4_B5.ts` (`lesson-b5-1`), `content/B/B5.1/lesson.json` | Completo | `content/B/B5.1/`, `src/data/lessonLabs_B4_B5.ts` | Fase 3 (U3) | Completado |
| B5.2 | Propuesta económica | `content/B/B5.2/lesson.json` (actividad guiada) | Completo | `content/B/B5.2/` | Fase 3 (U3) | Completado |
| B5.3 | Documentación final | `lessonLabs_B4_B5.ts` (`lesson-b5-3`), `content/B/B5.3/lesson.json` | Completo | `content/B/B5.3/`, `src/data/lessonLabs_B4_B5.ts` | Fase 3 (U3) | Completado |
| B5.4 | Criterios | `content/B/B5.4/lesson.json` (actividad guiada) | Completo | `content/B/B5.4/` | Fase 3 (U3) | Completado |
| B5.5 | Evaluación | `content/B/B5.5/lesson.json` (actividad guiada) | Completo | `content/B/B5.5/` | Fase 3 (U3) | Completado |
| B5.6 | Selección | `content/B/B5.6/lesson.json` (actividad guiada) | Completo | `content/B/B5.6/` | Fase 3 (U3) | Completado |

---

## E. Redes de área amplia (Fase 4 — 27 IDs)

| ID | Tema | Qué existe (verificado en el código) | Qué falta | Archivos a tocar | Fase | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| E1.1 | Modelos y topologías | `lessonLabs_E1.ts` (`lesson-e1-1`), `content/E/E1.1/lesson.json` | Completo | `content/E/E1.1/`, `src/data/lessonLabs_E1.ts` | Fase 4 (U1) | Completado |
| E1.2 | Segmentación | `lessonLabs_E1.ts` (`lesson-e1-2`), `content/E/E1.2/lesson.json` | Completo | `content/E/E1.2/`, `src/data/lessonLabs_E1.ts` | Fase 4 (U1) | Completado |
| E1.3 | Conmutación L2 | `lessonLabs_E1.ts` (`lesson-e1-3`), `content/E/E1.3/lesson.json` | Completo | `content/E/E1.3/`, `src/data/lessonLabs_E1.ts` | Fase 4 (U1) | Completado |
| E1.4 | Enrutamiento | `lessonLabs_E1.ts` (`lesson-e1-4`), `content/E/E1.4/lesson.json` | Completo | `content/E/E1.4/`, `src/data/lessonLabs_E1.ts` | Fase 4 (U1) | Completado |
| E1.5 | Tecnologías heredadas | `content/E/E1.5/lesson.json` (actividad guiada) | Completo | `content/E/E1.5/` | Fase 4 (U1) | Completado |
| E2.1 | ADSL | `content/E/E2.1/lesson.json` (simulación didáctica + actividad) | Completo | `content/E/E2.1/` | Fase 4 (U1) | Completado |
| E2.2 | Cable módem | `content/E/E2.2/lesson.json` (actividad guiada) | Completo | `content/E/E2.2/` | Fase 4 (U1) | Completado |
| E2.3 | FTTH | `content/E/E2.3/lesson.json` (simulación didáctica + presupuesto PON) | Completo | `content/E/E2.3/` | Fase 4 (U1) | Completado |
| E2.4 | Internet dedicado | `content/E/E2.4/lesson.json` (actividad guiada) | Completo | `content/E/E2.4/` | Fase 4 (U1) | Completado |
| E3.1 | Circuitos y paquetes | `content/E/E3.1/lesson.json` (simulación didáctica + actividad) | Completo | `content/E/E3.1/` | Fase 4 (U2) | Completado |
| E3.2 | Frame Relay | `content/E/E3.2/lesson.json` (simulación didáctica + mapeo DLCI) | Completo | `content/E/E3.2/` | Fase 4 (U2) | Completado |
| E3.3 | ATM | `content/E/E3.3/lesson.json` (actividad guiada AAL5) | Completo | `content/E/E3.3/` | Fase 4 (U2) | Completado |
| E3.4 | MPLS | `content/E/E3.4/lesson.json` (simulación didáctica LSP) | Completo | `content/E/E3.4/` | Fase 4 (U2) | Completado |
| E3.5 | PDH E/T | `content/E/E3.5/lesson.json` (actividad guiada E1/T1) | Completo | `content/E/E3.5/` | Fase 4 (U2) | Completado |
| E3.6 | SONET/SDH | `content/E/E3.6/lesson.json` (actividad guiada STM-1/OC-3) | Completo | `content/E/E3.6/` | Fase 4 (U2) | Completado |
| E3.7 | DWDM | `content/E/E3.7/lesson.json` (actividad guiada 40x10 Gbps) | Completo | `content/E/E3.7/` | Fase 4 (U2) | Completado |
| E4.1 | Espectro | `content/E/E4.1/lesson.json` (actividad guiada $\lambda=c/f$) | Completo | `content/E/E4.1/` | Fase 4 (U3) | Completado |
| E4.2 | Wi-Fi | `lessonLabs_E3.ts` (`lesson-e4-2`), `content/E/E4.2/lesson.json` | Completo | `content/E/E4.2/`, `src/data/lessonLabs_E3.ts` | Fase 4 (U3) | Completado |
| E4.3 | Microondas y satélite | `content/E/E4.3/lesson.json` (actividad guiada FSPL/GEO) | Completo | `content/E/E4.3/` | Fase 4 (U3) | Completado |
| E4.4 | WiMAX | `content/E/E4.4/lesson.json` (actividad guiada comparativa) | Completo | `content/E/E4.4/` | Fase 4 (U3) | Completado |
| E4.5 | Redes celulares | `content/E/E4.5/lesson.json` (simulación didáctica + actividad) | Completo | `content/E/E4.5/` | Fase 4 (U3) | Completado |
| E5.1 | VPN | `lessonLabs_E3.ts` (`lesson-e5-1`), `content/E/E5.1/lesson.json` | Completo | `content/E/E5.1/`, `src/data/lessonLabs_E3.ts` | Fase 4 (U3) | Completado |
| E5.2 | SD-WAN | `lessonLabs_E3.ts` (`lesson-e5-2`), `content/E/E5.2/lesson.json` | Completo | `content/E/E5.2/`, `src/data/lessonLabs_E3.ts` | Fase 4 (U3) | Completado |
| E5.3 | VoIP | `content/E/E5.3/lesson.json` (actividad guiada G.711) | Completo | `content/E/E5.3/` | Fase 4 (U3) | Completado |
| E5.4 | QoS y QoE | `lessonLabs_E3.ts` (`lesson-e5-4`), `content/E/E5.4/lesson.json` | Completo | `content/E/E5.4/`, `src/data/lessonLabs_E3.ts` | Fase 4 (U3) | Completado |
| E5.5 | Nube | `content/E/E5.5/lesson.json` (actividad guiada IaaS/PaaS/SaaS) | Completo | `content/E/E5.5/` | Fase 4 (U3) | Completado |
| E5.6 | IoT | `content/E/E5.6/lesson.json` (actividad guiada LPWAN) | Completo | `content/E/E5.6/` | Fase 4 (U3) | Completado |

---

## A. Administración de redes de voz y datos (Fase 5 — 25 IDs)

| ID | Tema | Qué existe (verificado en el código) | Qué falta | Archivos a tocar | Fase | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A1.1 | Planificación | `content/A/A1.1/lesson.json` (actividad guiada plan IP) | Completo | `content/A/A1.1/` | Fase 5 (U1) | Completado |
| A1.2 | Organización | `lessonLabs_A1.ts` (`lesson-a1-2`), `content/A/A1.2/lesson.json` | Completo | `content/A/A1.2/`, `src/data/lessonLabs_A1.ts` | Fase 5 (U1) | Completado |
| A1.3 | Dirección | `content/A/A1.3/lesson.json` (actividad guiada escalamiento) | Completo | `content/A/A1.3/` | Fase 5 (U1) | Completado |
| A1.4 | Control | `lessonLabs_A1.ts` (`lesson-a1-4`), `content/A/A1.4/lesson.json` | Completo | `content/A/A1.4/`, `src/data/lessonLabs_A1.ts` | Fase 5 (U1) | Completado |
| A1.5 | Enfoques | `content/A/A1.5/lesson.json` (actividad guiada reactivo vs proactivo) | Completo | `content/A/A1.5/` | Fase 5 (U1) | Completado |
| A1.6 | Políticas | `lessonLabs_A1.ts` (`lesson-a1-6`), `content/A/A1.6/lesson.json` | Completo | `content/A/A1.6/`, `src/data/lessonLabs_A1.ts` | Fase 5 (U1) | Completado |
| A1.7 | Estrategias | `lessonLabs_A1.ts` (`lesson-a1-7`), `content/A/A1.7/lesson.json` | Completo | `content/A/A1.7/`, `src/data/lessonLabs_A1.ts` | Fase 5 (U1) | Completado |
| A2.1 | Fallas | `lessonLabs_A1.ts` (`lesson-a2-1`), `content/A/A2.1/lesson.json` | Completo | `content/A/A2.1/`, `src/data/lessonLabs_A1.ts` | Fase 5 (U1) | Completado |
| A2.2 | Contabilidad | `content/A/A2.2/lesson.json` (actividad guiada reparto 100 %) | Completo | `content/A/A2.2/` | Fase 5 (U1) | Completado |
| A2.3 | Configuración | `lessonLabs_A1.ts` (`lesson-a2-3`), `content/A/A2.3/lesson.json` | Completo | `content/A/A2.3/`, `src/data/lessonLabs_A1.ts` | Fase 5 (U1) | Completado |
| A2.4 | Rendimiento | `content/A/A2.4/lesson.json` (actividad guiada MTBF/MTTR) | Completo | `content/A/A2.4/` | Fase 5 (U1) | Completado |
| A2.5 | Seguridad | `lessonLabs_A1.ts` (`lesson-a2-5`), `content/A/A2.5/lesson.json` | Completo | `content/A/A2.5/`, `src/data/lessonLabs_A1.ts` | Fase 5 (U1) | Completado |
| A3.1 | Elemento de red | `lessonLabs_A2.ts` (`lesson-a3-1`), `content/A/A3.1/lesson.json` | Completo | `content/A/A3.1/`, `src/data/lessonLabs_A2.ts` | Fase 5 (U2) | Completado |
| A3.2 | Gestión del elemento | `lessonLabs_A2.ts` (`lesson-a3-2`), `content/A/A3.2/lesson.json` | Completo | `content/A/A3.2/`, `src/data/lessonLabs_A2.ts` | Fase 5 (U2) | Completado |
| A3.3 | Gestión de la red | `lessonLabs_A2.ts` (`lesson-a3-3`), `content/A/A3.3/lesson.json` | Completo | `content/A/A3.3/`, `src/data/lessonLabs_A2.ts` | Fase 5 (U2) | Completado |
| A3.4 | Gestión del servicio | `lessonLabs_A2.ts` (`lesson-a3-4`), `content/A/A3.4/lesson.json` | Completo | `content/A/A3.4/`, `src/data/lessonLabs_A2.ts` | Fase 5 (U2) | Completado |
| A3.5 | Gestión del negocio | `content/A/A3.5/lesson.json` (actividad guiada costo caída) | Completo | `content/A/A3.5/` | Fase 5 (U2) | Completado |
| A4.1 | SNMP | `snmpEngine.ts`, `lessonLabs_A2.ts` (`lesson-a4-1`), `content/A/A4.1/lesson.json` | Completo | `content/A/A4.1/`, `src/engine/snmpEngine.ts` | Fase 5 (U2) | Completado |
| A4.2 | MIB | `snmpEngine.ts`, `lessonLabs_A2.ts` (`lesson-a4-2`), `content/A/A4.2/lesson.json` | Completo | `content/A/A4.2/`, `src/engine/snmpEngine.ts` | Fase 5 (U2) | Completado |
| A4.3 | Polling | `snmpEngine.ts`, `lessonLabs_A2.ts` (`lesson-a4-3`), `content/A/A4.3/lesson.json` | Completo | `content/A/A4.3/`, `src/engine/snmpEngine.ts` | Fase 5 (U2) | Completado |
| A4.4 | Interrupciones | `snmpEngine.ts`, `lessonLabs_A2.ts` (`lesson-a4-4`), `content/A/A4.4/lesson.json` | Completo | `content/A/A4.4/`, `src/engine/snmpEngine.ts` | Fase 5 (U2) | Completado |
| A4.5 | Almacenamiento | `content/A/A4.5/lesson.json` (actividad guiada 27.6 MB) | Completo | `content/A/A4.5/` | Fase 5 (U2) | Completado |
| A5.1 | Requisitos IoT | `content/A/A5.1/lesson.json` (actividad guiada perfiles IoT) | Completo | `content/A/A5.1/` | Fase 5 (U3) | Completado |
| A5.2 | Gestión IoT | `lessonLabs_A3.ts` (`lesson-a5-2`), `content/A/A5.2/lesson.json` | Completo | `content/A/A5.2/`, `src/data/lessonLabs_A3.ts` | Fase 5 (U3) | Completado |
| A5.3 | Proyecto IoT | `lessonLabs_A3.ts` (`lesson-a5-3`), `content/A/A5.3/lesson.json` | Completo | `content/A/A5.3/`, `src/data/lessonLabs_A3.ts` | Fase 5 (U3) | Completado |

---

## D. Seguridad de la información (Fase 6 — 34 IDs)

> Todos los ejercicios de seguridad operan exclusivamente en redes aisladas del laboratorio con enfoque defensivo.

| ID | Tema | Qué existe (verificado en el código) | Qué falta | Archivos a tocar | Fase | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| D1.1 | CIA | `content/D/D1.1/lesson.json` (actividad guiada CIA) | Completo | `content/D/D1.1/` | Fase 6 (U1) | Completado |
| D1.2 | Ciberseguridad y forense | `lessonLabs_D1.ts` (`lesson-d1-2`), `content/D/D1.2/lesson.json` | Completo | `content/D/D1.2/`, `src/data/lessonLabs_D1.ts` | Fase 6 (U1) | Completado |
| D1.3 | Delitos informáticos | `content/D/D1.3/lesson.json` (actividad guiada CPF 211 bis) | Completo | `content/D/D1.3/` | Fase 6 (U1) | Completado |
| D2.1 | Vulnerabilidades | `lessonLabs_D1.ts` (`lesson-d2-1`), `content/D/D2.1/lesson.json` | Completo | `content/D/D2.1/`, `src/data/lessonLabs_D1.ts` | Fase 6 (U1) | Completado |
| D2.2 | Amenazas | `content/D/D2.2/lesson.json` (actividad guiada STRIDE) | Completo | `content/D/D2.2/` | Fase 6 (U1) | Completado |
| D2.3 | Ataques | `lessonLabs_D1.ts` (`lesson-d2-3`), `content/D/D2.3/lesson.json` | Completo | `content/D/D2.3/`, `src/data/lessonLabs_D1.ts` | Fase 6 (U1) | Completado |
| D2.4 | Servicios de seguridad | `content/D/D2.4/lesson.json` (actividad guiada X.800) | Completo | `content/D/D2.4/` | Fase 6 (U1) | Completado |
| D2.5 | Mecanismos | `lessonLabs_D1.ts` (`lesson-d2-5`), `content/D/D2.5/lesson.json` | Completo | `content/D/D2.5/`, `src/data/lessonLabs_D1.ts` | Fase 6 (U1) | Completado |
| D3.1 | Políticas | `content/D/D3.1/lesson.json` (actividad guiada acceso remoto) | Completo | `content/D/D3.1/` | Fase 6 (U1) | Completado |
| D3.2 | Contratación informática | `content/D/D3.2/lesson.json` (actividad guiada contratos) | Completo | `content/D/D3.2/` | Fase 6 (U1) | Completado |
| D3.3 | Protección jurídica | `content/D/D3.3/lesson.json` (actividad guiada licencias/datos) | Completo | `content/D/D3.3/` | Fase 6 (U1) | Completado |
| D3.4 | ISO/IEC 27000 | `content/D/D3.4/lesson.json` (actividad guiada 27000/01/02) | Completo | `content/D/D3.4/` | Fase 6 (U1) | Completado |
| D3.5 | Riesgos | `content/D/D3.5/lesson.json` (actividad guiada SLE/ARO/ALE) | Completo | `content/D/D3.5/` | Fase 6 (U1) | Completado |
| D4.1 | Simétrica | `cryptoLabEngine.ts` (AES-GCM WebCrypto), `content/D/D4.1/lesson.json` | Completo | `content/D/D4.1/`, `src/engine/cryptoLabEngine.ts` | Fase 6 (U2) | Completado |
| D4.2 | Clave pública | `cryptoLabEngine.ts` (ECDSA WebCrypto), `content/D/D4.2/lesson.json` | Completo | `content/D/D4.2/`, `src/engine/cryptoLabEngine.ts` | Fase 6 (U2) | Completado |
| D4.3 | Autenticación | `content/D/D4.3/lesson.json` (actividad guiada MFA) | Completo | `content/D/D4.3/` | Fase 6 (U2) | Completado |
| D4.4 | Cuántica | `cryptoLabEngine.ts` (`simulateBb84`), `content/D/D4.4/lesson.json` | Completo | `content/D/D4.4/`, `src/engine/cryptoLabEngine.ts` | Fase 6 (U2) | Completado |
| D4.5.1 | X.509 | `cryptoLabEngine.ts` (`validateX509Chain`), `content/D/D4.5.1/lesson.json` | Completo | `content/D/D4.5.1/`, `src/engine/cryptoLabEngine.ts` | Fase 6 (U2) | Completado |
| D4.5.2 | PGP y S/MIME | `cryptoLabEngine.ts` (firma/verificación), `content/D/D4.5.2/lesson.json` | Completo | `content/D/D4.5.2/`, `src/engine/cryptoLabEngine.ts` | Fase 6 (U2) | Completado |
| D4.5.3 | Esteganografía | `cryptoLabEngine.ts` (LSB), `content/D/D4.5.3/lesson.json` | Completo | `content/D/D4.5.3/`, `src/engine/cryptoLabEngine.ts` | Fase 6 (U2) | Completado |
| D4.5.4 | Blockchain | `cryptoLabEngine.ts` (`buildBlockchain`/`verifyBlockchain`), `content/D/D4.5.4/lesson.json` | Completo | `content/D/D4.5.4/`, `src/engine/cryptoLabEngine.ts` | Fase 6 (U2) | Completado |
| D5.1.1 | Firewall UTM | `lessonLabs_D3.ts` (`lesson-d5-1-1`), `content/D/D5.1.1/lesson.json` | Completo | `content/D/D5.1.1/`, `src/data/lessonLabs_D3.ts` | Fase 6 (U3) | Completado |
| D5.1.2 | IDS/IPS | `securityDefenseEngine.ts` (`evaluateIdpsEvent`), `content/D/D5.1.2/lesson.json` | Completo | `content/D/D5.1.2/`, `src/engine/securityDefenseEngine.ts` | Fase 6 (U3) | Completado |
| D5.1.3 | Antivirus | `lessonLabs_D3.ts` (`lesson-d5-1-3`), `securityDefenseEngine.ts`, `content/D/D5.1.3/` | Completo | `content/D/D5.1.3/`, `src/data/lessonLabs_D3.ts` | Fase 6 (U3) | Completado |
| D5.1.4 | Filtrado de contenidos | `securityDefenseEngine.ts` (`checkWebFilterPolicy`), `content/D/D5.1.4/` | Completo | `content/D/D5.1.4/`, `src/engine/securityDefenseEngine.ts` | Fase 6 (U3) | Completado |
| D5.1.5 | Antispam | `securityDefenseEngine.ts` (`evaluateEmailAuth`), `content/D/D5.1.5/` | Completo | `content/D/D5.1.5/`, `src/engine/securityDefenseEngine.ts` | Fase 6 (U3) | Completado |
| D5.2.1 | MDM | `securityDefenseEngine.ts` (`evaluateMdmCompliance`), `content/D/D5.2.1/` | Completo | `content/D/D5.2.1/`, `src/engine/securityDefenseEngine.ts` | Fase 6 (U3) | Completado |
| D5.2.2 | MCM | `securityDefenseEngine.ts` (`canAccessDocument`), `content/D/D5.2.2/` | Completo | `content/D/D5.2.2/`, `src/engine/securityDefenseEngine.ts` | Fase 6 (U3) | Completado |
| D5.2.3 | MAM | `securityDefenseEngine.ts` (`selectiveWipeCorporateApp`), `content/D/D5.2.3/` | Completo | `content/D/D5.2.3/`, `src/engine/securityDefenseEngine.ts` | Fase 6 (U3) | Completado |
| D5.3 | SIEM | `securityDefenseEngine.ts` (`correlateFailedLogins`), `content/D/D5.3/` | Completo | `content/D/D5.3/`, `src/engine/securityDefenseEngine.ts` | Fase 6 (U3) | Completado |
| D6.1 | Virtualización | `content/D/D6.1/lesson.json` (actividad guiada contenedores) | Completo | `content/D/D6.1/` | Fase 6 (U3) | Completado |
| D6.2.1 | Hardening Windows | `content/D/D6.2.1/lesson.json` (actividad guiada Windows) | Completo | `content/D/D6.2.1/` | Fase 6 (U3) | Completado |
| D6.2.2 | Hardening Linux | `lessonLabs_D3.ts` (`lesson-d6-2-2`), `content/D/D6.2.2/lesson.json` | Completo | `content/D/D6.2.2/`, `src/data/lessonLabs_D3.ts` | Fase 6 (U3) | Completado |
| D6.2.3 | Android/iOS | `content/D/D6.2.3/lesson.json` (actividad guiada móvil) | Completo | `content/D/D6.2.3/` | Fase 6 (U3) | Completado |
