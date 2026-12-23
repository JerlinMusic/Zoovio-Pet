export interface ClinicalDraftScope {
  uid: string;
  clinicId: string;
  branchId: string;
}

export function sameClinicalDraftScope(expected: ClinicalDraftScope, current: ClinicalDraftScope): boolean {
  return Boolean(expected.uid && expected.clinicId && expected.uid === current.uid &&
    expected.clinicId === current.clinicId && expected.branchId === current.branchId);
}

/** Refuse stale contexts and offline writes; never queue clinical closures silently. */
export function clinicalDraftScopeBlock(expected: ClinicalDraftScope, current: ClinicalDraftScope, online: boolean): string {
  if (!sameClinicalDraftScope(expected, current)) return 'Cambió el contexto de atención. Abre nuevamente el formulario.';
  if (!online) return 'Sin conexión. Tus notas siguen en este formulario. Reconecta para guardar.';
  return '';
}

/** Synchronous lock also protects against two submits before React updates. */
export function createClinicalSaveGate() {
  let pending = false;
  return {
    acquire(): boolean {
      if (pending) return false;
      pending = true;
      return true;
    },
    busy(): boolean { return pending; },
    release(): void { pending = false; },
  };
}
