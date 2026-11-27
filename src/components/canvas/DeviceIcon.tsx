import type { CSSProperties } from 'react';
import type { DeviceType } from '../../types/network';
import { getDeviceMeta, isBuiltinDeviceType, pluginCapabilities } from '../../plugins/devicePlugins';
import { DeviceIcon as BuiltinDeviceIcon } from '../DeviceIcon';

function GenericDeviceIcon({
  size,
  className,
  style,
  type,
}: {
  size: number;
  className?: string;
  style?: CSSProperties;
  type: DeviceType;
}) {
  const meta = getDeviceMeta(type);
  const capabilities = pluginCapabilities(type);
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
      <rect
        x="4"
        y="7"
        width="24"
        height="18"
        rx="3"
        fill="currentColor"
        fillOpacity="0.12"
        stroke={meta.accent}
        strokeWidth="1.6"
      />
      <path
        d="M4 13H28M10 13V25M22 13V25"
        stroke={meta.accent}
        strokeWidth="1.2"
        strokeOpacity="0.7"
      />
      <circle cx="8" cy="10" r="1.1" fill="#22c55e" />
      {capabilities.terminal ? <circle cx="24" cy="10" r="1.1" fill={meta.accent} /> : null}
      <rect x="13" y="17" width="6" height="3" rx="1" fill="currentColor" fillOpacity="0.7" />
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
  if (isBuiltinDeviceType(type)) {
    return <BuiltinDeviceIcon type={type} size={size} className={className} style={style} />;
  }
  return <GenericDeviceIcon type={type} size={size} className={className} style={style} />;
}
