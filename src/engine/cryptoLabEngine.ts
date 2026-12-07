/**
 * Motor criptográfico y de simulación de seguridad para laboratorios D4.x.
 * Usa Web Crypto API real (AES-GCM, ECDSA, SHA-256) y simulaciones deterministas
 * para BB84, validación X.509, esteganografía LSB y cadena de bloques.
 */

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ==========================================================================
// D4.1 — Criptografía simétrica AES-256-GCM (WebCrypto real)
// ==========================================================================
export interface AesGcmPayload {
  iv: Uint8Array;
  ciphertext: Uint8Array;
}

export async function encryptAesGcm(
  keyBytes: Uint8Array,
  plaintext: string,
): Promise<AesGcmPayload> {
  const keyBuf = keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength) as ArrayBuffer;
  const key = await globalThis.crypto.subtle.importKey('raw', keyBuf, 'AES-GCM', false, ['encrypt']);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ct = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return { iv, ciphertext: new Uint8Array(ct) };
}

export async function decryptAesGcm(
  keyBytes: Uint8Array,
  payload: AesGcmPayload,
): Promise<{ ok: boolean; plaintext?: string; error?: string }> {
  try {
    const keyBuf = keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength) as ArrayBuffer;
    const key = await globalThis.crypto.subtle.importKey('raw', keyBuf, 'AES-GCM', false, ['decrypt']);
    const ivBuf = payload.iv.buffer.slice(payload.iv.byteOffset, payload.iv.byteOffset + payload.iv.byteLength) as ArrayBuffer;
    const ctBuf = payload.ciphertext.buffer.slice(
      payload.ciphertext.byteOffset,
      payload.ciphertext.byteOffset + payload.ciphertext.byteLength,
    ) as ArrayBuffer;
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(ivBuf) },
      key,
      ctBuf,
    );
    return { ok: true, plaintext: new TextDecoder().decode(plainBuf) };
  } catch {
    return { ok: false, error: 'Etiqueta de autenticación GCM inválida: el texto cifrado fue alterado.' };
  }
}

// ==========================================================================
// D4.2 / D4.5.2 — Firma digital asimétrica ECDSA P-256 (WebCrypto real)
// ==========================================================================
export async function generateSigningKeyPair(): Promise<CryptoKeyPair> {
  return globalThis.crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );
}

export async function signMessage(privateKey: CryptoKey, message: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(message);
  const sig = await globalThis.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, data);
  return new Uint8Array(sig);
}

export async function verifyMessage(
  publicKey: CryptoKey,
  message: string,
  signature: Uint8Array,
): Promise<boolean> {
  const data = new TextEncoder().encode(message);
  const sigBuf = signature.buffer.slice(signature.byteOffset, signature.byteOffset + signature.byteLength) as ArrayBuffer;
  return globalThis.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, sigBuf, data);
}

// ==========================================================================
// D4.4 — Simulación didáctica BB84 (Distribución cuántica de claves)
// ==========================================================================
export interface Bb84Result {
  totalPhotons: number;
  siftedLength: number;
  errorsDetected: number;
  qberPercent: number;
  eavesdropperDetected: boolean;
}

export function simulateBb84(totalPhotons = 128, eavesdropperPresent = false, seed = 42): Bb84Result {
  let state = seed >>> 0;
  const nextBit = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return (state >>> 31) & 1;
  };

  let siftedLength = 0;
  let errorsDetected = 0;

  for (let i = 0; i < totalPhotons; i += 1) {
    const aliceBit = nextBit();
    const aliceBasis = nextBit(); // 0: rectilínea (+), 1: diagonal (x)
    const bobBasis = nextBit();

    let bobBit = aliceBit;
    if (eavesdropperPresent) {
      const eveBasis = nextBit();
      if (eveBasis !== aliceBasis) {
        const measuredByEve = nextBit();
        if (bobBasis === aliceBasis) {
          // Al retransmitir en la base de Eva, Bob tiene 50% de error cuando las bases coinciden
          bobBit = nextBit() === 0 ? measuredByEve : aliceBit ^ 1;
        }
      }
    } else if (bobBasis !== aliceBasis) {
      bobBit = nextBit();
    }

    if (aliceBasis === bobBasis) {
      siftedLength += 1;
      if (bobBit !== aliceBit) errorsDetected += 1;
    }
  }

  const qberPercent = siftedLength > 0 ? Number(((errorsDetected / siftedLength) * 100).toFixed(2)) : 0;
  return {
    totalPhotons,
    siftedLength,
    errorsDetected,
    qberPercent,
    eavesdropperDetected: qberPercent > 11,
  };
}

