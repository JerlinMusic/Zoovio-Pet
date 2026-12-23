import { FIELD_LIMITS, type ChatAttachment, type ChatAttachmentType } from '../types/zoovioPet';

export const MAX_VOICE_NOTE_SECONDS = 90;
export const MAX_VOICE_DATA_URL_LENGTH = FIELD_LIMITS.DOC_DATA_URL_MAX - 20000;

const AUDIO_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
  'audio/mpeg',
];

const SAFE_AUDIO_DATA_URL_REGEX =
  /^data:audio\/[a-zA-Z0-9.+_-]+(?:;[a-zA-Z0-9.=_-]+)*;base64,[A-Za-z0-9+/=]+$/;

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of AUDIO_MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // continue checking other codecs
    }
  }
  return '';
}

export function normalizeAudioMimeType(rawMime?: string): string {
  const clean = (rawMime || '').trim().toLowerCase();
  if (clean.startsWith('audio/')) {
    return clean.slice(0, 80);
  }
  return 'audio/webm';
}

export function audioExtensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'm4a';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('wav')) return 'wav';
  return 'webm';
}

export function formatAudioDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function buildVoiceNoteFileName(mimeType: string, timestampMs = Date.now()): string {
  const ext = audioExtensionFromMime(mimeType);
  return `nota-voz-${timestampMs}.${ext}`;
}

export function isSafeAudioDataUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  return SAFE_AUDIO_DATA_URL_REGEX.test(url);
}

export function isAudioAttachment(
  att: Pick<ChatAttachment, 'attachmentType' | 'mimeType' | 'fileDataUrl'>
): boolean {
  if (att.attachmentType === 'nota_voz') return true;
  if (att.mimeType && att.mimeType.toLowerCase().startsWith('audio/')) return true;
  return Boolean(att.fileDataUrl && att.fileDataUrl.startsWith('data:audio/'));
}

export function resolveAttachmentType(
  att?: { attachmentType?: ChatAttachmentType; mimeType?: string; fileDataUrl?: string } | null
): ChatAttachmentType {
  if (!att) return 'archivo';
  if (att.attachmentType === 'nota_voz') return 'nota_voz';
  if (att.mimeType?.toLowerCase().startsWith('audio/') || att.fileDataUrl?.startsWith('data:audio/')) {
    return 'nota_voz';
  }
  return 'archivo';
}

export function mapMicrophoneError(err: unknown): string {
  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as { name?: unknown }).name || '')
      : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Permiso de micrófono denegado. Habilita el acceso al micrófono en tu navegador para grabar notas de voz.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No se detectó ningún micrófono disponible en este dispositivo.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'El micrófono está siendo utilizado por otra aplicación. Ciérrala e intenta nuevamente.';
    case 'SecurityError':
      return 'La grabación de audio requiere una conexión segura (HTTPS).';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'No se pudo iniciar la grabación de audio.';
  }
}

export function blobToAudioDataUrl(
  blob: Blob,
  maxLength: number = MAX_VOICE_DATA_URL_LENGTH
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!blob || blob.size === 0) {
      reject(new Error('La grabación quedó vacía. Mantén el micrófono activo al menos 1 segundo.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('No se pudo procesar el audio grabado.'));
        return;
      }
      let dataUrl = reader.result;
      // Ensure explicit audio MIME header if browser emitted generic octet-stream
      if (dataUrl.startsWith('data:application/octet-stream;')) {
        dataUrl = dataUrl.replace('data:application/octet-stream;', 'data:audio/webm;');
      } else if (dataUrl.startsWith('data:;')) {
        dataUrl = dataUrl.replace('data:;', 'data:audio/webm;');
      }
      if (!isSafeAudioDataUrl(dataUrl)) {
        reject(new Error('El formato de audio capturado no es compatible.'));
        return;
      }
      if (dataUrl.length > maxLength) {
        reject(
          new Error(
            'La nota de voz supera el tamaño máximo permitido para el chat (máx. ~500 KB). Graba un audio más breve.'
          )
        );
        return;
      }
      resolve(dataUrl);
    };
    reader.onerror = () => reject(new Error('Error al convertir la nota de voz.'));
    reader.readAsDataURL(blob);
  });
}

export async function transcribeVoiceNoteAudio(params: {
  fileDataUrl: string;
  idToken?: string;
  language?: 'es' | 'en' | 'pt' | 'fr';
  fetchImpl?: typeof fetch;
}): Promise<string> {
  if (!isSafeAudioDataUrl(params.fileDataUrl)) {
    throw new Error('La nota de voz no tiene un formato de audio válido para transcribir.');
  }

  const doFetch = params.fetchImpl || fetch;
  const response = await doFetch('/api/chat/transcribe-voice', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(params.idToken ? { Authorization: `Bearer ${params.idToken}` } : {}),
    },
    body: JSON.stringify({
      fileDataUrl: params.fileDataUrl,
      language: params.language || 'es',
    }),
  });

  let data: { transcription?: string; error?: string } = {};
  try {
    data = (await response.json()) as { transcription?: string; error?: string };
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(data.error || 'No se pudo transcribir la nota de voz.');
  }

  const text = typeof data.transcription === 'string' ? data.transcription.trim() : '';
  if (!text) {
    throw new Error('El servicio de transcripción no devolvió texto.');
  }
  return text.slice(0, FIELD_LIMITS.CHAT_TRANSCRIPTION_MAX);
}

