import { DEFAULT_CLINIC_TIME_ZONE } from './countryTimeZones';

export function clinicAgendaDate(timezone?: string, now = new Date()): string {
  const format = (timeZone: string) => new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const zone = timezone?.trim().split(/\s+/)[0];
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = format(!zone || zone === 'America/Colombia' ? DEFAULT_CLINIC_TIME_ZONE : zone);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    parts = format(DEFAULT_CLINIC_TIME_ZONE);
  }
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function clinicAgendaWeek(anchor: string): { start: string; end: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return null;
  // Use UTC only for arithmetic on date labels, not to decide the local date.
  const day = new Date(`${anchor}T00:00:00Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== anchor) return null;
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  const start = day.toISOString().slice(0, 10);
  day.setUTCDate(day.getUTCDate() + 6);
  return { start, end: day.toISOString().slice(0, 10) };
}
