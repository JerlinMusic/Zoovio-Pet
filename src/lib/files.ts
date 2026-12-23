import { deleteObject, getBlob, getStorage, ref, uploadBytes } from 'firebase/storage';
import { FIELD_LIMITS, type ChatAttachmentType } from '../types/zoovioPet';

export const OWNER_VAULT_STORAGE_MAX_BYTES = 5 * 1024 * 1024;
const OWNER_VAULT_ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export interface OwnerVaultStorageUploadResult {
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface ProcessedFileResult {
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
  attachmentType?: ChatAttachmentType;
  durationSeconds?: number;
  transcription?: string;
}

export async function processUploadedFile(
  file: File,
  maxDataUrlLength: number = FIELD_LIMITS.DOC_DATA_URL_MAX - 20000
): Promise<ProcessedFileResult> {
  if (file.type.startsWith('image/')) {
    const compressed = await compressImageToDataUrl(file, maxDataUrlLength);
    return {
      fileName: file.name.slice(0, 150),
      mimeType: 'image/jpeg',
      fileDataUrl: compressed,
    };
  }

  if (file.type === 'application/pdf') {
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl.length > maxDataUrlLength) {
      throw new Error(
        'El archivo PDF supera el tamaño permitido para el piloto (aprox. 480 KB). Comprime el PDF o sube una foto del documento.'
      );
    }
    return {
      fileName: file.name.slice(0, 150),
      mimeType: 'application/pdf',
      fileDataUrl: dataUrl,
    };
  }

  throw new Error('Formato no compatible. Sube una imagen (JPG, PNG) o un documento PDF.');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo seleccionado.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

async function compressCanvasToDataUrl(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  sourceWidth: number,
  sourceHeight: number,
  maxDimension: number,
  maxDataUrlLength: number
): Promise<string> {
  const canvas = document.createElement('canvas');
  let dimensionLimit = maxDimension;

  while (dimensionLimit >= 240) {
    let width = sourceWidth;
    let height = sourceHeight;

    if (width > dimensionLimit || height > dimensionLimit) {
      const ratio = Math.min(dimensionLimit / width, dimensionLimit / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No fue posible procesar la imagen.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);

    let quality = 0.8;
    let output = canvas.toDataURL('image/jpeg', quality);
    while (output.length > maxDataUrlLength && quality > 0.35) {
      quality -= 0.12;
      output = canvas.toDataURL('image/jpeg', quality);
    }

    if (output.length <= maxDataUrlLength) {
      return output;
    }

    dimensionLimit = Math.round(dimensionLimit * 0.72);
  }

  throw new Error('La imagen sigue siendo muy pesada después de comprimir. Intenta con una foto más liviana.');
}

async function compressImageToDataUrl(
  file: File,
  maxDataUrlLength: number,
  maxDimension: number = 1100
): Promise<string> {
  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  return compressCanvasToDataUrl(img, width, height, maxDimension, maxDataUrlLength);
}

export async function processPetPhotoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Elige una imagen JPG, PNG o WEBP para la foto de tu mascota.');
  }
  return compressImageToDataUrl(file, FIELD_LIMITS.PET_PHOTO_URL_MAX - 10000, 640);
}

export async function captureVideoFrameAsDataUrl(video: HTMLVideoElement): Promise<string> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    throw new Error('La cámara todavía está cargando. Espera un momento e intenta de nuevo.');
  }
  return compressCanvasToDataUrl(
    video,
    width,
    height,
    640,
    FIELD_LIMITS.PET_PHOTO_URL_MAX - 10000
  );
}

export interface PetPhotoCropParams {
  src: string;
  zoom: number;
  panX: number; // normalized [-1, 1]
  panY: number; // normalized [-1, 1]
  rotationDeg: 0 | 90 | 180 | 270;
  outputSize?: number;
}

