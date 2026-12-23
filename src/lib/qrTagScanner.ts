import type { QrAccessToken } from '../types/zoovioPet';

export type ParsedQrTagResult =
  | {
      kind: 'token';
      tokenId: string;
      normalizedValue: string;
      rawValue: string;
      sourceFormat: 'verification_url' | 'direct_token';
    }
  | {
      kind: 'passport_code';
      passportCode: string;
      normalizedValue: string;
      rawValue: string;
    }
  | {
      kind: 'empty';
      rawValue: string;
      message: string;
    }
  | {
      kind: 'invalid';
      rawValue: string;
      message: string;
    };

const VALID_TOKEN_ID_REGEX = /^[a-zA-Z0-9_-]{16,128}$/;
const DIRECT_QR_TOKEN_REGEX = /^qr_[a-zA-Z0-9_-]{13,125}$/;
const PASSPORT_CODE_REGEX = /^PP-CO-[A-Z0-9]{2,12}-[A-Z0-9]{2,12}$/;

interface BarcodeDetectorLike {
  detect(
    source: ImageBitmapSource
  ): Promise<Array<{ rawValue?: string }>>;
}

type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

export function normalizePassportCode(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[\u2010-\u2015\s]+/g, '-')
    .replace(/-+/g, '-')
    .toUpperCase();
  return cleaned;
}

function trySafeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractPassportParamFromSearchString(rawSearch: string): string | null {
  const cleaned = rawSearch.replace(/^[?#]+/, '');
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  const direct = params.get('passport');
  if (direct && direct.trim()) return direct.trim();
  const token = params.get('token');
  if (token && token.trim()) return token.trim();
  return null;
}

export function extractTokenOrCodeFromUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Handle full URLs (https://..., http://...) or root-relative paths (/?passport=...)
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('/?') ||
    trimmed.startsWith('?') ||
    trimmed.startsWith('#')
  ) {
    try {
      const url = new URL(
        trimmed.startsWith('http')
          ? trimmed
          : `https://zooviopet.app${trimmed.startsWith('/') ? '' : '/'}${trimmed}`
      );
      const fromQuery = extractPassportParamFromSearchString(url.search);
      if (fromQuery) return trySafeDecodeURIComponent(fromQuery);

      if (url.hash) {
        const hashBody = url.hash.replace(/^#/, '');
        const hashQueryPart = hashBody.includes('?')
          ? hashBody.slice(hashBody.indexOf('?'))
          : hashBody;
        const fromHash = extractPassportParamFromSearchString(hashQueryPart);
        if (fromHash) return trySafeDecodeURIComponent(fromHash);
      }

      // Support /passport/<tokenId> style links if encountered on printed NFC/QR tags
      const pathMatch = url.pathname.match(/\/(?:passport|pasaporte)\/([a-zA-Z0-9_-]{16,128})\/?$/i);
      if (pathMatch?.[1]) return pathMatch[1];
    } catch {
      // Fall through to query string check
    }
  }

  // Support bare "passport=qr_..." strings pasted manually
  if (trimmed.toLowerCase().startsWith('passport=')) {
    const extracted = extractPassportParamFromSearchString(trimmed);
    if (extracted) return trySafeDecodeURIComponent(extracted);
  }

  return null;
}

/**
 * Parses physical tag payloads:
 * 1) Passport verification URLs (?passport=..., #passport=..., /passport/...)
 * 2) Raw QR access tokens (qr_..., >= 16 chars matching Firestore rules)
 * 3) Zoovio Pet passport IDs (PP-CO-XXXX-YYYY)
 */
export function parseQrTagPayload(rawInput: string): ParsedQrTagResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      kind: 'empty',
      rawValue: rawInput,
      message: 'Ingresa un enlace de pasaporte, token QR o código PP-CO de la placa.',
    };
  }

  // Strip surrounding quotes or trailing punctuation commonly picked up on copy/paste
  const unwrapped = trimmed.replace(/^["'`<\s]+|["'`>\s.,;]+$/g, '');

  const urlExtracted = extractTokenOrCodeFromUrl(unwrapped);
  if (urlExtracted) {
    const cleanExtracted = urlExtracted.trim();
    const normalizedCode = normalizePassportCode(cleanExtracted);
    if (PASSPORT_CODE_REGEX.test(normalizedCode)) {
      return {
        kind: 'passport_code',
        passportCode: normalizedCode,
        normalizedValue: normalizedCode,
        rawValue: rawInput,
      };
    }
    if (VALID_TOKEN_ID_REGEX.test(cleanExtracted)) {
      return {
        kind: 'token',
        tokenId: cleanExtracted,
        normalizedValue: cleanExtracted,
        rawValue: rawInput,
        sourceFormat: 'verification_url',
      };
    }
    return {
      kind: 'invalid',
      rawValue: rawInput,
      message:
        'El enlace de pasaporte detectado está incompleto o no tiene un token de verificación válido.',
    };
  }

  if (DIRECT_QR_TOKEN_REGEX.test(unwrapped)) {
    return {
      kind: 'token',
      tokenId: unwrapped,
      normalizedValue: unwrapped,
      rawValue: rawInput,
      sourceFormat: 'direct_token',
    };
  }

  if (/^qr_/i.test(unwrapped)) {
    return {
      kind: 'invalid',
      rawValue: rawInput,
      message:
        'El token QR está incompleto. Verifica que tenga al menos 16 caracteres válidos.',
    };
  }

  const normalizedPassportCode = normalizePassportCode(unwrapped);
  if (PASSPORT_CODE_REGEX.test(normalizedPassportCode)) {
    return {
      kind: 'passport_code',
      passportCode: normalizedPassportCode,
      normalizedValue: normalizedPassportCode,
      rawValue: rawInput,
    };
  }

  return {
    kind: 'invalid',
    rawValue: rawInput,
    message:
      'El código escaneado no corresponde a un enlace de pasaporte, token QR ni código PP-CO de Zoovio Pet.',
  };
}

export function findActiveTokenForPassportCode(
  tokens: QrAccessToken[],
  passportCode: string,
  nowMs: number = Date.now()
): QrAccessToken | null {
  const target = normalizePassportCode(passportCode);
  const candidates = tokens.filter((tok) => {
    if (normalizePassportCode(tok.passportCode || '') !== target) return false;
    if (tok.revoked) return false;
    const exp = new Date(tok.expiresAtIso).getTime();
    return Number.isFinite(exp) && exp > nowMs;
  });

  if (candidates.length === 0) return null;

  const sorted = [...candidates].sort((a, b) => {
    // Prefer publico_limitado for emergency physical tag lookup, then newest createdAtIso
    const aPublicScore = a.accessLevel === 'publico_limitado' ? 1 : 0;
    const bPublicScore = b.accessLevel === 'publico_limitado' ? 1 : 0;
    if (aPublicScore !== bPublicScore) return bPublicScore - aPublicScore;
    return String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || ''));
  });

  return sorted[0];
}

