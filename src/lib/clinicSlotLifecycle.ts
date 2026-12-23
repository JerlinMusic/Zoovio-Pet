import { doc, getDocFromServer, runTransaction, type Firestore } from 'firebase/firestore';
import { isFutureBookingSlot } from './bookingClock';

export interface ClinicSlotIdentity {
  clinicId: string;
  clinicOwnerId: string;
  branchId: string;
  professionalId: string;
  date: string;
  time: string;
}

const fields = ['clinicId', 'clinicOwnerId', 'branchId', 'professionalId', 'date', 'time'] as const;
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

export function clinicSlotMatches(lock: unknown, expectedSlot: ClinicSlotIdentity): boolean {
  const row = record(lock);
  return fields.every(key => typeof expectedSlot[key] === 'string' && expectedSlot[key].length > 0 && row[key] === expectedSlot[key]);
}

function validAppointmentId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);
}

export function isReleasedClinicSlot(lock: unknown, previousAppointment: unknown, expectedSlot: ClinicSlotIdentity): boolean {
  const previous = record(previousAppointment);
  if (!clinicSlotMatches(lock, expectedSlot) ||
      previous.clinicId !== expectedSlot.clinicId ||
      previous.clinicOwnerId !== expectedSlot.clinicOwnerId) return false;
  if (previous.status === 'cancelada') return true;
  if (previous.status !== 'reprogramada' && previous.status !== 'confirmada') return false;

  const { requestedDate: date, requestedTime: time } = previous;
  // A malformed or incomplete old appointment cannot establish that a slot was vacated.
  return typeof date === 'string' && typeof time === 'string' &&
    isFutureBookingSlot(date, time, { date: '0000-01-01', time: '00:00' }) &&
    (date !== expectedSlot.date || time !== expectedSlot.time);
}

/**
 * A clinic can remove an old hold only after its corresponding appointment is
 * known to have vacated it. This never reserves the newly vacant slot: the
 * caller's separate confirmation transaction must read the lock again.
 */
export function releaseRetiredClinicSlot(
  db: Firestore, lockId: string, expectedSlot: ClinicSlotIdentity, claimingAppointmentId: string,
): Promise<boolean> {
  const lockRef = doc(db, 'vetSlotLocks', lockId);
  return runTransaction(db, async (transaction) => {
    const lock = await transaction.get(lockRef);
    if (!lock.exists()) return false;
    const row = lock.data();
    if (!clinicSlotMatches(row, expectedSlot) || !validAppointmentId(row.appointmentId) ||
        row.appointmentId === claimingAppointmentId) return false;
    const previous = await transaction.get(doc(db, 'appointments', row.appointmentId));
    if (!previous.exists() || !isReleasedClinicSlot(row, previous.data(), expectedSlot)) return false;
    transaction.delete(lockRef);
    return true;
  }).catch(async (error: unknown) => {
    // Some rules engines reject a second simultaneous delete as missing
    // instead of returning ABORTED. Recheck without granting a new write.
    if (record(error).code === 'permission-denied' && !(await getDocFromServer(lockRef)).exists()) {
      return false;
    }
    throw error;
  });
}
