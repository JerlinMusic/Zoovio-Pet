import crypto from 'node:crypto';

export const CLINICAL_FILE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_CLINICAL_FILE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const EXTENSION_BY_MIME: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
};

const DANGEROUS_EXTENSIONS = new Set([
  '.svg',
  '.html',
  '.htm',
  '.xhtml',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.exe',
  '.dll',
  '.bat',
  '.cmd',
  '.ps1',
  '.sh',
  '.php',
  '.jsp',
  '.asp',
  '.aspx',
  '.xml',
]);

export interface ClinicalBinaryValidationResult {
  valid: boolean;
  shouldQuarantine: boolean;
  reasonCode?: string;
  reasonMessage?: string;
  detectedMime?: string;
  sanitizedFileName: string;
  checksumSha256: string;
  sizeBytes: number;
}

export function computeSha256Hex(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function sanitizeClinicalFileName(rawName: string): {
  safeName: string;
  hasTraversalOrDangerousChars: boolean;
  extension: string;
} {
  const trimmed = String(rawName || '').trim();
  const hasNullByte = trimmed.includes('\0');
  const hasPathSeparators = trimmed.includes('/') || trimmed.includes('\\');
  const hasDotDot = trimmed.includes('..');

  const baseName = trimmed.split(/[/\\]/).pop() || 'archivo';
  const normalized = baseName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .slice(0, 120);

  const safeName = normalized || 'documento_clinico';
  const lastDot = safeName.lastIndexOf('.');
  const extension = lastDot >= 0 ? safeName.slice(lastDot).toLowerCase() : '';

  return {
    safeName,
    hasTraversalOrDangerousChars: hasNullByte || hasPathSeparators || hasDotDot || trimmed.length === 0,
    extension,
  };
}

export function detectMagicMime(buffer: Buffer): string | undefined {
  if (buffer.length < 5) return undefined;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }
  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return undefined;
}

function containsDangerousHeaderOrPolyglot(buffer: Buffer, detectedMime?: string): string | null {
  // Check PE/MZ executable, ELF binary, shebang scripts, ZIP/OOXML disguised payloads
  if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
    return 'EXECUTABLE_MZ_HEADER';
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x7f &&
    buffer[1] === 0x45 &&
    buffer[2] === 0x4c &&
    buffer[3] === 0x46
  ) {
    return 'EXECUTABLE_ELF_HEADER';
  }
  if (buffer.length >= 2 && buffer[0] === 0x23 && buffer[1] === 0x21) {
    return 'SHELL_SCRIPT_HEADER';
  }

  // Scan printable prefix/snippet (up to first 256 KB & last 64 KB) for embedded HTML/SVG/JS polyglots or active PDF actions
  const headText = buffer.subarray(0, Math.min(buffer.length, 262_144)).toString('latin1');
  const tailText =
    buffer.length > 262_144
      ? buffer.subarray(Math.max(0, buffer.length - 65_536)).toString('latin1')
      : '';
  const sample = `${headText}\n${tailText}`;

  if (/<script\b|<svg\b|<!doctype\s+html|<html\b|javascript:|onerror\s*=|onload\s*=/i.test(sample)) {
    return 'EMBEDDED_ACTIVE_HTML_SVG_JS';
  }

  if (detectedMime === 'application/pdf') {
    const fullAscii = buffer.length <= 2_500_000 ? buffer.toString('latin1') : sample;
    if (/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia)\b/i.test(fullAscii)) {
      return 'PDF_ACTIVE_SCRIPT_OR_ACTION';
    }
  }

  return null;
}