function getBarcodeDetectorConstructor(): BarcodeDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
    .BarcodeDetector;
  return typeof candidate === 'function' ? candidate : null;
}

async function tryNativeBarcodeDetector(
  source: ImageBitmapSource
): Promise<string | null> {
  const Ctor = getBarcodeDetectorConstructor();
  if (!Ctor) return null;
  try {
    const detector = new Ctor({ formats: ['qr_code'] });
    const barcodes = await detector.detect(source);
    for (const item of barcodes) {
      if (item.rawValue && item.rawValue.trim()) {
        return item.rawValue.trim();
      }
    }
  } catch {
    // Fallback to jsQR cleanly when native detector throws or is unsupported
  }
  return null;
}

export async function decodeQrFromImageData(imageData: ImageData): Promise<string | null> {
  const { default: jsQR } = await import('jsqr');
  const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return decoded?.data ? decoded.data.trim() : null;
}

export async function decodeQrFromVideoElement(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement
): Promise<string | null> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh || video.readyState < 2) return null;

  const nativeResult = await tryNativeBarcodeDetector(video);
  if (nativeResult) return nativeResult;

  const maxSide = 720;
  const scale = Math.min(1, maxSide / Math.max(vw, vh));
  const width = Math.max(1, Math.round(vw * scale));
  const height = Math.max(1, Math.round(vh * scale));

  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  return await decodeQrFromImageData(imageData);
}

function loadImageElementFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (PNG, JPG o WebP).');
  }

  // Try native detector directly with ImageBitmap when available
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const nativeResult = await tryNativeBarcodeDetector(bitmap);
        if (nativeResult) return nativeResult;
      } finally {
        bitmap.close?.();
      }
    } catch {
      // Continue with canvas + jsQR fallback
    }
  }

  const img = await loadImageElementFromFile(file);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) {
    throw new Error('La imagen seleccionada no contiene dimensiones válidas.');
  }

  // Scan at bounded resolution first, then full/medium resolution if needed
  const attempts = [960, 1440];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  for (const maxSide of attempts) {
    const scale = Math.min(1, maxSide / Math.max(natW, natH));
    const width = Math.max(1, Math.round(natW * scale));
    const height = Math.max(1, Math.round(natH * scale));
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const result = await decodeQrFromImageData(imageData);
    if (result) return result;
    if (scale === 1) break;
  }

  return null;
}