export async function cropPetPhotoDataUrl(params: PetPhotoCropParams): Promise<string> {
  const { src, rotationDeg } = params;
  const zoom = Math.max(1, Math.min(3, params.zoom || 1));
  const panX = Math.max(-1, Math.min(1, params.panX || 0));
  const panY = Math.max(-1, Math.min(1, params.panY || 0));
  const outputSize = Math.max(240, Math.min(640, Math.round(params.outputSize || 512)));

  const img = await loadImage(src);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) {
    throw new Error('No se pudo leer las dimensiones de la imagen.');
  }

  const rotated = rotationDeg === 90 || rotationDeg === 270;
  const ew = rotated ? ih : iw;
  const eh = rotated ? iw : ih;
  const baseScale = Math.max(outputSize / ew, outputSize / eh);
  const scale = baseScale * zoom;
  const dw = ew * scale;
  const dh = eh * scale;
  const maxX = Math.max(0, (dw - outputSize) / 2);
  const maxY = Math.max(0, (dh - outputSize) / 2);
  const tx = panX * maxX;
  const ty = panY * maxY;

  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No fue posible procesar el recorte de la imagen.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outputSize, outputSize);
  ctx.save();
  ctx.translate(outputSize / 2 + tx, outputSize / 2 + ty);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
  ctx.restore();

  return compressCanvasToDataUrl(
    canvas,
    outputSize,
    outputSize,
    outputSize,
    FIELD_LIMITS.PET_PHOTO_URL_MAX - 10000
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen seleccionada.'));
    img.src = src;
  });
}

export function formatDateEs(dateStr: string): string {
  if (!dateStr) return 'Sin fecha';
  const parsed = new Date(dateStr + (dateStr.length <= 10 ? 'T12:00:00' : ''));
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function calculateAgeLabel(birthDate: string): string {
  const trimmed = birthDate.trim();
  if (!trimmed || trimmed === 'Sin fecha') return 'Edad no registrada';
  const normalized = /^\d{4}-\d{2}$/.test(trimmed) ? `${trimmed}-01` : trimmed;
  const birth = new Date(`${normalized}T12:00:00`);
  if (Number.isNaN(birth.getTime())) return trimmed;
  const now = new Date();
  let months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
  if (months < 0) months = 0;
  if (months < 12) return `${months} ${months === 1 ? 'mes' : 'meses'}`;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (rem === 0) return `${years} ${years === 1 ? 'año' : 'años'}`;
  return `${years} ${years === 1 ? 'año' : 'años'} y ${rem} ${rem === 1 ? 'mes' : 'meses'}`;
}

export function sanitizeDocId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const SAFE_ATTACHMENT_DATA_URL_REGEX =
  /^data:(image\/(jpeg|png|webp)|application\/pdf|text\/plain|audio\/(webm|ogg|mp4|mpeg|wav|aac|x-m4a))(?:;[a-zA-Z0-9.=_-]+)*;base64,[A-Za-z0-9+/=]+$/i;

export function isSafeAttachmentDataUrl(value: string | undefined | null): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 700_000) return false;
  return SAFE_ATTACHMENT_DATA_URL_REGEX.test(trimmed);
}

export interface MagicByteValidationResult {
  valid: boolean;
  detectedMime?: string;
  error?: string;
}