export function validateClinicalFileBuffer(params: {
  buffer: Buffer;
  originalFileName: string;
  declaredMimeType?: string;
  maxBytes?: number;
}): ClinicalBinaryValidationResult {
  const maxBytes = params.maxBytes ?? CLINICAL_FILE_MAX_BYTES;
  const checksumSha256 = computeSha256Hex(params.buffer);
  const { safeName, hasTraversalOrDangerousChars, extension } = sanitizeClinicalFileName(
    params.originalFileName
  );
  const declaredMime = String(params.declaredMimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (!params.buffer || params.buffer.length === 0) {
    return {
      valid: false,
      shouldQuarantine: false,
      reasonCode: 'EMPTY_FILE',
      reasonMessage: 'El archivo está vacío o no contiene datos binarios.',
      sanitizedFileName: safeName,
      checksumSha256,
      sizeBytes: 0,
    };
  }

  if (params.buffer.length > maxBytes) {
    return {
      valid: false,
      shouldQuarantine: false,
      reasonCode: 'FILE_TOO_LARGE',
      reasonMessage: `El archivo (${(params.buffer.length / (1024 * 1024)).toFixed(2)} MB) supera el límite máximo de ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      sanitizedFileName: safeName,
      checksumSha256,
      sizeBytes: params.buffer.length,
    };
  }

  if (hasTraversalOrDangerousChars) {
    return {
      valid: false,
      shouldQuarantine: true,
      reasonCode: 'PATH_TRAVERSAL_FILENAME',
      reasonMessage: 'Nombre de archivo inválido o con secuencias de traversal prohibidas.',
      sanitizedFileName: safeName,
      checksumSha256,
      sizeBytes: params.buffer.length,
    };
  }

  if (extension && DANGEROUS_EXTENSIONS.has(extension)) {
    return {
      valid: false,
      shouldQuarantine: true,
      reasonCode: 'DANGEROUS_EXTENSION',
      reasonMessage: `Extensión de archivo no permitida (${extension}).`,
      sanitizedFileName: safeName,
      checksumSha256,
      sizeBytes: params.buffer.length,
    };
  }

  const detectedMime = detectMagicMime(params.buffer);
  const dangerFlag = containsDangerousHeaderOrPolyglot(params.buffer, detectedMime);
  if (dangerFlag) {
    return {
      valid: false,
      shouldQuarantine: true,
      reasonCode: dangerFlag,
      reasonMessage:
        'Contenido potencialmente peligroso o payload activo detectado; el archivo fue puesto en cuarentena.',
      detectedMime,
      sanitizedFileName: safeName,
      checksumSha256,
      sizeBytes: params.buffer.length,
    };
  }

  if (!detectedMime || !ALLOWED_CLINICAL_FILE_MIMES.has(detectedMime)) {
    return {
      valid: false,
      shouldQuarantine: true,
      reasonCode: 'MAGIC_BYTE_MISMATCH',
      reasonMessage:
        'La firma binaria (magic bytes) no corresponde a un archivo JPG, PNG, WEBP o PDF válido.',
      detectedMime,
      sanitizedFileName: safeName,
      checksumSha256,
      sizeBytes: params.buffer.length,
    };
  }

  if (declaredMime && !ALLOWED_CLINICAL_FILE_MIMES.has(declaredMime)) {
    return {
      valid: false,
      shouldQuarantine: true,
      reasonCode: 'DISALLOWED_DECLARED_MIME',
      reasonMessage: `Tipo MIME declarado no permitido: ${declaredMime}.`,
      detectedMime,
      sanitizedFileName: safeName,
      checksumSha256,
      sizeBytes: params.buffer.length,
    };
  }

  if (declaredMime && declaredMime !== detectedMime) {
    return {
      valid: false,
      shouldQuarantine: true,
      reasonCode: 'MIME_CONTENT_SPOOFING',
      reasonMessage: `Inconsistencia detectada: el MIME declarado (${declaredMime}) no coincide con la firma real (${detectedMime}).`,
      detectedMime,
      sanitizedFileName: safeName,
      checksumSha256,
      sizeBytes: params.buffer.length,
    };
  }

  const allowedExts = EXTENSION_BY_MIME[detectedMime] || [];
  if (!extension || !allowedExts.includes(extension)) {
    return {
      valid: false,
      shouldQuarantine: true,
      reasonCode: 'EXTENSION_MIME_MISMATCH',
      reasonMessage: `La extensión "${extension || 'sin extensión'}" no corresponde al contenido binario ${detectedMime}.`,
      detectedMime,
      sanitizedFileName: safeName,
      checksumSha256,
      sizeBytes: params.buffer.length,
    };
  }

  return {
    valid: true,
    shouldQuarantine: false,
    detectedMime,
    sanitizedFileName: safeName,
    checksumSha256,
    sizeBytes: params.buffer.length,
  };
}

export function buildPrivateClinicalStoragePath(params: {
  clinicId: string;
  petId: string;
  fileId: string;
  safeFileName: string;
}): string {
  const cleanClinic = params.clinicId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'clinic';
  const cleanPet = params.petId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'pet';
  const cleanId = params.fileId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'file';
  return `clinicalFiles/${cleanClinic}/${cleanPet}/${cleanId}_${params.safeFileName}`;
}

export function buildQuarantineStoragePath(params: {
  clinicId: string;
  quarantineId: string;
  safeFileName: string;
}): string {
  const cleanClinic = params.clinicId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'unknown_clinic';
  const cleanId = params.quarantineId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'q';
  return `quarantine/${cleanClinic}/${Date.now()}_${cleanId}_${params.safeFileName}`;
}

export function decodeBase64PayloadToBuffer(rawBase64OrDataUrl: string): {
  buffer: Buffer;
  declaredMime?: string;
} {
  const trimmed = String(rawBase64OrDataUrl || '').trim();
  const dataUrlMatch = /^data:([^;,]+)(?:;[^,]+)*;base64,([A-Za-z0-9+/=\r\n]+)$/i.exec(trimmed);
  if (dataUrlMatch) {
    return {
      declaredMime: dataUrlMatch[1].trim().toLowerCase(),
      buffer: Buffer.from(dataUrlMatch[2].replace(/\s+/g, ''), 'base64'),
    };
  }
  if (/^[A-Za-z0-9+/=\r\n]+$/.test(trimmed) && trimmed.length >= 8) {
    return {
      buffer: Buffer.from(trimmed.replace(/\s+/g, ''), 'base64'),
    };
  }
  throw new Error('INVALID_BASE64_PAYLOAD');
}
