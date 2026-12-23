import { ZOOVIO_PET_NAV_GROUPS, type ZoovioPetSectionId } from './workspaceNavigation';

/** Zoovio Design System: presentation-only, account-scoped preferences. */
export const DASHBOARD_CARDS = ['quick', 'alerts', 'pets'] as const;
export type DashboardCard = typeof DASHBOARD_CARDS[number];
export const MAX_DASHBOARD_QUICK_LINKS = 9;
export const DEFAULT_DASHBOARD_QUICK_LINKS = [
  'expediente', 'prevencion', 'mascotas', 'tratamientos', 'peso_bienestar', 'reservas_chat',
] as const satisfies readonly ZoovioPetSectionId[];
const LEGACY_DASHBOARD_QUICK_LINKS = [
  'expediente', 'prevencion', 'peso_bienestar', 'calendario', 'reservas_chat', 'mascotas',
] as const satisfies readonly ZoovioPetSectionId[];
const allowedQuickLinks = new Set(
  ZOOVIO_PET_NAV_GROUPS.flatMap(group => group.items).map(item => item.id).filter(id => id !== 'resumen'),
);
export interface DashboardPreferences { order: DashboardCard[]; hidden: DashboardCard[]; quickLinks: ZoovioPetSectionId[] }

export function normalizeDashboardPreferences(value: unknown): DashboardPreferences {
  const v = value && typeof value === 'object' ? value as Partial<DashboardPreferences> & { favorites?: unknown } : {};
  const editable = (x: unknown): x is DashboardCard => x !== 'quick' && DASHBOARD_CARDS.includes(x as DashboardCard);
  const validLink = (id: unknown): id is ZoovioPetSectionId => typeof id === 'string' && allowedQuickLinks.has(id as Exclude<ZoovioPetSectionId, 'resumen'>);
  const order = Array.isArray(v.order) ? [...new Set(v.order.filter(editable))] : [];
  const hidden = Array.isArray(v.hidden) ? [...new Set(v.hidden.filter(editable))] : [];
  const legacyFavorites = Array.isArray(v.favorites) ? [...new Set(v.favorites.filter(validLink))] : [];
  // Older versions always showed six default shortcuts and appended new favorites.
  // Retain those defaults and as many extra favorites as fit under the new limit.
  const legacyLinks = [...new Set([...LEGACY_DASHBOARD_QUICK_LINKS, ...legacyFavorites])]
    .slice(0, MAX_DASHBOARD_QUICK_LINKS)
    .sort((a, b) => Number(legacyFavorites.includes(b)) - Number(legacyFavorites.includes(a)));
  const quickLinks = Array.isArray(v.quickLinks)
    ? [...new Set(v.quickLinks.filter(validLink))].slice(0, MAX_DASHBOARD_QUICK_LINKS)
    : Array.isArray(v.favorites) ? legacyLinks : [...DEFAULT_DASHBOARD_QUICK_LINKS];
  return { order: ['quick', ...order, ...DASHBOARD_CARDS.filter(x => x !== 'quick' && !order.includes(x))], hidden, quickLinks };
}
export function readDashboardPreferences(scope: string): DashboardPreferences {
  try { return normalizeDashboardPreferences(JSON.parse(localStorage.getItem('zds.dashboard.v1.' + scope) || 'null')); }
  catch { return normalizeDashboardPreferences(null); }
}
export function saveDashboardPreferences(scope: string, value: DashboardPreferences): boolean {
  try { localStorage.setItem('zds.dashboard.v1.' + scope, JSON.stringify(normalizeDashboardPreferences(value))); return true; }
  catch { return false; }
}
export function normalizeSearchText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
}
export function matchesSearch(query: string, ...fields: string[]): boolean {
  const text = normalizeSearchText(fields.join(' '));
  return normalizeSearchText(query).split(/\s+/).every(word => text.includes(word));
}
export function localDateIso(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
export function calendarDates(anchor: string, mode: 'day' | 'week' | 'month'): string[] {
  const date = new Date(anchor + 'T12:00:00');
  if (!Number.isFinite(date.getTime())) return [];
  if (mode === 'week') date.setDate(date.getDate() - (date.getDay()+6)%7);
  if (mode === 'month') date.setDate(1);
  const count = mode === 'day' ? 1 : mode === 'week' ? 7 : new Date(date.getFullYear(),date.getMonth()+1,0).getDate();
  return Array.from({length:count}, (_,i) => { const day = new Date(date); day.setDate(day.getDate()+i); return localDateIso(day); });
}
export function moveCalendarDate(anchor: string, mode: 'day'|'week'|'month', direction: number): string {
  const date = new Date(anchor+'T12:00:00');
  if (mode === 'month') { date.setDate(1); date.setMonth(date.getMonth()+direction); }
  else date.setDate(date.getDate()+direction*(mode==='week'?7:1));
  return localDateIso(date);
}

/** Select only recorded, open appointments for the requested patient, using the local operating day. */
export function nextPatientAppointment<T extends { petId: string; requestedDate: string; requestedTime: string; status: string }>(
  appointments: readonly T[], petId: string, today: string
): T | undefined {
  if (!petId) return undefined;
  return appointments.filter(a => a.petId === petId && a.requestedDate >= today &&
    !['cancelada', 'completada'].includes(a.status))
    .sort((a,b) => (a.requestedDate + ' ' + a.requestedTime).localeCompare(b.requestedDate + ' ' + b.requestedTime))[0];
}

/** Colombian civil date, presentation only: no timezone or storage mutation. */
export function formatClinicalDate(value?: string | null): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  const y = Number(year), m = Number(month), d = Number(day);
  const check = new Date(0);
  check.setUTCFullYear(y, m - 1, d);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d || y === 0) return value;
  const months = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'];
  return `${d} ${months[m - 1]} ${year}`;
}
