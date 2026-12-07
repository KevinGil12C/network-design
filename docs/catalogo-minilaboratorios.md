# Catálogo de minilaboratorios para network-design

**Cómo usarlo:** cada fila es un minilaboratorio con su reto y su criterio de aprobación.

**Soporte** (estimado a partir de la descripción del proyecto, sin revisar el código):
- **S**: parece posible con las funciones actuales del simulador (puede requerir un evaluador nuevo).
- **N**: requiere simulación o funciones nuevas.
- **G**: actividad guiada (cálculo, análisis o entregable); requiere formulario, rúbrica o revisión docente.

---

## A. Administración de redes de voz y datos

| ID | Tema | Reto | Se aprueba si | Soporte |
|---|---|---|---|---|
| A1.1 | Planificación | Planear la red de una oficina de 40 usuarios y 10 teléfonos | Hay inventario, plan IP y crecimiento estimado | G |
| A1.2 | Organización | Separar voz, datos y administración en VLAN | Tres VLAN y puertos correctos | S |
| A1.3 | Dirección | Asignar responsables y escalamiento a tres incidentes | Cada incidente tiene responsable y plazo | G |
| A1.4 | Control | Localizar un enlace caído con ping y alertas | Se identifica el enlace y se restablece el ping | S |
| A1.5 | Enfoques | Comparar gestión reactiva y proactiva ante una saturación | La elección se justifica con métricas | G |
| A1.6 | Políticas | Permitir SSH solo desde la VLAN de administración | Administración entra; usuarios no | S |
| A1.7 | Estrategias | Diseñar redundancia entre tres switches | STP evita el bucle y hay conectividad al cortar un enlace | S |
| A2.1 | Fallas | Reparar una puerta de enlace y una máscara erróneas | Todos los ping exitosos | S |
| A2.2 | Contabilidad | Repartir el costo de un enlace según bytes por área | Porcentajes suman 100 | N |
| A2.3 | Configuración | Guardar línea base, cambiar y revertir | La configuración final coincide con la base | S |
| A2.4 | Rendimiento | Calcular disponibilidad con MTBF 720 h y MTTR 4 h | Resultado ≈ 99.45 % | G |
| A2.5 | Seguridad | Aislar invitados de los servidores | ACL bloquea servidores y permite Internet | S |
| A3.1 | Elemento de red | Identificar elementos gestionables de una topología | Inventario con rol y dirección de gestión | S |
| A3.2 | Gestión del elemento | Configurar nombre, IP y syslog de un router | Llegan eventos al servidor syslog | S |
| A3.3 | Gestión de la red | Correlacionar alarmas de varios equipos | Se señala la causa raíz | S |
| A3.4 | Gestión del servicio | Verificar un SLA de un servicio web | Reporte de disponibilidad y latencia contra el SLA | N |
| A3.5 | Gestión del negocio | Priorizar inversión según costo de caída | Decisión con cifras | G |
| A4.1 | SNMP | Habilitar agente y consultar desde un gestor | Responde con la comunidad correcta | N |
| A4.2 | MIB | Obtener sysName e ifOperStatus por OID | Valores correctos | N |
| A4.3 | Polling | Sondear cada 60 s y detectar una caída | La caída aparece en el siguiente sondeo | N |
| A4.4 | Interrupciones | Recibir un trap linkDown | Trap registrado con origen e interfaz | N |
| A4.5 | Almacenamiento | 100 interfaces, 4 contadores de 8 bytes, cada 300 s, 30 días | ≈ 27.6 MB sin sobrecarga | G |
| A5.1 | Requisitos IoT | Clasificar sensores por energía, alcance y latencia | Tecnología justificada para cada uno | G |
| A5.2 | Gestión IoT | Segmentar sensores y vigilar su estado | VLAN IoT aislada y alerta al desconectar | S |
| A5.3 | Proyecto IoT | Edificio con sensores, gateway, servidor y panel | Telemetría, falla detectada y reporte | N |

## B. Análisis y diseño de redes

