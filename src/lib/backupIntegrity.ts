/**
 * Verifiable SHA-256 integrity sealing and validation for Zoovio JSON backups
 * and interoperability bundles. Uses the standard Web Crypto API so it works
 * identically in browsers, Capacitor WebViews, and Node.js 24+.
 */

export interface BackupIntegrityMetadata {
  algorithm: 'SHA-256';
  digest: string;
  canonicalBytes: number;
  sealedAtIso: string;
}

export type BackupIntegrityCheckResult =
  | {
      status: 'verified';
      expectedDigest: string;
      computedDigest: string;
      canonicalBytes: number;
    }
  | {
      status: 'tampered';
      expectedDigest: string;
      computedDigest: string;
      reason: string;
    }
  | {
      status: 'unsigned';
      reason: string;
    };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeForCanonicalJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeForCanonicalJson);
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const next = value[key];
      if (next !== undefined) {
        out[key] = normalizeForCanonicalJson(next);
      }
    }
    return out;
  }
  return value;
}

/**
 * Produces deterministic UTF-8 JSON excluding the top-level `backupIntegrity`
 * envelope so key ordering or pretty-printing changes do not invalidate hashes.
 */
export function canonicalizeBackupPayload(value: unknown): string {
  if (isPlainObject(value)) {
    const withoutSeal: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      if (key !== 'backupIntegrity') {
        withoutSeal[key] = value[key];
      }
    }
    return JSON.stringify(normalizeForCanonicalJson(withoutSeal));
  }
  return JSON.stringify(normalizeForCanonicalJson(value));
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function computeBackupSha256(
  value: unknown,
): Promise<{ algorithm: 'SHA-256'; digest: string; canonicalBytes: number }> {
  const canonical = canonicalizeBackupPayload(value);
  const bytes = new TextEncoder().encode(canonical);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return {
    algorithm: 'SHA-256',
    digest: toHex(hashBuffer),
    canonicalBytes: bytes.byteLength,
  };
}

export async function attachBackupIntegrity<T extends Record<string, unknown>>(
  bundle: T,
  now: Date = new Date(),
): Promise<T & { backupIntegrity: BackupIntegrityMetadata }> {
  const computed = await computeBackupSha256(bundle);
  return {
    ...bundle,
    backupIntegrity: {
      algorithm: computed.algorithm,
      digest: computed.digest,
      canonicalBytes: computed.canonicalBytes,
      sealedAtIso: now.toISOString(),
    },
  };
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyBackupIntegrity(
  parsed: unknown,
): Promise<BackupIntegrityCheckResult> {
  if (!isPlainObject(parsed)) {
    return {
      status: 'unsigned',
      reason: 'El archivo no contiene una estructura JSON con sello de integridad.',
    };
  }
  const seal = parsed.backupIntegrity;
  if (seal === undefined || seal === null) {
    return {
      status: 'unsigned',
      reason: 'Respaldo sin sello SHA-256 (exportación anterior o externa).',
    };
  }
  if (!isPlainObject(seal) || seal.algorithm !== 'SHA-256' || typeof seal.digest !== 'string' || !/^[a-f0-9]{64}$/i.test(seal.digest)) {
    return {
      status: 'tampered',
      expectedDigest: isPlainObject(seal) && typeof seal.digest === 'string' ? seal.digest : '',
      computedDigest: '',
      reason: 'El bloque de integridad SHA-256 está incompleto o tiene un formato inválido.',
    };
  }
  const expectedDigest = seal.digest.toLowerCase();
  const computed = await computeBackupSha256(parsed);
  if (!constantTimeHexEqual(expectedDigest, computed.digest)) {
    return {
      status: 'tampered',
      expectedDigest,
      computedDigest: computed.digest,
      reason: 'La huella SHA-256 no coincide: el respaldo fue modificado o está corrupto.',
    };
  }
  return {
    status: 'verified',
    expectedDigest,
    computedDigest: computed.digest,
    canonicalBytes: computed.canonicalBytes,
  };
}
