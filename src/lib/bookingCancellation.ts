import { getBookingClock } from './bookingClock';

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

/** Pilot appointments are Bogotá wall-clock slots, not the device's local time. */
export function getBookingCancellationDeadline(date: string, time: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const appointmentMs = Date.parse(`${date}T${time}:00-05:00`);
  if (!Number.isFinite(appointmentMs)) return null;
  const appointment = getBookingClock(new Date(appointmentMs));
  if (appointment.date !== date || appointment.time !== time) return null;

  const deadlineMs = appointmentMs - FOUR_HOURS_MS;
  const clock = getBookingClock(new Date(deadlineMs));
  return {
    ...clock,
    dateTime: `${clock.date}T${clock.time}:00-05:00`,
    isOpen: now.getTime() <= deadlineMs,
  };
}