| ID | Tema | Reto | Se aprueba si | Soporte |
|---|---|---|---|---|
| B1.1 | Top Down | Ordenar un caso desde el negocio hasta lo físico | Orden justificado | G |
| B1.1.1 | Arquitectura voz/datos | Conectar PC y teléfonos IP | Ambos obtienen IP en su VLAN | S |
| B1.1.2 | Requerimientos | Entrevista simulada a un cliente | Requisitos medibles | G |
| B1.1.3 | Diseño lógico | Plan VLSM de 192.168.10.0/24 para 100, 50, 25 y 2 hosts | /25, /26, /27 y /30 sin traslapes | S |
| B1.1.4 | Diseño físico | Montar equipos en rack | Sin traslapes y dentro de 42U | S |
| B1.1.5 | Pruebas y documentación | Ejecutar matriz de pruebas | Reporte con resultado de cada prueba | S |
| B1.1.6 | Implementación | Desplegar por fases con reversión | Snapshot antes de cada fase | S |
| B1.1.7 | Monitoreo | Detectar una falla provocada | Alerta identificada y atendida | S |
| B1.2.1 | Características | Evaluar redundancia, escalabilidad y seguridad | Puntos únicos de falla señalados | G |
| B1.2.2 | Acceso | Configurar puertos de acceso y troncal | VLAN correctas de extremo a extremo | S |
| B1.2.3 | Distribución | Enrutar entre VLAN y filtrar | Ping permitido y bloqueado según política | S |
| B1.2.4 | Núcleo | Núcleo con rutas redundantes | Converge al cortar un enlace | S |
| B1.2.5 | Soporte IoT | Añadir sensores sin afectar voz | Segmento separado y QoS de voz | S |
| B2.1 | Categorización | Clasificar requisitos: usuario, aplicación, dispositivo, red | Al menos 80 % bien clasificados | G |
| B2.2 | Evaluación | Priorizar con matriz de impacto y costo | Prioridades justificadas | G |
| B2.3 | Métricas | Medir latencia, pérdida, jitter y throughput | Comparación contra umbrales | N |
| B2.4 | Planificación | Cronograma con dependencias y ruta crítica | Ruta crítica correcta | G |
| B3.1.1 | Firewall perimetral | LAN, DMZ e Internet | Solo pasa el tráfico autorizado a la DMZ | S |
| B3.1.2 | Analizador de contenidos | Bloquear una categoría web | Sitio bloqueado y registrado | N |
| B3.1.3 | Políticas de servicios | Matriz de quién usa qué servicio | La red cumple la matriz | S |
| B3.1.4 | Correlacionador | Unir eventos de firewall y servidor | Un incidente con línea de tiempo | N |
| B3.2 | Red alambrada voz/datos | Sede con VLAN de voz, DHCP y QoS | Conectividad y prioridad de voz | S |
| B3.3 | Red inalámbrica voz/datos | AP con SSID corporativo e invitados | Invitados aislados | S |
| B3.3b | Pruebas y documentación | Probar y optimizar B3.2 y B3.3 | Reporte antes y después | S |
| B4.1 | Tecnologías LAN | Elegir switches por puertos, PoE y capacidad | Presupuesto PoE no excedido | N |
| B4.2 | Tecnologías WAN | Elegir enlace según ancho de banda, SLA y costo | Elección justificada | G |
| B4.3 | Diseño físico | Red completa con rack y cableado | Inventario coincide con el diseño lógico | S |
| B4.4 | Trayectorias ANSI/TIA | Ubicar cuartos y rutas en un plano | Enlace permanente de cobre ≤ 90 m, canal ≤ 100 m | N |
| B5.1 | Propuesta técnica | Lista de componentes y justificación | Cada requisito está cubierto | S |
| B5.2 | Propuesta económica | Cotizar equipos, instalación y soporte | Subtotales, impuestos y total correctos | N |
| B5.3 | Documentación final | Integrar planos, IP, pruebas y costos | Expediente completo | S |
| B5.4 | Criterios | Definir ponderaciones | Suman 100 % | G |
| B5.5 | Evaluación | Calificar tres propuestas | Puntaje ponderado correcto | G |
| B5.6 | Selección | Elegir y defender una | Coherente con la evaluación | G |

