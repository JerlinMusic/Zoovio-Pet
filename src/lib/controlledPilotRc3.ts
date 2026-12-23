/** Controlled pilot RC3 — fail closed without widening access or collecting personal data. */
export type EnrollmentStatus = 'invitado' | 'activo' | 'pausado' | 'revocado';
export function canReplaceEnrollment(indexExists: boolean, indexedStatus: unknown): boolean {
  return !indexExists || indexedStatus === 'revocado';
}
export function canChangeEnrollment(expectedId: string, indexedId: unknown, observedStatus: EnrollmentStatus, currentStatus: unknown, next: EnrollmentStatus): boolean {
  return Boolean(expectedId && indexedId === expectedId && currentStatus === observedStatus &&
    currentStatus !== 'revocado' && currentStatus !== next &&
    ['invitado','activo','pausado'].includes(String(currentStatus)) &&
    ['activo','pausado','revocado'].includes(next));
}
export function normalizePilotEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email) ? email : null;
}
export interface AnalyticsConsent { uid: string; allowed: boolean; }
export function canTrackPilotUsage(consent: AnalyticsConsent | null, expectedUid: string | null | undefined, currentUid: string | null | undefined, isOnline: boolean, isDemo: boolean): boolean {
  return Boolean(expectedUid && expectedUid === currentUid && consent?.uid === expectedUid && consent.allowed === true && isOnline && !isDemo);
}
/** Memory-only synthetic draft storage; never touches localStorage. */
export function createPilotMemoryDrafts() {
  const data = new Map<string, string>();
  return {
    save(key: string, value: unknown): boolean { try { data.set(key, JSON.stringify(value)); return true; } catch { return false; } },
    load<T>(key: string): T | null { const entry=data.get(key); if(!entry) return null; try { return JSON.parse(entry) as T; } catch { return null; } },
    clear(key: string) { data.delete(key); },
    reset() { data.clear(); },
  };
}
export function validStudyCounter(value: number, limit = 9999): number {
  return Number.isFinite(value) && value >= 0 ? Math.min(limit, Math.floor(value)) : 0;
}
export function studyElapsedSeconds(started: number, ended: number): number {
  return validStudyCounter(Math.round((ended - started) / 1000), 86400);
}
export const PILOT_STUDY_LIMIT = 200;
