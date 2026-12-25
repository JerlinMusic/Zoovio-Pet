import type { AccountType } from '../types/zoovioPet';
export function normalizeAdmissionCode(value: string): string {
  return value.trim().toUpperCase();
}
export function validAdmissionCode(value: string, role: AccountType): boolean {
  const prefix = role === 'vet' ? 'ZV-VET-' : role === 'store' ? 'ZV-STR-' : 'ZV-TUT-';
  const code = normalizeAdmissionCode(value);
  return code.startsWith(prefix) && /^[A-HJ-NP-Z2-9]{16}$/.test(code.slice(prefix.length));
}
// Volatile convenience only; never localStorage, URL, profile, logs or analytics.
// The verified email and role must match; reload intentionally requires re-entry.
let pending: { email: string; role: AccountType; code: string } | null = null;
export function rememberPilotCode(email: string, role: AccountType, code: string) {
  pending = validAdmissionCode(code, role) ? { email: email.trim().toLowerCase(), role, code: normalizeAdmissionCode(code) } : null;
}
export function readPendingPilotCode(email: string, role: AccountType): string {
  return pending?.email === email.trim().toLowerCase() && pending.role === role ? pending.code : '';
}
export function clearPendingPilotCode() { pending = null; }
