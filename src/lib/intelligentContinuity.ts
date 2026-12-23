import type { MedicalRecord } from '../types/zoovioPet';

export interface ClinicalFollowUp {
  id: string;
  petId: string;
  title: string;
  date: string;
  clinic: string;
}

type FollowUpSource = Pick<MedicalRecord, 'id' | 'petId' | 'ownerId' | 'category' | 'title' | 'date' | 'nextDueDate' | 'clinicOrVet' | 'sourceType' | 'verificationStatus' | 'notes' | 'status'>;

export function isValidCareDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

/** Read-only projection of already authorized, published records. No inferred bookings or new records. */
export function buildClinicalFollowUps(records: readonly FollowUpSource[], allowedPetIds: readonly string[]): ClinicalFollowUp[] {
  const allowed = new Set(allowedPetIds);
  const unique = new Map<string, ClinicalFollowUp>();
  for (const record of records) {
    if (!allowed.has(record.petId) || !record.id || !record.ownerId ||
        record.sourceType !== 'clinic_emr' ||
        !['consulta', 'control'].includes(record.category) ||
        !['registro_clinico_verificado', 'corregido_adenda'].includes(record.verificationStatus || '') ||
        record.notes === '__sample__' ||
        !isValidCareDate(record.nextDueDate) || !isValidCareDate(record.date) ||
        record.nextDueDate < record.date) continue;
    const id = JSON.stringify([record.petId, record.id]);
    unique.set(id, {id, petId: record.petId, title: record.title, date: record.nextDueDate, clinic: record.clinicOrVet});
  }
  return [...unique.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}

/** Existing future control date, not a claim of an appointment or unmet clinical obligation. */
export function nextClinicalFollowUp(followUps: readonly ClinicalFollowUp[], petId: string, today: string): ClinicalFollowUp | undefined {
  return followUps.filter(f=>f.petId===petId && f.date>=today).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))[0];
}

/** Resolve a navigation target only from the currently authorized patient's original records. */
export function matchesClinicalFollowUp(target: ClinicalFollowUp, petId: string, record: FollowUpSource | undefined): boolean {
  if (!record || target.petId !== petId || record.petId !== petId) return false;
  const current = buildClinicalFollowUps([record], [petId])[0];
  return Boolean(current && current.id === target.id && current.date === target.date);
}
