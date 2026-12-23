import { DEFAULT_CLINIC_TIME_ZONE } from './countryTimeZones';

export interface BookingClock {
  date: string;
  time: string;
}

// The clinic directory does not expose a timezone per location today. Use the
// existing Colombian pilot timezone, never the tutor's device timezone.
const clinicClockFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: DEFAULT_CLINIC_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function getBookingClock(now = new Date()): BookingClock {
  const parts = Object.fromEntries(clinicClockFormatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export function isFutureBookingSlot(date: string, time: string, clock = getBookingClock()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return false;
  return date > clock.date || (date === clock.date && time > clock.time);
}
