import type { Clinic } from '../types/zoovioPet';

export type VetFacilityType = 'clinica' | 'consultorio';
export type VetFacilityFilter = 'all' | VetFacilityType;
export type VetFacilitySelection = 'auto' | VetFacilityType;

const TIPO_VET_TAG_REGEX = /\s*\[TipoVet:(clinica|consultorio)\]\s*/gi;

export const VET_FACILITY_LABEL: Record<VetFacilityType, string> = {
  clinica: 'Clínica',
  consultorio: 'Consultorio',
};

export function extractVetFacilityTypeTag(notes?: string): VetFacilityType | null {
  if (!notes) return null;
  const match = /\[TipoVet:(clinica|consultorio)\]/i.exec(notes);
  if (!match) return null;
  return match[1].toLowerCase() === 'consultorio' ? 'consultorio' : 'clinica';
}

export function stripVetFacilityTypeTag(notes?: string): string {
  if (!notes) return '';
  return notes.replace(TIPO_VET_TAG_REGEX, ' ').replace(/\s{2,}/g, ' ').trim();
}

export function applyVetFacilityTypeTag(
  notes: string,
  selection: VetFacilitySelection,
  maxLen = 700
): string {
  const cleaned = stripVetFacilityTypeTag(notes);
  if (selection === 'auto') {
    return cleaned.slice(0, maxLen);
  }
  const tag = `[TipoVet:${selection}]`;
  if (!cleaned) {
    return tag.slice(0, maxLen);
  }
  const allowedBaseLen = Math.max(0, maxLen - tag.length - 1);
  return `${cleaned.slice(0, allowedBaseLen).trim()} ${tag}`.trim();
}

function normalizeForFacilityMatch(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resolves whether an attention/document belongs to a 'clinica' or a 'consultorio'.
 * Precedence:
 * 1) Explicit [TipoVet:...] tag stored in notes
 * 2) Matched establishment metadata in registered directory clinics
 * 3) Keywords in clinic/professional string ('Consultorio', 'Dr./Dra./MVZ' vs 'Clínica', 'Hospital', 'Centro Veterinario', 'Veterinaria')
 */
export function resolveVetFacilityType(params: {
  clinicName?: string;
  notes?: string;
  directoryClinics?: Array<Pick<Clinic, 'name' | 'specialty'>>;
}): VetFacilityType | 'sin_especificar' {
  const tagged = extractVetFacilityTypeTag(params.notes);
  if (tagged) return tagged;

  const rawName = (params.clinicName || '').trim();
  if (!rawName) return 'sin_especificar';

  const normName = normalizeForFacilityMatch(rawName);
  let extraSpecialty = '';
  if (params.directoryClinics && params.directoryClinics.length > 0) {
    const matched = params.directoryClinics.find((c) => {
      const cNorm = normalizeForFacilityMatch(c.name || '');
      return cNorm && (normName.includes(cNorm) || cNorm.includes(normName));
    });
    if (matched?.specialty) {
      extraSpecialty = normalizeForFacilityMatch(matched.specialty);
    }
  }

  const combined = `${normName} ${extraSpecialty}`.trim();

  // Check consultorio / independent vet practice patterns BEFORE generic 'veterinaria'
  if (
    /\b(consultori[oa]s?|consulta\s+privada|medic[oa]\s+veterinari[oa]|mvz?\b|dr\.?|dra\.?|domicilio|particular)\b/i.test(
      combined
    )
  ) {
    return 'consultorio';
  }

  // Check clinic / hospital / medical center / lab patterns
  if (
    /\b(clinicas?|hospital(?:es)?|centros?\s+(?:medicos?|veterinarios?)|urgencias|24\s*h|policlinic[oa]|veterinari[oa]|vetlab|laboratorio|vet\b)\b/i.test(
      combined
    )
  ) {
    return 'clinica';
  }

  return 'sin_especificar';
}

export function matchesVetFacilityFilter(
  facilityType: VetFacilityType | 'sin_especificar',
  filter: VetFacilityFilter
): boolean {
  if (filter === 'all') return true;
  return facilityType === filter;
}
