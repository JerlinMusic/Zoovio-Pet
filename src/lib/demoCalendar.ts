import type { Appointment } from '../types/zoovioPet';
import { getBookingClock, isFutureBookingSlot } from './bookingClock';
import { buildBatchCalendarIcs, type BatchCalendarEventInput } from './icsExport';

export function demoCalendarEvents(appointments: Appointment[], petId?: string, clock = getBookingClock()): BatchCalendarEventInput[] {
  return appointments.filter(appt =>
    (!petId || appt.petId === petId)
    && appt.status !== 'cancelada' && appt.status !== 'completada'
    && isFutureBookingSlot(appt.requestedDate, appt.requestedTime, clock)
  ).map<BatchCalendarEventInput>(appt => ({
    id: `demo-appt-${appt.id}`, category: 'cita',
    petId: appt.petId, petName: appt.petName,
    title: `[DEMO] Cita de ${appt.petName}`,
    dateStr: appt.requestedDate, timeStr: appt.requestedTime,
    durationMinutes: appt.durationMinutes ?? 60,
    description: 'Evento ficticio de Zoovio Pet. No es una reserva real.',
    status: appt.status === 'confirmada' ? 'CONFIRMED' : 'TENTATIVE',
    // All synthetic appointments are generated for the Bogotá pilot clinic.
    utcOffsetMinutes: -300, includeAlarm: false,
  }));
}

export function downloadDemoCalendar(events: BatchCalendarEventInput[]) {
  const result = buildBatchCalendarIcs(events, { calendarName: 'Zoovio Pet · Demostración', filenameLabel: 'zoovio-demo' });
  if (!result) return null;
  const href = URL.createObjectURL(result.blob);
  const download = document.createElement('a');
  download.href = href;
  download.download = result.filename;
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
  return { exportedCount: result.eventCount, filename: result.filename };
}