export async function validateFileMagicBytes(
  file: Blob & { type?: string; size: number },
  allowedMimes: ReadonlySet<string> = OWNER_VAULT_ALLOWED_TYPES
): Promise<MagicByteValidationResult> {
  if (!file || file.size <= 0) {
    return { valid: false, error: 'El archivo está vacío o dañado.' };
  }
  const declaredMime = String(file.type || '').trim().toLowerCase();
  if (!allowedMimes.has(declaredMime)) {
    return {
      valid: false,
      error: 'Formato MIME no permitido. Usa JPG, PNG, WEBP o PDF.',
    };
  }

  let header: Uint8Array;
  try {
    const buffer = await file.slice(0, 16).arrayBuffer();
    header = new Uint8Array(buffer);
  } catch {
    return {
      valid: false,
      error: 'No se pudo inspeccionar la firma binaria del archivo.',
    };
  }

  if (header.length < 4) {
    return { valid: false, error: 'Archivo demasiado pequeño o corrupto.' };
  }

  let detectedMime: string | undefined;
  // JPEG: FF D8 FF
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    detectedMime = 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  else if (
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47 &&
    header[4] === 0x0d &&
    header[5] === 0x0a &&
    header[6] === 0x1a &&
    header[7] === 0x0a
  ) {
    detectedMime = 'image/png';
  }
  // WEBP: RIFF....WEBP
  else if (
    header.length >= 12 &&
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50
  ) {
    detectedMime = 'image/webp';
  }
  // PDF: %PDF-
  else if (
    header.length >= 5 &&
    header[0] === 0x25 &&
    header[1] === 0x50 &&
    header[2] === 0x44 &&
    header[3] === 0x46 &&
    header[4] === 0x2d
  ) {
    detectedMime = 'application/pdf';
  }

  if (!detectedMime) {
    return {
      valid: false,
      error:
        'La firma binaria (magic bytes) del archivo no corresponde a un documento JPG, PNG, WEBP o PDF válido.',
    };
  }

  if (!allowedMimes.has(detectedMime)) {
    return {
      valid: false,
      error: `Tipo binario detectado (${detectedMime}) no permitido en este módulo.`,
    };
  }

  if (declaredMime && declaredMime !== detectedMime) {
    return {
      valid: false,
      detectedMime,
      error: `Inconsistencia detectada: el archivo declara "${declaredMime}" pero su contenido real es "${detectedMime}".`,
    };
  }

  return { valid: true, detectedMime };
}

export function validateOwnerVaultFile(file: File): { valid: boolean; error?: string } {
  if (!OWNER_VAULT_ALLOWED_TYPES.has(file.type)) {
    return {
      valid: false,
      error: 'Formato no compatible. Sube una imagen JPG, PNG, WEBP o un archivo PDF.',
    };
  }
  if (file.size <= 0 || file.size > OWNER_VAULT_STORAGE_MAX_BYTES) {
    return {
      valid: false,
      error: 'El archivo supera el límite de 5 MB permitido para la bóveda del propietario.',
    };
  }
  return { valid: true };
}

export async function uploadOwnerVaultFile(
  userId: string,
  petId: string,
  file: File
): Promise<OwnerVaultStorageUploadResult> {
  const check = validateOwnerVaultFile(file);
  if (!check.valid) {
    throw new Error(check.error || 'Archivo inválido.');
  }
  const magicCheck = await validateFileMagicBytes(file);
  if (!magicCheck.valid) {
    throw new Error(magicCheck.error || 'Firma binaria del archivo inválida.');
  }
  const safeBase = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 90) || 'documento';
  const stampedName = `${Date.now().toString(36)}_${safeBase}`;
  const storagePath = `pets/${userId}/${petId}/${stampedName}`;
  const { app } = await import('./firebase');
  const storage = getStorage(app);
  const fileRef = ref(storage, storagePath);
  await uploadBytes(fileRef, file, {
    contentType: magicCheck.detectedMime || file.type,
    customMetadata: {
      ownerId: userId,
      petId,
    },
  });
  return {
    storagePath,
    fileName: file.name.slice(0, 150),
    mimeType: magicCheck.detectedMime || file.type,
    fileSizeBytes: file.size,
  };
}

export async function downloadOwnerVaultFileBlob(storagePath: string): Promise<Blob> {
  const cleanPath = storagePath.trim();
  if (!cleanPath.startsWith('pets/')) {
    throw new Error('Ruta de archivo no autorizada.');
  }
  const { app } = await import('./firebase');
  const storage = getStorage(app);
  return getBlob(ref(storage, cleanPath));
}

export async function deleteOwnerVaultFile(storagePath: string): Promise<void> {
  const cleanPath = storagePath.trim();
  if (!cleanPath.startsWith('pets/')) return;
  const { app } = await import('./firebase');
  const storage = getStorage(app);
  await deleteObject(ref(storage, cleanPath));
}
