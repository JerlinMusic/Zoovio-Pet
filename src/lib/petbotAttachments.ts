import {
  sanitizeClinicalFileName,
  validateClinicalFileBuffer,
} from './clinicalFileSecurity.ts';

export const PETBOT_MAX_INLINE_ATTACHMENTS = 2;
export const PETBOT_MAX_INLINE_ATTACHMENT_BYTES = 520 * 1024;
export const PETBOT_MAX_INLINE_TOTAL_BYTES = 1024 * 1024;

const MIME_EXTENSION: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

export interface PetBotInlineAttachmentInput {
  fileName: string;
  mimeType: string;
  dataUrl: string;
}

export interface ValidatedPetBotInlineAttachment {
  fileName: string;
  mimeType: string;
  data: string;
  sizeBytes: number;
}

export class PetBotAttachmentValidationError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 422) {
    super(message);
    this.name = 'PetBotAttachmentValidationError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Validates small, ephemeral files attached to a PetBot turn.
 * Files are passed to Gemini for this request only; this helper never persists them.
 */
export function validatePetBotInlineAttachments(
  raw: unknown
): ValidatedPetBotInlineAttachment[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new PetBotAttachmentValidationError(
      'INVALID_ATTACHMENT_LIST',
      'La lista de archivos adjuntos no es válida.',
      400
    );
  }
  if (raw.length > PETBOT_MAX_INLINE_ATTACHMENTS) {
    throw new PetBotAttachmentValidationError(
      'TOO_MANY_ATTACHMENTS',
      `Adjunta como máximo ${PETBOT_MAX_INLINE_ATTACHMENTS} archivos por mensaje.`,
      413
    );
  }

  let totalBytes = 0;
  const validated: ValidatedPetBotInlineAttachment[] = [];

  for (const candidate of raw) {
    if (!candidate || typeof candidate !== 'object') {
      throw new PetBotAttachmentValidationError('INVALID_ATTACHMENT', 'Uno de los archivos adjuntos no es válido.');
    }
    const item = candidate as Partial<PetBotInlineAttachmentInput>;
    const fileName = typeof item.fileName === 'string' ? item.fileName.trim().slice(0, 180) : '';
    const mimeType = typeof item.mimeType === 'string' ? item.mimeType.trim().toLowerCase() : '';
    const dataUrl = typeof item.dataUrl === 'string' ? item.dataUrl.trim() : '';
    const extension = MIME_EXTENSION[mimeType];
    if (!fileName || !extension) {
      throw new PetBotAttachmentValidationError(
        'UNSUPPORTED_ATTACHMENT_TYPE',
        'PetBot admite imágenes JPG, PNG, WEBP y archivos PDF.'
      );
    }

    const nameCheck = sanitizeClinicalFileName(fileName);
    if (nameCheck.hasTraversalOrDangerousChars) {
      throw new PetBotAttachmentValidationError(
        'INVALID_ATTACHMENT_FILENAME',
        'El nombre de uno de los archivos contiene caracteres no permitidos.'
      );
    }

    const dataUrlMatch = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(dataUrl);
    if (!dataUrlMatch || dataUrlMatch[1].toLowerCase() !== mimeType) {
      throw new PetBotAttachmentValidationError(
        'INVALID_ATTACHMENT_DATA',
        'No se pudo validar el contenido del archivo adjunto.'
      );
    }

    const base64 = dataUrlMatch[2];
    const buffer = Buffer.from(base64, 'base64');
    if (!buffer.length || buffer.toString('base64') !== base64) {
      throw new PetBotAttachmentValidationError(
        'INVALID_ATTACHMENT_ENCODING',
        'El archivo adjunto está vacío o tiene una codificación incorrecta.'
      );
    }
    if (buffer.length > PETBOT_MAX_INLINE_ATTACHMENT_BYTES) {
      throw new PetBotAttachmentValidationError(
        'ATTACHMENT_TOO_LARGE',
        'Cada archivo para análisis en el chat debe ocupar como máximo 520 KB. Para documentos más pesados, usa la carga del expediente.',
        413
      );
    }
    totalBytes += buffer.length;
    if (totalBytes > PETBOT_MAX_INLINE_TOTAL_BYTES) {
      throw new PetBotAttachmentValidationError(
        'ATTACHMENTS_TOTAL_TOO_LARGE',
        'El peso total de los archivos adjuntos supera 1 MB por mensaje.',
        413
      );
    }

    const stem = nameCheck.safeName.replace(/\.[^.]+$/, '').slice(0, 100) || 'adjunto';
    const validation = validateClinicalFileBuffer({
      buffer,
      originalFileName: `${stem}${extension}`,
      declaredMimeType: mimeType,
      maxBytes: PETBOT_MAX_INLINE_ATTACHMENT_BYTES,
    });
    if (!validation.valid || !validation.detectedMime) {
      throw new PetBotAttachmentValidationError(
        validation.reasonCode || 'INVALID_ATTACHMENT_CONTENT',
        validation.reasonMessage || 'El contenido del archivo no supera la validación de seguridad.'
      );
    }

    validated.push({
      fileName: nameCheck.safeName,
      mimeType: validation.detectedMime,
      data: buffer.toString('base64'),
      sizeBytes: buffer.length,
    });
  }

  return validated;
}