export const MAX_RECENT_QR_SCANS = 5;
const RECENT_QR_SCANS_STORAGE_KEY = 'petpass-recent-qr-scans-v1';

export type RecentQrOrigin = 'camera' | 'image' | 'manual' | 'recent';

export interface RecentScannedQrEntry {
  id: string;
  lookupValue: string;
  displayCode: string;
  kind: 'token' | 'passport_code';
  origin: RecentQrOrigin;
  scannedAtIso: string;
}

export function formatRecentQrDisplayCode(
  value: string,
  kind: 'token' | 'passport_code'
): string {
  const clean = value.trim();
  if (kind === 'passport_code') return normalizePassportCode(clean);
  if (clean.length <= 22) return clean;
  return `${clean.slice(0, 12)}…${clean.slice(-6)}`;
}

export function recordRecentScannedQr(
  existing: RecentScannedQrEntry[],
  input: {
    lookupValue: string;
    kind: 'token' | 'passport_code';
    origin: RecentQrOrigin;
  },
  nowIso: string = new Date().toISOString()
): RecentScannedQrEntry[] {
  const normalizedId =
    input.kind === 'passport_code'
      ? normalizePassportCode(input.lookupValue)
      : input.lookupValue.trim();

  if (!normalizedId) return existing.slice(0, MAX_RECENT_QR_SCANS);

  const nextEntry: RecentScannedQrEntry = {
    id: normalizedId,
    lookupValue: normalizedId,
    displayCode: formatRecentQrDisplayCode(normalizedId, input.kind),
    kind: input.kind,
    origin: input.origin,
    scannedAtIso: nowIso,
  };

  const deduped = existing.filter((item) => item.id !== normalizedId);
  return [nextEntry, ...deduped].slice(0, MAX_RECENT_QR_SCANS);
}

export function loadRecentScannedQrHistory(): RecentScannedQrEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_QR_SCANS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is RecentScannedQrEntry => {
        if (!item || typeof item !== 'object') return false;
        const candidate = item as Partial<RecentScannedQrEntry>;
        return (
          typeof candidate.id === 'string' &&
          candidate.id.length > 0 &&
          typeof candidate.lookupValue === 'string' &&
          candidate.lookupValue.length > 0 &&
          (candidate.kind === 'token' || candidate.kind === 'passport_code') &&
          typeof candidate.scannedAtIso === 'string'
        );
      })
      .slice(0, MAX_RECENT_QR_SCANS);
  } catch {
    return [];
  }
}

export function saveRecentScannedQrHistory(entries: RecentScannedQrEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      RECENT_QR_SCANS_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_RECENT_QR_SCANS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearRecentScannedQrHistory(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(RECENT_QR_SCANS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

let sharedScanAudioCtx: AudioContext | null = null;

function getSharedScanAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (typeof AudioCtx !== 'function') return null;

  if (!sharedScanAudioCtx || sharedScanAudioCtx.state === 'closed') {
    sharedScanAudioCtx = new AudioCtx();
  }
  return sharedScanAudioCtx;
}

/**
 * Plays a subtle, non-intrusive two-tone ascending chime using the Web Audio API
 * when a QR code is detected and processed successfully.
 */
export function playQrScanSuccessSound(): void {
  try {
    const ctx = getSharedScanAudioContext();
    if (!ctx) return;

    const triggerTone = () => {
      const now = ctx.currentTime;
      const notes = [
        { freq: 880, startOffset: 0, duration: 0.085, peakGain: 0.055 },
        { freq: 1174.66, startOffset: 0.065, duration: 0.135, peakGain: 0.065 },
      ];

      for (const note of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const startTime = now + note.startOffset;
        const stopTime = startTime + note.duration;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.freq, startTime);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.exponentialRampToValueAtTime(note.peakGain, startTime + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(startTime);
        osc.stop(stopTime + 0.01);
      }
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(triggerTone).catch(() => {
        // Ignore audio resume denial
      });
    } else {
      triggerTone();
    }
  } catch {
    // Ignore Web Audio API errors in restricted environments
  }
}