## C. Redes y protocolos

| ID | Tema | Reto | Se aprueba si | Soporte |
|---|---|---|---|---|
| C1.1 | Protocolos y sociedad | Rastrear qué protocolos usa abrir una página | Se identifican DNS, TCP y HTTP | S |
| C1.2 | OSI y TCP/IP | Ubicar cada cabecera de un paquete en su capa | Capas correctas | S |
| C1.3 | Topologías y tipos | Comparar estrella, anillo y malla ante una falla | Tabla de impacto | S |
| C2.1 | Ethernet | Observar ARP y aprendizaje de MAC | Se explica difusión y unidifusión | S |
| C2.2 | Wi-Fi | Asociar clientes a un AP | SSID y clave correctos, ping exitoso | S |
| C2.3 | Bluetooth | Emparejar dos dispositivos en una piconet | Roles identificados | N |
| C2.4a | Token Ring y FDDI | Seguir el testigo y cortar el anillo | Se explica la recuperación con doble anillo | N |
| C2.4b | HDLC y PPP | Levantar un enlace serial con CHAP | Autenticación correcta | N |
| C2.4c | VLAN | Dos VLAN sobre una troncal | Misma VLAN comunica; distinta no sin router | S |
| C3.1 | Capa física | Elegir módem, repetidor, hub o convertidor | Equipo correcto en cada escenario | S |
| C3.2 | Capa de enlace | Comparar hub y switch | Se observan los dominios de colisión | S |
| C3.3 | Capa de red | Conectar dos subredes con un router | Ping exitoso | S |
| C3.4 | Capas superiores | Filtrar con firewall y comparar códecs | Regla correcta y códec justificado | N |
| C4.1 | Subredes y agregación | Resumir 192.168.0.0/24 a 192.168.3.0/24 | 192.168.0.0/22 | S |
| C4.2a | ARP, DHCP, ICMP | Capturar la obtención de IP y un ping | Secuencia identificada | S |
| C4.2b | RARP y BOOTP | Compararlos con DHCP | Diferencias correctas | G |
| C4.2c | IGMP | Unir hosts a un grupo multicast | Solo los miembros reciben | N |
| C4.3a | RIP, OSPF, BGP | Enrutar entre tres sitios | Tablas completas y convergencia | S |
| C4.3b | IGRP y EIGRP | Comparar métricas y sucesor factible | Ruta correcta | N |
| C4.4 | IPv6 | Red dual-stack | Ping IPv4 e IPv6 | N |
| C4.5 | QoS | Priorizar voz sobre descargas | Voz sale primero bajo congestión | S |
| C5.1 | Puertos | Relacionar servicios y puertos | HTTP 80, HTTPS 443, DNS 53, SSH 22 | S |
| C5.2 | UDP, TCP, RTP | Comparar comportamiento con pérdida | TCP retransmite; UDP y RTP no por sí mismos | N |
| C5.3 | Sockets | Programar eco TCP y UDP en C o Python | Mensaje devuelto íntegro | G |
| C6.1 | DNS | Crear registros A, CNAME y MX | Resoluciones correctas | S |
| C6.2 | Telnet, SSH, VNC, RDP | Comparar acceso en claro y cifrado | Se elige SSH y se justifica | N |
| C6.3a | FTP y SFTP | Transferir un archivo | Archivo disponible en destino | S |
| C6.3b | FTPS y TFTP | Comparar seguridad y uso | Caso de uso correcto | N |
| C6.4 | SMTP, MIME, POP, IMAP | Enviar y leer correo con adjunto | Entrega correcta (MIME puede requerir ampliación) | N |
| C6.5 | HTTP y HTTPS | Publicar una página y comparar capturas | Responde por ambos | S |
| C6.6 | SIP y H.323 | Seguir el establecimiento de una llamada | Secuencia INVITE, 200 OK, ACK | N |
| C7.1 | IoT | Sensor que reporta a un servidor | Dato recibido | N |
| C7.2 | Internet móvil | Pasar de Wi-Fi a red celular | Se explica el cambio de IP | N |

