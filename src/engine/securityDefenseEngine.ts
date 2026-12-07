/**
 * Motor determinista de controles defensivos para laboratorios D5.x (redes aisladas).
 */

// D5.1.2 — IDS vs IPS
export function evaluateIdpsEvent(
  mode: 'ids' | 'ips',
  signatureMatched: boolean,
): { action: 'pass' | 'alert' | 'block'; alerted: boolean; blocked: boolean } {
  if (!signatureMatched) return { action: 'pass', alerted: false, blocked: false };
  if (mode === 'ids') return { action: 'alert', alerted: true, blocked: false };
  return { action: 'block', alerted: true, blocked: true };
}

// D5.1.3 — Antivirus y cuarentena de muestra ficticia inofensiva (tipo EICAR)
export function quarantineSample(
  sampleName: string,
  quarantinedFiles: string[],
): { quarantined: boolean; hostIsolated: boolean; files: string[] } {
  const updated = quarantinedFiles.includes(sampleName)
    ? quarantinedFiles
    : [...quarantinedFiles, sampleName];
  return { quarantined: true, hostIsolated: true, files: updated };
}

// D5.1.4 — Filtrado de contenidos web por rol
export function checkWebFilterPolicy(
  role: 'estudiante' | 'docente' | 'admin',
  category: 'educativo' | 'redes-sociales' | 'malware',
): { allowed: boolean; reason: string } {
  if (category === 'malware') {
    return { allowed: false, reason: 'Categoría maliciosa bloqueada para todos los roles.' };
  }
  if (role === 'estudiante' && category === 'redes-sociales') {
    return { allowed: false, reason: 'Redes sociales restringidas para rol estudiante en horario escolar.' };
  }
  return { allowed: true, reason: `Acceso permitido para rol ${role} en categoría ${category}.` };
}

// D5.1.5 — Evaluador Antispam SPF / DKIM / DMARC
export function evaluateEmailAuth(
  spf: 'pass' | 'fail',
  dkim: 'pass' | 'fail',
  dmarcPolicy: 'none' | 'quarantine' | 'reject',
): { disposition: 'deliver' | 'quarantine' | 'reject' } {
  if (spf === 'pass' || dkim === 'pass') return { disposition: 'deliver' };
  if (dmarcPolicy === 'reject') return { disposition: 'reject' };
  if (dmarcPolicy === 'quarantine') return { disposition: 'quarantine' };
  return { disposition: 'deliver' };
}

// D5.2.1 — MDM: Acceso condicionado por cumplimiento del móvil
export function evaluateMdmCompliance(device: {
  passcodeEnabled: boolean;
  diskEncrypted: boolean;
  osPatched: boolean;
  rootedOrJailbroken: boolean;
}): { compliant: boolean; networkAccess: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!device.passcodeEnabled) reasons.push('Falta PIN/bloqueo de pantalla');
  if (!device.diskEncrypted) reasons.push('Almacenamiento sin cifrar');
  if (!device.osPatched) reasons.push('Sistema sin parches vigentes');
  if (device.rootedOrJailbroken) reasons.push('Dispositivo rooteado/jailbreak');
  const compliant = reasons.length === 0;
  return { compliant, networkAccess: compliant, reasons };
}

// D5.2.2 — MCM: Restricción documental por rol
export function canAccessDocument(
  userRole: 'finanzas' | 'invitado' | 'ingenieria',
  docClassification: 'publico' | 'confidencial-finanzas' | 'tecnico',
): boolean {
  if (docClassification === 'publico') return true;
  if (docClassification === 'confidencial-finanzas') return userRole === 'finanzas';
  return userRole === 'ingenieria';
}

// D5.2.3 — MAM: Autorizar y retirar aplicación corporativa con borrado selectivo
export function selectiveWipeCorporateApp(
  apps: { id: string; corporate: boolean; data: string }[],
): { id: string; corporate: boolean; data: string }[] {
  // Retira únicamente aplicaciones/datos corporativos conservando datos personales intactos
  return apps.filter((a) => !a.corporate);
}

// D5.3 — SIEM: Correlación por umbral de fallos de inicio de sesión
export function correlateFailedLogins(
  events: { sourceIp: string; success: boolean; timestampSec: number }[],
  threshold = 5,
  windowSec = 60,
): { sourceIp: string; failures: number; alertTriggered: boolean }[] {
  const byIp = new Map<string, number[]>();
  for (const ev of events) {
    if (ev.success) continue;
    const list = byIp.get(ev.sourceIp) ?? [];
    list.push(ev.timestampSec);
    byIp.set(ev.sourceIp, list);
  }
  const results: { sourceIp: string; failures: number; alertTriggered: boolean }[] = [];
  for (const [sourceIp, times] of byIp.entries()) {
    const sorted = [...times].sort((a, b) => a - b);
    let maxInWindow = 0;
    for (let i = 0; i < sorted.length; i += 1) {
      let count = 0;
      for (let j = i; j < sorted.length && sorted[j] - sorted[i] <= windowSec; j += 1) {
        count += 1;
      }
      if (count > maxInWindow) maxInWindow = count;
    }
    results.push({ sourceIp, failures: maxInWindow, alertTriggered: maxInWindow >= threshold });
  }
  return results;
}
