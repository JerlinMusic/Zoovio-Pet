/** Pure, bounded safeguards for the existing Zoovio experience. */
export const SHARED_CATEGORY_KEYS = ['vacunas','alergias_antecedentes','tratamientos_medicamentos','examenes_laboratorio','procedimientos_hospitalizaciones','consultas','documentos','resumen_sanitario','peso_biometria'] as const;
type GrantWindow = { status: string; expiresAtIso?: string; expiresAt?: unknown; granteeClinicOwnerUid?: string };
function expiry(grant: GrantWindow): number {
  const iso = Date.parse(grant.expiresAtIso || '');
  const stamp = grant.expiresAt as {toMillis?: () => number} | undefined;
  const server = typeof stamp?.toMillis === 'function' ? stamp.toMillis() : iso;
  return Number.isFinite(iso) && Number.isFinite(server) ? Math.min(iso, server) : NaN;
}
export function canDisplaySharedGrant(grant: GrantWindow, clinicOwner: string | undefined, now: number): boolean {
  return Boolean(clinicOwner && grant.granteeClinicOwnerUid === clinicOwner && grant.status === 'active' && expiry(grant) > now);
}
export function nextGrantExpiryDelay(grants: readonly GrantWindow[], now: number): number | null {
  let nearest = Infinity;
  for (const grant of grants) {
    const time = expiry(grant);
    if (grant.status === 'active' && time > now) nearest = Math.min(nearest, time - now);
  }
  return Number.isFinite(nearest) ? Math.min(2_147_000_000, Math.max(1, nearest)) : null;
}
export function safeLookupId(id: string, min = 1): boolean {
  return id.length >= min && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}
export function validGrantInput(params: { scope: string; allowedCategories: readonly string[]; durationDays: number; purpose: string }): boolean {
  const allowed: readonly string[] = SHARED_CATEGORY_KEYS;
  return ['read','clinical_write'].includes(params.scope) && Number.isInteger(params.durationDays) &&
    params.durationDays >= 1 && params.durationDays <= 365 && params.purpose.trim().length >= 2 &&
    params.purpose.length <= 240 && params.allowedCategories.length >= 1 &&
    new Set(params.allowedCategories).size === params.allowedCategories.length &&
    params.allowedCategories.every(category => allowed.includes(category));
}
const recordMap: Readonly<Record<string, readonly string[]>> = {
  vacunas: ['vacuna','desparasitacion'], alergias_antecedentes: ['alergia','diagnostico'],
  tratamientos_medicamentos: ['medicamento','tratamiento'], examenes_laboratorio: ['examen','resultado'],
  procedimientos_hospitalizaciones: ['cirugia','procedimiento','hospitalizacion'], consultas: ['consulta','control'],
};
export function grantReadableTypes(categories: readonly string[]) {
  return {
    recordTypes: [...new Set(categories.flatMap(category => recordMap[category] || []))],
    documentTypes: categories.includes('documentos') ? ['carne_vacunas','formula','laboratorio','resumen_atencion','otro'] : [
      ...(categories.includes('vacunas') ? ['carne_vacunas'] : []),
      ...(categories.includes('tratamientos_medicamentos') ? ['formula'] : []),
      ...(categories.includes('examenes_laboratorio') ? ['laboratorio'] : []),
      ...(categories.includes('consultas') ? ['resumen_atencion'] : []),
    ],
  };
}
export function shouldWarmWorkspace(input: {online: boolean; hidden: boolean; saveData?: boolean; effectiveType?: string; deviceMemory?: number; cores?: number}): boolean {
  return input.online && !input.hidden && !input.saveData && !['slow-2g','2g','3g'].includes(input.effectiveType || '') &&
    (input.deviceMemory === undefined || input.deviceMemory > 2) && (input.cores === undefined || input.cores > 2);
}
export function allowsBackgroundWork(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: {saveData?: boolean; effectiveType?: string} };
  return shouldWarmWorkspace({online: navigator.onLine, hidden: document.hidden, saveData: nav.connection?.saveData, effectiveType: nav.connection?.effectiveType, deviceMemory: nav.deviceMemory, cores: nav.hardwareConcurrency || undefined});
}
export function boundedSample(samples: readonly number[], value: number, limit = 60): number[] {
  if (!Number.isFinite(value) || value < 0) return [...samples];
  return [...samples, value].slice(-limit);
}
export function percentile95(samples: readonly number[]): number {
  if (!samples.length) return 0;
  const sorted = [...samples].sort((a,b) => a-b);
  return sorted[Math.ceil(sorted.length * .95)-1];
}
