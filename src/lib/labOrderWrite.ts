import type { ClinicVetOp } from '../types/zoovioPet';

type LabScope = { clinicId: string; clinicOwnerId: string; petId?: string; branchId?: string };

export function resolveLabOrderWrite(
  id: string,
  operations: readonly ClinicVetOp[],
  scope: LabScope,
): { id: string; existing?: ClinicVetOp; allowed: boolean } {
  const exact = operations.find(op => op.id === id);
  const matches = operations.filter(op => {
    if (op.opType !== 'lab_order' || op.clinicId !== scope.clinicId || op.clinicOwnerId !== scope.clinicOwnerId ||
        op.petId !== scope.petId || (op.branchId || 'main') !== (scope.branchId || 'main')) return false;
    if (op.id === id) return true;
    // Older orders used a generated Firestore ID that differed from the ID in their payload.
    try { return JSON.parse(op.payloadJson)?.id === id; } catch { return false; }
  });
  if (exact && !matches.includes(exact)) return { id, existing: exact, allowed: false };
  const finalized = matches.find(op => op.status === 'completado');
  if (finalized) return { id: finalized.id, existing: finalized, allowed: false };
  const existing = exact || matches.sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''))[0];
  return { id: existing?.id || id, existing, allowed: true };
}