// ==========================================================================
// D4.5.1 — Validación de cadena X.509 simplificada
// ==========================================================================
export interface X509Cert {
  subject: string;
  issuer: string;
  notBefore: string; // ISO YYYY-MM-DD
  notAfter: string;  // ISO YYYY-MM-DD
  isCa?: boolean;
}

export function validateX509Chain(
  chain: X509Cert[], // [leaf, intermediate?, root]
  referenceDateIso: string,
): { valid: boolean; reason: string } {
  if (chain.length === 0) return { valid: false, reason: 'Cadena de certificados vacía.' };
  const refMs = Date.parse(referenceDateIso);
  if (Number.isNaN(refMs)) return { valid: false, reason: 'Fecha de referencia inválida.' };

  for (let i = 0; i < chain.length; i += 1) {
    const cert = chain[i];
    const fromMs = Date.parse(cert.notBefore);
    const toMs = Date.parse(cert.notAfter);
    if (refMs < fromMs) {
      return { valid: false, reason: `Certificado '${cert.subject}' aún no es válido (notBefore: ${cert.notBefore}).` };
    }
    if (refMs > toMs) {
      return { valid: false, reason: `Certificado '${cert.subject}' vencido (notAfter: ${cert.notAfter}).` };
    }
    if (i < chain.length - 1) {
      const parent = chain[i + 1];
      if (cert.issuer !== parent.subject) {
        return { valid: false, reason: `Emisor '${cert.issuer}' no coincide con '${parent.subject}'.` };
      }
      if (parent.isCa === false) {
        return { valid: false, reason: `El certificado '${parent.subject}' no es una Autoridad Certificadora (CA).` };
      }
    }
  }

  return { valid: true, reason: 'Cadena X.509 íntegra y vigente.' };
}

// ==========================================================================
// D4.5.3 — Esteganografía LSB en arreglo de bytes de imagen
// ==========================================================================
export function embedLsbText(pixels: Uint8Array, secretText: string): Uint8Array {
  const bytes = new TextEncoder().encode(secretText);
  const totalBits = (bytes.length + 1) * 8; // +1 byte terminador NUL (0x00)
  if (pixels.length < totalBits) {
    throw new Error('Contenedor de píxeles insuficiente para ocultar el mensaje.');
  }
  const out = new Uint8Array(pixels);
  const full = new Uint8Array(bytes.length + 1);
  full.set(bytes, 0);
  full[bytes.length] = 0;

  let bitIdx = 0;
  for (const byte of full) {
    for (let b = 7; b >= 0; b -= 1) {
      const bit = (byte >> b) & 1;
      out[bitIdx] = (out[bitIdx] & 0xfe) | bit;
      bitIdx += 1;
    }
  }
  return out;
}

export function extractLsbText(pixels: Uint8Array): string {
  const outBytes: number[] = [];
  for (let i = 0; i + 7 < pixels.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) {
      val = (val << 1) | (pixels[i + b] & 1);
    }
    if (val === 0) break;
    outBytes.push(val);
  }
  return new TextDecoder().decode(new Uint8Array(outBytes));
}

// ==========================================================================
// D4.5.4 — Cadena de bloques (Blockchain) con hash SHA-256
// ==========================================================================
export interface BlockRecord {
  index: number;
  data: string;
  previousHash: string;
  hash: string;
}

export async function buildBlockchain(entries: string[]): Promise<BlockRecord[]> {
  const chain: BlockRecord[] = [];
  let prev = '0'.repeat(64);
  for (let i = 0; i < entries.length; i += 1) {
    const hash = await sha256Hex(`${i}|${prev}|${entries[i]}`);
    chain.push({ index: i, data: entries[i], previousHash: prev, hash });
    prev = hash;
  }
  return chain;
}

export async function verifyBlockchain(chain: BlockRecord[]): Promise<{ valid: boolean; brokenAtIndex?: number }> {
  for (let i = 0; i < chain.length; i += 1) {
    const block = chain[i];
    const expectedPrev = i === 0 ? '0'.repeat(64) : chain[i - 1].hash;
    if (block.previousHash !== expectedPrev) {
      return { valid: false, brokenAtIndex: i };
    }
    const expectedHash = await sha256Hex(`${block.index}|${block.previousHash}|${block.data}`);
    if (block.hash !== expectedHash) {
      return { valid: false, brokenAtIndex: i };
    }
  }
  return { valid: true };
}