## D. Seguridad de la información

Los ataques se practican solo dentro del simulador y con enfoque defensivo.

| ID | Tema | Reto | Se aprueba si | Soporte |
|---|---|---|---|---|
| D1.1 | CIA | Clasificar incidentes | Propiedad afectada correcta | G |
| D1.2 | Ciberseguridad y forense | Preservar un PCAP y registrar su hash | Cadena de custodia completa | N |
| D1.3 | Delitos informáticos | Analizar un caso (en México, CPF arts. 211 bis 1 a 7) | Tipo y vía de denuncia justificados | G |
| D2.1 | Vulnerabilidades | Auditar servicios expuestos | Hallazgos con severidad | S |
| D2.2 | Amenazas | Modelar amenazas de una sede | Activo, amenaza e impacto | G |
| D2.3 | Ataques | Reconocer un escaneo simulado en registros | Origen y puertos identificados | N |
| D2.4 | Servicios de seguridad | Asignar autenticación, integridad, no repudio | Correspondencia correcta | G |
| D2.5 | Mecanismos | Implementar ACL y comprobarla | Cumple la política | S |
| D3.1 | Políticas | Redactar política de acceso remoto | Alcance, roles y sanciones | G |
| D3.2 | Contratación informática | Revisar un contrato ficticio | Cláusulas faltantes detectadas | G |
| D3.3 | Protección jurídica | Identificar derechos sobre software y datos | Caso justificado | G |
| D3.4 | ISO/IEC 27000 | Distinguir 27000, 27001 y 27002 | Uso correcto de cada una | G |
| D3.5 | Riesgos | SLE 20,000 y ARO 0.5 | ALE = 10,000 | G |
| D4.1 | Simétrica | Cifrar con AES-GCM y alterar un byte | La alteración se rechaza | N |
| D4.2 | Clave pública | Cifrar y firmar | Se usa la clave correcta en cada paso | N |
| D4.3 | Autenticación | Comparar contraseña y MFA | Factores bien clasificados | G |
| D4.4 | Cuántica | Simular BB84 | Se detecta al espía por errores | N |
| D4.5.1 | X.509 | Validar una cadena de certificados | Se rechaza uno vencido | N |
| D4.5.2 | PGP y S/MIME | Firmar un correo | La firma verifica | N |
| D4.5.3 | Esteganografía | Ocultar texto en los bits menos significativos | Texto recuperado | N |
| D4.5.4 | Blockchain | Alterar un bloque | La cadena se invalida | N |
| D5.1.1 | Firewall UTM | Reglas con denegación por defecto | Solo pasa lo autorizado | S |
| D5.1.2 | IDS/IPS | Comparar alertar y bloquear | Comportamiento correcto | N |
| D5.1.3 | Antivirus | Poner en cuarentena una muestra ficticia inofensiva | Equipo aislado | N |
| D5.1.4 | Filtrado de contenidos | Política web por rol | Accesos correctos | N |
| D5.1.5 | Antispam | Clasificar correos con SPF, DKIM y DMARC | Decisiones justificadas | N |
| D5.2.1 | MDM | Negar acceso a un móvil que no cumple | Acceso condicionado | N |
| D5.2.2 | MCM | Restringir documentos por rol | Solo lee quien debe | N |
| D5.2.3 | MAM | Autorizar y retirar una app | Borrado selectivo | N |
| D5.3 | SIEM | Correlacionar fallos de inicio de sesión | Alerta al superar el umbral | N |
| D6.1 | Virtualización | Aislar cargas y revisar privilegios de contenedores | Riesgos señalados | G |
| D6.2.1 | Hardening Windows | Lista de cierre de servicios y cuentas | Controles verificados | G |
| D6.2.2 | Hardening Linux | Desactivar servicios y asegurar SSH | Solo puertos necesarios | N |
| D6.2.3 | Android/iOS | Revisar bloqueo, cifrado, permisos y parches | Lista completa | G |

