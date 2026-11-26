import type { CSSProperties } from 'react';
import type { DeviceType } from '../types/network';

function Svg({
  size,
  className,
  style,
  children,
}: {
  size: number;
  className?: string;
  style?: CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function DeviceIcon({
  type,
  size = 20,
  className,
  style,
}: {
  type: DeviceType;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  switch (type) {
    /* Router clásico cilíndrico (estilo Cisco / diagrama técnico) con 4 flechas de enrutamiento */
    case 'router':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Cuerpo cilíndrico */}
          <path
            d="M4 12.5V21.5C4 24.54 9.37 27 16 27C22.63 27 28 24.54 28 21.5V12.5"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Cara superior elíptica */}
          <ellipse
            cx="16"
            cy="12.5"
            rx="12"
            ry="5.5"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* 4 flechas cruzadas de enrutamiento */}
          <path
            d="M11 10.2L14.2 11.7M14.2 11.7L13.5 9.8M14.2 11.7L12.1 12.2"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M21 14.8L17.8 13.3M17.8 13.3L18.5 15.2M17.8 13.3L19.9 12.8"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17.8 11.7L21 10.2M21 10.2L19 10.0M21 10.2L20.2 11.9"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14.2 13.3L11 14.8M11 14.8L13 15.0M11 14.8L11.8 13.1"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* LEDs frontales */}
          <circle cx="10.5" cy="21.5" r="1" fill="#22c55e" />
          <circle cx="14" cy="22.3" r="1" fill="currentColor" fillOpacity="0.6" />
        </Svg>
      );

    /* Switch Capa 2: chasis 1U con flechas bidireccionales y puertos RJ45 frontales */
    case 'switch-l2':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Tapa superior perspectiva */}
          <path
            d="M6 9H26L29 14H3L6 9Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Panel frontal */}
          <rect
            x="3"
            y="14"
            width="26"
            height="10"
            rx="1.5"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          {/* Flechas bidireccionales en la tapa */}
          <path
            d="M10 11H22M22 11L20 9.8M22 11L20 12.2"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Puertos RJ45 frontales */}
          <rect x="6" y="17.5" width="2.4" height="3" rx="0.4" fill="currentColor" fillOpacity="0.7" />
          <rect x="9.6" y="17.5" width="2.4" height="3" rx="0.4" fill="currentColor" fillOpacity="0.7" />
          <rect x="13.2" y="17.5" width="2.4" height="3" rx="0.4" fill="currentColor" fillOpacity="0.7" />
          <rect x="16.8" y="17.5" width="2.4" height="3" rx="0.4" fill="currentColor" fillOpacity="0.7" />
          <rect x="20.4" y="17.5" width="2.4" height="3" rx="0.4" fill="currentColor" fillOpacity="0.7" />
          {/* SFP + LED */}
          <rect x="24.5" y="17.5" width="2" height="3" rx="0.4" stroke="currentColor" strokeWidth="1" />
          <circle cx="7.2" cy="15.8" r="0.7" fill="#22c55e" />
          <circle cx="10.8" cy="15.8" r="0.7" fill="#22c55e" />
        </Svg>
      );

    /* Switch Capa 3: multicapa con núcleo de enrutamiento L3 + puertos */
    case 'switch-l3':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="5"
            width="24"
            height="22"
            rx="2.5"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Núcleo de enrutamiento L3 */}
          <circle cx="16" cy="13.5" r="4.2" stroke="currentColor" strokeWidth="1.4" fill="currentColor" fillOpacity="0.15" />
          <path
            d="M16 6.8V9.3M16 17.7V20.2M9.3 13.5H11.8M20.2 13.5H22.7"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {/* Puertos inferiores */}
          <rect x="7" y="22.5" width="2.5" height="2.2" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          <rect x="11" y="22.5" width="2.5" height="2.2" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          <rect x="15" y="22.5" width="2.5" height="2.2" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          <rect x="19" y="22.5" width="2.5" height="2.2" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          <circle cx="24.2" cy="23.6" r="1" fill="#3b82f6" />
        </Svg>
      );

    /* Switch PoE: chasis 1U con puertos + indicador rayo PoE */
    case 'switch-poe':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="3"
            y="10"
            width="26"
            height="13"
            rx="2"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Puertos RJ45 */}
          <rect x="6" y="15.5" width="2.5" height="3.2" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          <rect x="9.8" y="15.5" width="2.5" height="3.2" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          <rect x="13.6" y="15.5" width="2.5" height="3.2" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          <rect x="17.4" y="15.5" width="2.5" height="3.2" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          {/* Rayo PoE */}
          <path
            d="M24.2 12.2L21.8 16.5H24L22.8 20.5L26 15.8H23.8L24.2 12.2Z"
            fill="#eab308"
          />
          <circle cx="7.2" cy="13" r="0.8" fill="#22c55e" />
          <circle cx="11" cy="13" r="0.8" fill="#eab308" />
        </Svg>
      );

    /* Firewall: muro de ladrillos técnico con escudo de seguridad */
    case 'firewall':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="6"
            width="24"
            height="20"
            rx="2"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Líneas de ladrillos */}
          <path
            d="M4 12.5H28M4 19H28M12 6V12.5M20 6V12.5M8 12.5V19M16 12.5V19M24 12.5V19M12 19V26M20 19V26"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeOpacity="0.75"
          />
          {/* Emblema escudo */}
          <path
            d="M23.5 16L28.5 18V22.2C28.5 25 26.3 27.3 23.5 28.2C20.7 27.3 18.5 25 18.5 22.2V18L23.5 16Z"
            fill="#181b20"
            stroke="#ef4444"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M23.5 19.5V24.5M21.5 22H25.5" stroke="#ef4444" strokeWidth="1.3" strokeLinecap="round" />
        </Svg>
      );

    /* PC de escritorio: monitor + torre CPU */
    case 'pc':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Monitor */}
          <rect
            x="3"
            y="6"
            width="17"
            height="13"
            rx="1.6"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <rect x="5" y="8" width="13" height="9" rx="0.6" fill="currentColor" fillOpacity="0.1" />
          {/* Base monitor */}
          <path d="M11.5 19V23M8 23H15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          {/* Torre CPU */}
          <rect
            x="22"
            y="7"
            width="7"
            height="17"
            rx="1.2"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <line x1="24" y1="10.5" x2="27" y2="10.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="24" y1="13" x2="27" y2="13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="25.5" cy="20.5" r="1" fill="#22c55e" />
        </Svg>
      );

    /* Laptop profesional */
    case 'laptop':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="6"
            y="7"
            width="20"
            height="14"
            rx="1.6"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <rect x="8.2" y="9.2" width="15.6" height="9.6" rx="0.6" fill="currentColor" fillOpacity="0.1" />
          <path
            d="M3 21.5H29L27.2 25H4.8L3 21.5Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <line x1="13.5" y1="23.2" x2="18.5" y2="23.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </Svg>
      );

    /* Servidor Rack / Torre empresarial con bahías y LEDs */
    case 'server':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Unidad 1 */}
          <rect
            x="4"
            y="5"
            width="24"
            height="6.5"
            rx="1.2"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          {/* Unidad 2 */}
          <rect
            x="4"
            y="13"
            width="24"
            height="6.5"
            rx="1.2"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          {/* Unidad 3 */}
          <rect
            x="4"
            y="21"
            width="24"
            height="6.5"
            rx="1.2"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          {/* Bahías y LEDs */}
          <line x1="7" y1="8.2" x2="17" y2="8.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="7" y1="16.2" x2="17" y2="16.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="7" y1="24.2" x2="17" y2="24.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="24.5" cy="8.2" r="1" fill="#22c55e" />
          <circle cx="21.5" cy="8.2" r="0.9" fill="#3b82f6" />
          <circle cx="24.5" cy="16.2" r="1" fill="#22c55e" />
          <circle cx="24.5" cy="24.2" r="1" fill="#22c55e" />
        </Svg>
      );

    /* Access Point empresarial Wi-Fi / Omada EAP */
    case 'access-point':
    case 'omada-eap':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Ondas RF superiores */}
          <path d="M10.5 11.5C13.5 8.8 18.5 8.8 21.5 11.5" stroke={type === 'omada-eap' ? '#3b82f6' : 'currentColor'} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M7 8.5C12 4.3 20 4.3 25 8.5" stroke={type === 'omada-eap' ? '#3b82f6' : 'currentColor'} strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.65" />
          {/* Chasis AP */}
          <rect
            x="5"
            y="16"
            width="22"
            height="9"
            rx="4"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle cx="16" cy="20.5" r="1.5" fill="#3b82f6" />
          <circle cx="10" cy="20.5" r="1" fill="#22c55e" />
          <circle cx="22" cy="20.5" r="1" fill="currentColor" fillOpacity="0.6" />
        </Svg>
      );

    /* Impresora de red láser */
    case 'printer':
      return (
        <Svg size={size} className={className} style={style}>
          <path d="M9 11V5.5H23V11" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <rect
            x="4"
            y="11"
            width="24"
            height="11"
            rx="2"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <rect
            x="9"
            y="18.5"
            width="14"
            height="8"
            rx="1"
            fill="#181b20"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <line x1="11.5" y1="21.5" x2="20.5" y2="21.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="11.5" y1="24" x2="18" y2="24" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="24" cy="14.5" r="1" fill="#22c55e" />
        </Svg>
      );

    /* Teléfono VoIP de escritorio */
    case 'voip-phone':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="5"
            y="6"
            width="22"
            height="20"
            rx="2.5"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          {/* Auricular lateral */}
          <rect
            x="7.5"
            y="8.5"
            width="5"
            height="15"
            rx="2"
            fill="currentColor"
            fillOpacity="0.25"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          {/* Pantalla LCD */}
          <rect x="14.5" y="9" width="9.5" height="6" rx="1" fill="#3b82f6" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.2" />
          {/* Teclado numérico */}
          <circle cx="16.2" cy="18.2" r="0.9" fill="currentColor" />
          <circle cx="19.2" cy="18.2" r="0.9" fill="currentColor" />
          <circle cx="22.2" cy="18.2" r="0.9" fill="currentColor" />
          <circle cx="16.2" cy="21.5" r="0.9" fill="currentColor" />
          <circle cx="19.2" cy="21.5" r="0.9" fill="currentColor" />
          <circle cx="22.2" cy="21.5" r="0.9" fill="currentColor" />
        </Svg>
      );

    /* Nube WAN / Internet */
    case 'cloud':
      return (
        <Svg size={size} className={className} style={style}>
          <path
            d="M9.5 23.5H23.2C26.1 23.5 28.5 21.2 28.5 18.3C28.5 15.6 26.5 13.4 23.8 13.1C23.1 9.1 19.6 6 15.4 6C11 6 7.4 9.3 6.9 13.6C4.7 14.3 3.2 16.3 3.2 18.7C3.2 21.4 5.4 23.5 8.1 23.5H9.5Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </Svg>
      );

    /* Patch Panel 1U */
    case 'patch-panel':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="3"
            y="10"
            width="26"
            height="12"
            rx="1.5"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          {[6, 10, 14, 18, 22].map((x) => (
            <g key={x}>
              <rect x={x} y="12.5" width="2.4" height="2.6" rx="0.3" fill="currentColor" fillOpacity="0.75" />
              <rect x={x} y="16.9" width="2.4" height="2.6" rx="0.3" fill="currentColor" fillOpacity="0.75" />
            </g>
          ))}
        </Svg>
      );

    /* Roseta RJ45 */
    case 'wall-jack':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="6"
            y="6"
            width="20"
            height="20"
            rx="2"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M11 11.5H21V18H18.5V20.5H13.5V18H11V11.5Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <line x1="13.5" y1="12" x2="13.5" y2="14.2" stroke="#eab308" strokeWidth="1.1" />
          <line x1="16" y1="12" x2="16" y2="14.2" stroke="#eab308" strokeWidth="1.1" />
          <line x1="18.5" y1="12" x2="18.5" y2="14.2" stroke="#eab308" strokeWidth="1.1" />
        </Svg>
      );

    /* Módem / ONT Fibra ISP */
    case 'modem-ont':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Antena corta + cable fibra */}
          <line x1="23" y1="6" x2="23" y2="14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="23" cy="5.5" r="1.1" fill="currentColor" />
          {/* Chasis ONT horizontal */}
          <rect
            x="3"
            y="14"
            width="26"
            height="11"
            rx="2.5"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* LEDs PON / LOS / LAN / PWR */}
          <circle cx="8" cy="19.5" r="1.2" fill="#22c55e" />
          <circle cx="12" cy="19.5" r="1.2" fill="#22c55e" />
          <circle cx="16" cy="19.5" r="1.2" fill="#3b82f6" />
          <circle cx="20" cy="19.5" r="1.1" fill="currentColor" fillOpacity="0.5" />
          <rect x="23" y="18" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.1" />
        </Svg>
      );

    /* MikroTik RouterOS (estilo RB/CCR GNS3 con 5 puertos + SFP) */
    case 'mikrotik':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="3"
            y="9"
            width="26"
            height="14"
            rx="1.8"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Banda superior técnica */}
          <line x1="3" y1="13.5" x2="29" y2="13.5" stroke="currentColor" strokeWidth="1.1" strokeOpacity="0.5" />
          <circle cx="6.5" cy="11.2" r="0.9" fill="#3b82f6" />
          <circle cx="9.5" cy="11.2" r="0.9" fill="#22c55e" />
          {/* 5 puertos ether + 1 SFP */}
          {[5.5, 9, 12.5, 16, 19.5].map((x) => (
            <rect key={x} x={x} y="16.5" width="2.4" height="3.6" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          ))}
          <rect x="23.8" y="16.5" width="2.8" height="3.6" rx="0.4" stroke="#3b82f6" strokeWidth="1.2" />
        </Svg>
      );

    /* Balanceador Multi-WAN (ej. ER605) */
    case 'load-balancer':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="6"
            width="24"
            height="20"
            rx="2"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Doble entrada WAN hacia salida balanceada */}
          <path
            d="M8 11H13L16 16M8 21H13L16 16M16 16H24M24 16L21.5 13.5M24 16L21.5 18.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="11" r="1.3" fill="#22c55e" />
          <circle cx="8" cy="21" r="1.3" fill="#3b82f6" />
        </Svg>
      );

    /* Controladora TP-Link Omada OC200 / SDN */
    case 'omada-controller':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="5"
            y="6"
            width="22"
            height="20"
            rx="3.5"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Símbolo nube/anillo SDN central */}
          <circle cx="16" cy="14.5" r="4.5" stroke="#3b82f6" strokeWidth="1.6" />
          <circle cx="16" cy="14.5" r="1.5" fill="#3b82f6" />
          {/* LEDs inferiores */}
          <circle cx="11.5" cy="22.5" r="1" fill="#22c55e" />
          <circle cx="16" cy="22.5" r="1" fill="#3b82f6" />
          <circle cx="20.5" cy="22.5" r="1" fill="currentColor" fillOpacity="0.5" />
        </Svg>
      );

    /* NAS Storage 4 bahías verticales (Synology / QNAP) */
    case 'nas':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="5"
            width="24"
            height="22"
            rx="2"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* 4 bahías de discos verticales */}
          {[7, 11.5, 16, 20.5].map((x) => (
            <g key={x}>
              <rect
                x={x}
                y="8"
                width="3.2"
                height="15.5"
                rx="0.6"
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="1"
              />
              <circle cx={x + 1.6} cy="10.2" r="0.7" fill="#22c55e" />
            </g>
          ))}
          <circle cx="25.8" cy="23.5" r="1" fill="#3b82f6" />
        </Svg>
      );

    /* Servidor Web / Proxy */
    case 'server-web':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="5"
            width="24"
            height="13"
            rx="1.6"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <line x1="7" y1="9.5" x2="17" y2="9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="7" y1="13.5" x2="15" y2="13.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="24" cy="9.5" r="1" fill="#22c55e" />
          {/* Globo HTTP badge */}
          <circle cx="22.5" cy="22.5" r="5.5" fill="#181b20" stroke="#3b82f6" strokeWidth="1.5" />
          <ellipse cx="22.5" cy="22.5" rx="2.4" ry="5.5" stroke="#3b82f6" strokeWidth="1.1" />
          <line x1="17" y1="22.5" x2="28" y2="22.5" stroke="#3b82f6" strokeWidth="1.1" />
        </Svg>
      );

    /* Servidor de Bases de Datos SQL */
    case 'server-db':
      return (
        <Svg size={size} className={className} style={style}>
          <ellipse
            cx="16"
            cy="8.5"
            rx="10"
            ry="3.8"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="M6 8.5V23.5C6 25.6 10.48 27.3 16 27.3C21.52 27.3 26 25.6 26 23.5V8.5"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path d="M6 13.8C6 15.9 10.48 17.6 16 17.6C21.52 17.6 26 15.9 26 13.8" stroke="currentColor" strokeWidth="1.4" />
          <path d="M6 19C6 21.1 10.48 22.8 16 22.8C21.52 22.8 26 21.1 26 19" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="21.5" cy="11.5" r="1" fill="#22c55e" />
        </Svg>
      );

    /* Servidor de Correo */
    case 'server-mail':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="5"
            width="24"
            height="12"
            rx="1.6"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <line x1="7" y1="9" x2="17" y2="9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="24" cy="9" r="1" fill="#22c55e" />
          {/* Sobre de correo */}
          <rect
            x="11"
            y="16.5"
            width="17"
            height="11.5"
            rx="1.5"
            fill="#181b20"
            stroke="#eab308"
            strokeWidth="1.5"
          />
          <path d="M12 17.8L19.5 23L27 17.8" stroke="#eab308" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );

    /* Hipervisor Proxmox / ESXi (servidor + cubos VM) */
    case 'server-virt':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="3"
            y="5"
            width="26"
            height="22"
            rx="2"
            fill="currentColor"
            fillOpacity="0.13"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* 3 VMs virtuales dentro del host */}
          <rect x="6" y="8.5" width="8.5" height="6.5" rx="1" stroke="#3b82f6" strokeWidth="1.3" fill="#3b82f6" fillOpacity="0.15" />
          <rect x="17.5" y="8.5" width="8.5" height="6.5" rx="1" stroke="#22c55e" strokeWidth="1.3" fill="#22c55e" fillOpacity="0.15" />
          <rect x="6" y="17.5" width="20" height="6" rx="1" stroke="currentColor" strokeWidth="1.3" fill="currentColor" fillOpacity="0.12" />
          <circle cx="23" cy="20.5" r="1" fill="#22c55e" />
        </Svg>
      );

    /* Cámara IP PoE */
    case 'ip-camera':
      return (
        <Svg size={size} className={className} style={style}>
          <path
            d="M4 11L22 9L25 18L7 20L4 11Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M23.5 11.5L28.5 10.5V16.5L24.5 16" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M11 20V25H5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="9" cy="14" r="1.2" fill="#ef4444" />
        </Svg>
      );

    /* NVR Grabador CCTV */
    case 'nvr':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="3"
            y="10"
            width="26"
            height="12"
            rx="1.8"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle cx="8" cy="16" r="2.2" stroke="#ef4444" strokeWidth="1.4" />
          <circle cx="8" cy="16" r="0.8" fill="#ef4444" />
          <line x1="13" y1="14.5" x2="21" y2="14.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <line x1="13" y1="17.5" x2="19" y2="17.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="25" cy="16" r="1.1" fill="#22c55e" />
        </Svg>
      );

    /* UPS Rack 2U */
    case 'ups':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="6"
            width="24"
            height="20"
            rx="2"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Pantalla LCD carga batería */}
          <rect x="7" y="9" width="10" height="7" rx="1" fill="#eab308" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.2" />
          <path d="M12.5 10.3L10.5 12.8H12.2L11.5 14.8L13.8 12.2H12.1L12.5 10.3Z" fill="#eab308" />
          {/* Rejilla ventilación */}
          <line x1="20" y1="10" x2="25" y2="10" stroke="currentColor" strokeWidth="1.2" />
          <line x1="20" y1="13" x2="25" y2="13" stroke="currentColor" strokeWidth="1.2" />
          <line x1="20" y1="16" x2="25" y2="16" stroke="currentColor" strokeWidth="1.2" />
          {/* Indicador estado */}
          <circle cx="9" cy="22" r="1.2" fill="#22c55e" />
          <line x1="13" y1="22" x2="24" y2="22" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </Svg>
      );

    /* Conmutador Panasonic (PBX híbrido con puertos de extensiones) */
    case 'pbx-panasonic':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="3"
            y="6"
            width="26"
            height="20"
            rx="2"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <line x1="3" y1="13" x2="29" y2="13" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.6" />
          {/* Indicadores troncales y estado */}
          <circle cx="7" cy="9.5" r="1" fill="#22c55e" />
          <circle cx="10.5" cy="9.5" r="1" fill="#3b82f6" />
          <line x1="15" y1="9.5" x2="25" y2="9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          {/* Puertos de extensiones RJ11/RJ45 */}
          {[6, 10, 14, 18, 22].map((x) => (
            <rect key={x} x={x} y="17" width="2.6" height="4" rx="0.4" fill="currentColor" fillOpacity="0.75" />
          ))}
        </Svg>
      );

    /* Teléfono Análogo convencional */
    case 'analog-phone':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Auricular superior curvo */}
          <path
            d="M6 12C6 8.5 10.5 7 16 7C21.5 7 26 8.5 26 12V13.5H21.5V11.5C20 10.7 18 10.3 16 10.3C14 10.3 12 10.7 10.5 11.5V13.5H6V12Z"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Base del teléfono */}
          <path
            d="M7 15.5H25L27 25H5L7 15.5Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="13" cy="19.5" r="0.9" fill="currentColor" />
          <circle cx="16" cy="19.5" r="0.9" fill="currentColor" />
          <circle cx="19" cy="19.5" r="0.9" fill="currentColor" />
          <circle cx="13" cy="22.3" r="0.9" fill="currentColor" />
          <circle cx="16" cy="22.3" r="0.9" fill="currentColor" />
          <circle cx="19" cy="22.3" r="0.9" fill="currentColor" />
        </Svg>
      );

    /* Teléfono Digital Multilínea (Panasonic KX-DT con teclas BLF) */
    case 'digital-phone':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="5"
            width="24"
            height="22"
            rx="2"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          {/* Auricular izquierdo */}
          <rect x="6.5" y="7.5" width="4.5" height="17" rx="1.8" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.3" />
          {/* Pantalla LCD */}
          <rect x="13" y="7.5" width="12.5" height="5" rx="0.8" fill="#3b82f6" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.1" />
          {/* Teclas multilínea BLF con LEDs */}
          <circle cx="14.5" cy="15.5" r="0.9" fill="#22c55e" />
          <line x1="16.5" y1="15.5" x2="19.5" y2="15.5" stroke="currentColor" strokeWidth="1.1" />
          <circle cx="21.5" cy="15.5" r="0.9" fill="#eab308" />
          <line x1="23.3" y1="15.5" x2="25.5" y2="15.5" stroke="currentColor" strokeWidth="1.1" />
          <circle cx="14.5" cy="18.5" r="0.9" fill="#22c55e" />
          <line x1="16.5" y1="18.5" x2="19.5" y2="18.5" stroke="currentColor" strokeWidth="1.1" />
          <circle cx="21.5" cy="18.5" r="0.9" fill="#ef4444" />
          <line x1="23.3" y1="18.5" x2="25.5" y2="18.5" stroke="currentColor" strokeWidth="1.1" />
          {/* Teclado */}
          <line x1="14" y1="22.5" x2="24.5" y2="22.5" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2 2" />
        </Svg>
      );

    /* Repetidor / Extensor Wi-Fi */
    case 'wifi-repeater':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Antenas laterales */}
          <line x1="8" y1="6" x2="8" y2="14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="24" y1="6" x2="24" y2="14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          {/* Cuerpo enchufable */}
          <rect
            x="9"
            y="11"
            width="14"
            height="16"
            rx="2.5"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path d="M12.5 17C14.5 15.2 17.5 15.2 19.5 17" stroke="#3b82f6" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="16" cy="20" r="1.2" fill="#3b82f6" />
          <circle cx="16" cy="23.8" r="1" fill="#22c55e" />
        </Svg>
      );

    /* Antena Radioenlace PtP (Ubiquiti / MikroTik) */
    case 'ptp-antenna':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Plato parabólico */}
          <path
            d="M8 7C4.5 11.5 4.5 18.5 8 23L14 15L8 7Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Mástil */}
          <line x1="6" y1="20" x2="6" y2="27" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          {/* Haz direccional 5GHz */}
          <path d="M17 12C19.2 13.6 19.2 16.4 17 18" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M21 9.5C24.5 12.4 24.5 17.6 21 20.5" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.7" />
          <path d="M25 7.5C29 11.5 29 18.5 25 22.5" stroke="#3b82f6" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.45" />
        </Svg>
      );

    /* Smartphone / Equipo Wi-Fi */
    case 'smartphone':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="9"
            y="4"
            width="14"
            height="24"
            rx="2.5"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <rect x="11" y="7" width="10" height="16" rx="0.8" fill="currentColor" fillOpacity="0.1" />
          <path d="M13.5 14C14.8 12.7 17.2 12.7 18.5 14" stroke="#3b82f6" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="16" cy="16.2" r="0.9" fill="#3b82f6" />
          <line x1="14" y1="25.5" x2="18" y2="25.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </Svg>
      );

    /* Servidor de Licencias (KMS / CONTPAQi / Sentinel) */
    case 'license-server':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="5"
            width="24"
            height="13"
            rx="1.6"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <line x1="7" y1="9.5" x2="17" y2="9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="24" cy="9.5" r="1" fill="#22c55e" />
          {/* Llave de licencia */}
          <circle cx="16.5" cy="22.5" r="3.2" fill="#181b20" stroke="#eab308" strokeWidth="1.5" />
          <path d="M19.7 22.5H27.5M24.5 22.5V25M27 22.5V24.5" stroke="#eab308" strokeWidth="1.5" strokeLinecap="round" />
        </Svg>
      );

    /* NAS de Respaldo / Backup */
    case 'backup-nas':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="4"
            y="5"
            width="24"
            height="22"
            rx="2"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {[7, 11.5, 16].map((x) => (
            <rect key={x} x={x} y="8" width="3" height="14" rx="0.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1" />
          ))}
          {/* Flecha circular de respaldo */}
          <circle cx="23" cy="21" r="5" fill="#181b20" stroke="#22c55e" strokeWidth="1.4" />
          <path d="M21 21A2 2 0 1 1 23 23" stroke="#22c55e" strokeWidth="1.3" strokeLinecap="round" />
        </Svg>
      );

    /* Multifuncional de Red (MFP de piso) */
    case 'mfp-printer':
      return (
        <Svg size={size} className={className} style={style}>
          {/* Tapa escáner ADF */}
          <rect x="7" y="4" width="18" height="4.5" rx="1" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.4" />
          {/* Cuerpo copiadora */}
          <rect x="5" y="8.5" width="22" height="19" rx="1.6" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.5" />
          <line x1="5" y1="15.5" x2="27" y2="15.5" stroke="currentColor" strokeWidth="1.2" />
          <line x1="5" y1="21.5" x2="27" y2="21.5" stroke="currentColor" strokeWidth="1.2" />
          {/* Bandejas papel */}
          <line x1="13" y1="18.5" x2="19" y2="18.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="13" y1="24.5" x2="19" y2="24.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="23.5" cy="12" r="1" fill="#22c55e" />
        </Svg>
      );

    /* Cámara Domo PTZ 360° */
    case 'ptz-camera':
      return (
        <Svg size={size} className={className} style={style}>
          <rect x="6" y="6" width="20" height="4.5" rx="1.5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M8 10.5H24V16C24 20.42 20.42 24 16 24C11.58 24 8 20.42 8 16V10.5Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="16" cy="17" r="3.2" fill="#181b20" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="16" cy="17" r="1.2" fill="#ef4444" />
        </Svg>
      );

    /* Panel de Alarma IP / Intrusión */
    case 'alarm-panel':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="5"
            y="5"
            width="22"
            height="22"
            rx="2"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Sirena / baliza */}
          <path
            d="M11 16C11 13.2 13.2 11 16 11C18.8 11 21 13.2 21 16V18.5H11V16Z"
            fill="#ef4444"
            fillOpacity="0.28"
            stroke="#ef4444"
            strokeWidth="1.4"
          />
          <line x1="16" y1="7.5" x2="16" y2="9" stroke="#ef4444" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="9.5" y1="10" x2="11" y2="11" stroke="#ef4444" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="22.5" y1="10" x2="21" y2="11" stroke="#ef4444" strokeWidth="1.4" strokeLinecap="round" />
          {/* Zonas LED */}
          <circle cx="10.5" cy="22.5" r="1" fill="#22c55e" />
          <circle cx="14" cy="22.5" r="1" fill="#22c55e" />
          <circle cx="17.5" cy="22.5" r="1" fill="#eab308" />
          <circle cx="21" cy="22.5" r="1" fill="#ef4444" />
        </Svg>
      );

    /* Biométrico / Control de Acceso (ZKTeco) */
    case 'access-control':
      return (
        <Svg size={size} className={className} style={style}>
          <rect
            x="7"
            y="4"
            width="18"
            height="24"
            rx="2"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Pantalla */}
          <rect x="10" y="7" width="12" height="6.5" rx="0.8" fill="#3b82f6" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.2" />
          {/* Lector huella */}
          <ellipse cx="16" cy="20.5" rx="3.2" ry="4" fill="#22c55e" fillOpacity="0.18" stroke="#22c55e" strokeWidth="1.3" />
          <path d="M14.8 20.5C14.8 19.3 15.3 18.5 16 18.5C16.7 18.5 17.2 19.3 17.2 20.5" stroke="#22c55e" strokeWidth="1.1" strokeLinecap="round" />
        </Svg>
      );
  }
}
