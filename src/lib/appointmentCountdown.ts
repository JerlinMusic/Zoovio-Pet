import type { Appointment } from '../types/zoovioPet';
import { parseAppointmentDateTime } from './reminders';
import { getDaysUntilLocalDate } from './vaccineAlerts';

export interface AppointmentCountdownInfo {
  isUpcoming: boolean;
  isWithin48Hours: boolean;
  daysUntil: number;
  hoursUntil: number;
  countdownLabel: string;
  reminderHeadline: string;
}

export interface NextScheduledAppointmentSummary {
  appointment: Appointment;
  countdown: AppointmentCountdownInfo;
}

const TERMINAL_STATUSES: ReadonlySet<Appointment['status']> = new Set([
  'cancelada',
  'completada',
]);

export function evaluateAppointmentCountdown(
  appt: Pick<Appointment, 'requestedDate' | 'requestedTime' | 'status'>,
  now = new Date()
): AppointmentCountdownInfo {
  if (TERMINAL_STATUSES.has(appt.status)) {
    return {
      isUpcoming: false,
      isWithin48Hours: false,
      daysUntil: 0,
      hoursUntil: 0,
      countdownLabel: '',
      reminderHeadline: '',
    };
  }

  const apptDate = parseAppointmentDateTime(appt.requestedDate, appt.requestedTime);
  const calendarDays = getDaysUntilLocalDate(appt.requestedDate, now);

  if (!apptDate || calendarDays === null) {
    return {
      isUpcoming: false,
      isWithin48Hours: false,
      daysUntil: 0,
      hoursUntil: 0,
      countdownLabel: '',
      reminderHeadline: '',
    };
  }

  const diffMs = apptDate.getTime() - now.getTime();
  const hoursUntil = diffMs / 3_600_000;
  // Consider appointments still upcoming from -15 min onwards
  const isUpcoming = diffMs >= -15 * 60_000;

  if (!isUpcoming) {
    return {
      isUpcoming: false,
      isWithin48Hours: false,
      daysUntil: calendarDays,
      hoursUntil,
      countdownLabel: '',
      reminderHeadline: '',
    };
  }

  const isWithin48Hours = hoursUntil >= -0.25 && hoursUntil <= 48;
  const daysUntil = Math.max(0, calendarDays);

  let countdownLabel = '';
  let reminderHeadline = '';

  if (daysUntil === 0) {
    if (hoursUntil <= 0) {
      countdownLabel = 'Hoy · ahora';
      reminderHeadline = 'Cita programada para hoy';
    } else if (hoursUntil < 1) {
      const mins = Math.max(1, Math.round(hoursUntil * 60));
      countdownLabel = `Hoy · en ${mins} min`;
      reminderHeadline = `Faltan ${mins} min (Hoy)`;
    } else {
      const roundedHours = Math.max(1, Math.round(hoursUntil));
      countdownLabel = `0 días · Hoy (${roundedHours} h)`;
      reminderHeadline = `Faltan 0 días · Hoy en ${roundedHours} h`;
    }
  } else if (daysUntil === 1) {
    countdownLabel = 'Falta 1 día · Mañana';
    reminderHeadline = 'Falta 1 día para la próxima cita';
  } else {
    countdownLabel = `Faltan ${daysUntil} días`;
    reminderHeadline = `Faltan ${daysUntil} días para la próxima cita`;
  }

  return {
    isUpcoming: true,
    isWithin48Hours,
    daysUntil,
    hoursUntil,
    countdownLabel,
    reminderHeadline,
  };
}

export function getNextScheduledAppointment(
  appointments: Appointment[],
  now = new Date()
): NextScheduledAppointmentSummary | null {
  const candidates: NextScheduledAppointmentSummary[] = [];

  for (const appt of appointments) {
    const countdown = evaluateAppointmentCountdown(appt, now);
    if (!countdown.isUpcoming) continue;
    candidates.push({ appointment: appt, countdown });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => a.countdown.hoursUntil - b.countdown.hoursUntil);
  return candidates[0];
}
