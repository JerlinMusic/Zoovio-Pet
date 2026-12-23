import type { Appointment, ScheduleBlockEntry, HospitalizationCase, Pet, ProvisionalDuplicateCandidate, ProvisionalPatientRecord } from '../types/zoovioPet';

export function normalizeSpanishText(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}


export function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || '').trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export interface ScheduleConflictResult {
  hasConflict: boolean;
  conflictType: 'appointment' | 'block' | 'none';
  reason: string;
}

export function detectScheduleConflict(
  candidate: {
    appointmentIdToIgnore?: string;
    clinicId: string;
    branchId?: string;
    professionalId?: string;
    date: string;
    startTime: string;
    durationMinutes?: number;
  },
  existingAppointments: Appointment[],
  scheduleBlocks: ScheduleBlockEntry[]
): ScheduleConflictResult {
  const startMin = parseTimeToMinutes(candidate.startTime);
  if (startMin === null) {
    return {
      hasConflict: true,
      conflictType: 'block',
      reason: 'Formato de hora inválido (use HH:MM).',
    };
  }
  const duration = Math.max(10, Math.min(480, candidate.durationMinutes || 30));
  const endMin = startMin + duration;

  // 1. Check blocks
  for (const blk of scheduleBlocks) {
    if (blk.clinicId !== candidate.clinicId || blk.date !== candidate.date) continue;
    if (candidate.branchId && blk.branchId && blk.branchId !== candidate.branchId) continue;
    if (
      candidate.professionalId &&
      blk.professionalId &&
      blk.professionalId !== candidate.professionalId
    ) {
      continue;
    }
    const bStart = parseTimeToMinutes(blk.startTime);
    const bEnd = parseTimeToMinutes(blk.endTime);
    if (bStart !== null && bEnd !== null && startMin < bEnd && endMin > bStart) {
      return {
        hasConflict: true,
        conflictType: 'block',
        reason: `Horario bloqueado (${blk.startTime}–${blk.endTime}): ${blk.reason || blk.blockType}.`,
      };
    }
  }

  // 2. Check existing active appointments
  for (const appt of existingAppointments) {
    if (candidate.appointmentIdToIgnore && appt.id === candidate.appointmentIdToIgnore) continue;
    if (appt.clinicId !== candidate.clinicId) continue;
    // A request does not claim a slot. The clinic chooses which request to confirm.
    if (appt.status === 'cancelada' || appt.status === 'solicitada') continue;
    if (appt.requestedDate !== candidate.date) continue;
    if (candidate.branchId && appt.branchId && appt.branchId !== candidate.branchId) continue;
    if (
      candidate.professionalId &&
      appt.assignedProfessionalId &&
      appt.assignedProfessionalId !== candidate.professionalId
    ) {
      continue;
    }

    const aStart = parseTimeToMinutes(appt.requestedTime);
    const aDuration = Math.max(10, Math.min(480, appt.durationMinutes || 30));
    if (aStart !== null && startMin < aStart + aDuration && endMin > aStart) {
      return {
        hasConflict: true,
        conflictType: 'appointment',
        reason: `Conflicto con cita existente de ${appt.petName} a las ${appt.requestedTime} (${appt.status}).`,
      };
    }
  }

  return { hasConflict: false, conflictType: 'none', reason: '' };
}


export interface KardexValidationResult {
  allowed: boolean;
  reason: string;
}

export function validateKardexAdministration(
  hospCase: HospitalizationCase,
  orderId: string,
  doseDate: string,
  scheduledSlot: string
): KardexValidationResult {
  if (hospCase.status === 'alta_clinica') {
    return {
      allowed: false,
      reason: 'El paciente ya tiene alta clínica registrada. No es posible administrar nuevas dosis en Kardex.',
    };
  }
  const order = hospCase.orders.find((o) => o.id === orderId);
  if (!order || !order.active) {
    return {
      allowed: false,
      reason: 'La orden de Kardex no existe o se encuentra suspendida.',
    };
  }
  const alreadyGiven = hospCase.administrations.some(
    (adm) =>
      adm.orderId === orderId &&
      adm.doseDate === doseDate &&
      adm.scheduledSlot === scheduledSlot
  );
  if (alreadyGiven) {
    return {
      allowed: false,
      reason: `Dosis duplicada bloqueada: la toma ${scheduledSlot} del ${doseDate} para "${order.medicationOrCare}" ya fue registrada.`,
    };
  }
  return { allowed: true, reason: '' };
}


export function normalizeIdentifierCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

export function findPotentialPatientDuplicates(
  provisional: Pick<ProvisionalPatientRecord, 'name' | 'species' | 'microchip' | 'ownerContactPhone'>,
  pets: Array<Pick<Pet, 'id' | 'name' | 'species' | 'breed' | 'ownerId'> & { zoovioId?: string; microchip?: string }>
): ProvisionalDuplicateCandidate[] {
  const provMicro = normalizeIdentifierCode(provisional.microchip).replace(/-/g, '');
  const provName = normalizeSpanishText(provisional.name);
  const results: ProvisionalDuplicateCandidate[] = [];

  for (const pet of pets) {
    let score = 0;
    const reasons: string[] = [];
    const petMicro = normalizeIdentifierCode(pet.microchip || '').replace(/-/g, '');

    if (provMicro && petMicro && provMicro === petMicro) {
      score += 100;
      reasons.push('Coincidencia exacta de microchip');
    }
    if (provName && normalizeSpanishText(pet.name) === provName && pet.species === provisional.species) {
      score += 60;
      reasons.push('Mismo nombre y especie');
    } else if (provName && normalizeSpanishText(pet.name).includes(provName) && pet.species === provisional.species) {
      score += 30;
      reasons.push('Nombre similar y misma especie');
    }

    if (score >= 60) {
      results.push({
        petId: pet.id,
        petName: pet.name,
        zoovioId: pet.zoovioId || '',
        microchip: pet.microchip || '',
        ownerId: pet.ownerId,
        species: pet.species,
        breed: pet.breed || '',
        matchReason: reasons.join(' · '),
        score,
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

export function buildScheduleSlotLockId(input: {
  clinicId: string;
  branchId?: string;
  professionalId?: string;
  date: string;
  time: string;
}): string {
  const clean = (v: string) =>
    String(v || 'general')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_');
  return `slot_${clean(input.clinicId)}_${clean(input.branchId || 'main')}_${clean(
    input.professionalId || 'clinic'
  )}_${clean(input.date)}_${clean(input.time)}`.slice(0, 140);
}

export function buildIdempotencyLockId(
  operationType:
    | 'kardex_admin'
    | 'hospitalization_discharge'
    | 'consultation_finalize'
    | 'consent_issue'
    | 'certificate_issue'
    | 'provisional_link',
  parts: string[]
): string {
  const cleanParts = parts.map((p) =>
    String(p || 'na')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_')
  );
  return `idem_${operationType}_${cleanParts.join('_')}`.slice(0, 150);
}

