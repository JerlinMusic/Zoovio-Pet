/** Shared pure guards; no telemetry or clinical data retention. */
export function createExclusiveAttempt() {
  let active = false;
  return {
    begin() { if (active) return false; active = true; return true; },
    end() { active = false; },
    isActive() { return active; },
  };
}
const knownKinds = new Set(['upsert_pet','update_pet_fields','upsert_passport','upsert_record','delete_record','upsert_document','delete_document','create_appointment','update_appointment','create_med_plan','update_med_plan_status','upsert_dose_log','create_chat_thread','send_chat_message','create_qr_token','revoke_qr_token','append_audit_log']);
export function isJournalEnvelope(value: unknown): value is { opId: string; kind: string; createdAtIso: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return typeof v.opId === 'string' && v.opId.trim().length > 0 &&
    typeof v.kind === 'string' && knownKinds.has(v.kind) &&
    typeof v.createdAtIso === 'string' && Number.isFinite(Date.parse(v.createdAtIso));
}
export function isSafeCacheKey(key: string) { return !['__proto__', 'constructor', 'prototype'].includes(key); }
export function arrayOrEmpty<T>(value: T[] | undefined | null): T[] { return Array.isArray(value) ? value : []; }
export function objectOrEmpty<T>(value: Record<string,T> | undefined | null): Record<string,T> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
export function timestampParts(ms: number) {
  const safe = Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? ms : Date.now();
  const seconds = Math.floor(safe/1000);
  return { ms: safe, seconds, nanoseconds: Math.floor((safe-seconds*1000)*1e6) };
}
export function isPermissionDenied(error: unknown) {
  return !!error && typeof error === 'object' && 'code' in error &&
    typeof error.code === 'string' && /(?:^|\/)permission-denied$/.test(error.code);
}
export function removeBucket<T>(buckets: Record<string,T>, id: string): Record<string,T> {
  if (!Object.prototype.hasOwnProperty.call(buckets,id)) return buckets;
  const next = {...buckets}; delete next[id]; return next;
}
export function safeDownloadName(raw: string, fallback = 'documento-zoovio-pet'): string {
  const name = (raw || '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\\/:*?"<>|]/g,'_').trim().replace(/^\.+|\.+$/g,'').slice(0,180);
  return name || fallback;
}
export function previewFileKind(data: string, declared: string): 'image'|'pdf'|null {
  const match = /^data:([^;,]+);base64,/i.exec(data);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const expectation = declared.trim().toLowerCase();
  if (expectation && expectation !== mime && expectation !== 'application/octet-stream') return null;
  // Only decode a short prefix, never the complete clinical attachment.
  let head:string;
  try { head = atob(data.slice(match[0].length,match[0].length+24)); } catch { return null; }
  if (mime==='application/pdf' && head.startsWith('%PDF-')) return 'pdf';
  if (mime==='image/png' && head.startsWith('\x89PNG\r\n\x1a\n')) return 'image';
  if (mime==='image/jpeg' && head.startsWith('\xff\xd8\xff')) return 'image';
  if (mime==='image/gif' && /^GIF8[79]a/.test(head)) return 'image';
  if (mime==='image/webp' && head.startsWith('RIFF') && head.slice(8,12)==='WEBP') return 'image';
  return null;
}

// Plain-text chat attachments are decoded as text nodes, never as HTML.
export function decodedPreviewText(data: string, declared: string): string | null {
  const prefix = /^data:text\/plain;base64,/i.exec(data);
  if (!prefix || data.length > 700000) return null;
  if (declared && !/^(text\/plain|application\/octet-stream)$/i.test(declared.trim())) return null;
  try {
    const bytes = Uint8Array.from(atob(data.slice(prefix[0].length)), char => char.charCodeAt(0));
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return text && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text) ? text : null;
  } catch { return null; }
}