## E. Redes de área amplia

| ID | Tema | Reto | Se aprueba si | Soporte |
|---|---|---|---|---|
| E1.1 | Modelos y topologías | Comparar hub-and-spoke y malla | Costo y redundancia correctos | S |
| E1.2 | Segmentación | Subredes para tres sucursales | Sin traslapes | S |
| E1.3 | Conmutación L2 | Resolver un bucle | STP converge | S |
| E1.4 | Enrutamiento | Conectar sucursales con OSPF | Ping entre todas | S |
| E1.5 | Tecnologías heredadas | Relacionar tecnología y reemplazo | Correspondencia justificada | G |
| E2.1 | ADSL | Analizar efecto de la distancia | Asimetría explicada | N |
| E2.2 | Cable módem | Compartir capacidad entre abonados | Cálculo por usuario | G |
| E2.3 | FTTH | Presupuesto óptico PON con divisor | Margen positivo | N |
| E2.4 | Internet dedicado | Comparar SLA y banda ancha | Elección justificada | G |
| E3.1 | Circuitos y paquetes | Comparar retardo y uso del canal | Diferencias correctas | N |
| E3.2 | Frame Relay | Mapear DLCI | Circuitos virtuales correctos | N |
| E3.3 | ATM | Calcular celdas para 1500 B con AAL5 | 32 celdas | G |
| E3.4 | MPLS | Seguir etiquetas por una LSP | Push, swap y pop correctos | N |
| E3.5 | PDH E/T | Comparar E1 y T1 | 2.048 y 1.544 Mbps | G |
| E3.6 | SONET/SDH | Equivalencia de STM-1 | OC-3, 155.52 Mbps | G |
| E3.7 | DWDM | Capacidad de 40 canales de 10 Gbps | 400 Gbps | G |
| E4.1 | Espectro | Longitud de onda a 2.4 GHz | ≈ 12.5 cm | G |
| E4.2 | Wi-Fi | Planear canales de tres AP en 2.4 GHz | Canales 1, 6 y 11 | S |
| E4.3 | Microondas y satélite | FSPL a 5.8 GHz y 10 km; retardo GEO | ≈ 127.7 dB; ida ≥ 239 ms | G |
| E4.4 | WiMAX | Comparar con Wi-Fi y celular | Alcance y uso justificados | G |
| E4.5 | Redes celulares | Reutilización de frecuencias y traspaso | Sin interferencia cocanal vecina | N |
| E5.1 | VPN | Unir dos sedes | Tráfico cifrado en tránsito | N |
| E5.2 | SD-WAN | Elegir enlace según aplicación | Voz cambia de ruta al degradarse | N |
| E5.3 | VoIP | G.711, paquetes de 20 ms sobre Ethernet | ≈ 87.2 kbps por sentido | G |
| E5.4 | QoS y QoE | Relacionar jitter y pérdida con la experiencia | Diagnóstico correcto | N |
| E5.5 | Nube | Clasificar IaaS, PaaS y SaaS | Responsabilidades correctas | G |
| E5.6 | IoT | Elegir acceso WAN para sensores remotos | Energía, alcance y datos justificados | G |

---

## Notas sobre los temarios

- En diseño de redes, la unidad 3 repite el número 3.3; aquí el segundo es **B3.3b**.
- ISO/IEC 27000:2018 es el panorama y vocabulario; los requisitos del SGSI están en ISO/IEC 27001. Conviene confirmar la edición vigente de cada norma.

## Orden sugerido de implementación

1. Evaluadores para los laboratorios **S**.
2. Formulario con respuestas y rúbricas para los **G**.
3. Funciones **N** por módulos: SNMP, IPv6, WAN, criptografía, VoIP e IoT.
