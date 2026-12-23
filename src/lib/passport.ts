import type {
  PassportAccessLevel,
  PassportAuditLog,
  PetPassport,
  QrAccessToken,
  QrPublicVisibility,
} from '../types/zoovioPet';

export const DEFAULT_QR_PUBLIC_VISIBILITY: QrPublicVisibility = {
  showPhoto: true,
  showPhysicalTraits: true,
  showEmergencyContact: true,
  showAllergies: true,
  showHabitualClinic: true,
  showLostBanner: true,
};

export function resolveEffectiveQrVisibility(
  vis?: Partial<QrPublicVisibility> | null
): QrPublicVisibility {
  return {
    showPhoto: vis?.showPhoto ?? true,
    showPhysicalTraits: vis?.showPhysicalTraits ?? true,
    showEmergencyContact: vis?.showEmergencyContact ?? true,
    showAllergies: vis?.showAllergies ?? true,
    showHabitualClinic: vis?.showHabitualClinic ?? true,
    showLostBanner: vis?.showLostBanner ?? true,
  };
}

const LOCAL_PASSPORTS_KEY = 'petpass-passports-v1';
const LOCAL_QR_TOKENS_KEY = 'petpass-qr-tokens-v1';
const LOCAL_AUDIT_KEY = 'petpass-audit-v1';

export const ACCESS_LEVEL_META: Record<
  PassportAccessLevel,
  { label: string; shortLabel: string; description: string }
> = {
  publico_limitado: {
    label: 'Público limitado (Emergencia)',
    shortLabel: 'Público limitado',
    description:
      'Solo muestra nombre, foto, señas físicas, alertas de alergia y contacto de emergencia autorizado. Oculta historial clínico y datos privados.',
  },
  cuidador: {
    label: 'Propietario y cuidadores',
    shortLabel: 'Cuidadores',
    description:
      'Incluye identificación completa, microchip, alergias, medicamentos permanentes y esquema de vacunas vigente.',
  },
  veterinario: {
    label: 'Veterinario autorizado',
    shortLabel: 'Veterinario',
    description:
      'Acceso clínico completo según consentimiento: pasaporte completo, vacunas, medicación y resumen de consultas recientes.',
  },
};

export function generatePassportCode(petId: string): string {
  const clean = petId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const head = (clean.slice(0, 4) || 'PETP').padEnd(4, 'X');
  const tail = (clean.slice(-4) || '2026').padStart(4, '0');
  return `PP-CO-${head}-${tail}`;
}

export function generateSecureTokenId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';
  const bytes = new Uint8Array(28);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let token = 'qr_';
  for (let i = 0; i < bytes.length; i += 1) {
    token += alphabet[bytes[i] % alphabet.length];
  }
  return token;
}

export function createDefaultPassport(params: {
  petId: string;
  ownerId: string;
  ownerDisplayName?: string;
  emergencyContact?: string;
}): PetPassport {
  return {
    petId: params.petId,
    ownerId: params.ownerId,
    passportCode: generatePassportCode(params.petId),
    physicalTraits: '',
    allergies: [],
    noKnownAllergies: false,
    chronicConditions: [],
    permanentMedications: [],
    habitualClinicName: '',
    habitualClinicPhone: '',
    emergencyContactName: params.emergencyContact || '',
    emergencyContactRelation: '',
    emergencyContactPhone: '',
    authorizedContactNote: '',
    ownerDisplayName: params.ownerDisplayName || 'Tutor Zoovio Pet',
    lastModifiedByUid: params.ownerId,
    lastModifiedByName: params.ownerDisplayName || 'Tutor Zoovio Pet',
    updatedAtIso: new Date().toISOString(),
  };
}

export function buildPassportVerificationUrl(tokenId: string): string {
  if (typeof window === 'undefined') return `https://zooviopet.app/?passport=${tokenId}`;
  return `${window.location.origin}/?passport=${encodeURIComponent(tokenId)}`;
}

export async function generateQrDataUrl(url: string): Promise<string> {
  const { default: QRCode } = await import('qrcode');
  return QRCode.toDataURL(url, {
    width: 240,
    margin: 2,
    color: {
      dark: '#183f33',
      light: '#ffffff',
    },
    errorCorrectionLevel: 'M',
  });
}

export function buildScopedTokenPayload(params: {
  tokenId: string;
  petId: string;
  ownerId: string;
  passport: PetPassport;
  accessLevel: PassportAccessLevel;
  recipientLabel: string;
  expiresHours: number;
  petName: string;
  petSpecies: string;
  petBreed: string;
  petSex: string;
  petBirthDate: string;
  petWeightLabel: string;
  petPhotoUrl: string;
  microchip: string;
  vaccinesSummary: string[];
  recentClinicalSummary: string[];
  createdByName: string;
  publicVisibility?: QrPublicVisibility;
}): Omit<QrAccessToken, 'id' | 'expiresAt' | 'createdAt' | 'updatedAt'> {
  const expiresAtDate = new Date(Date.now() + params.expiresHours * 3_600_000);
  const { accessLevel, passport } = params;
  const effectiveVis = resolveEffectiveQrVisibility(
    params.publicVisibility || passport.publicVisibility
  );

  const emergencyLine = [
    passport.emergencyContactName,
    passport.emergencyContactRelation ? `(${passport.emergencyContactRelation})` : '',
    passport.emergencyContactPhone,
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 140);

  const clinicLine = [passport.habitualClinicName, passport.habitualClinicPhone]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 140);

  const isPublic = accessLevel === 'publico_limitado';
  const isVet = accessLevel === 'veterinario';

  return {
    tokenId: params.tokenId,
    petId: params.petId,
    ownerId: params.ownerId,
    passportCode: passport.passportCode,
    accessLevel,
    recipientLabel: params.recipientLabel.trim().slice(0, 100) || ACCESS_LEVEL_META[accessLevel].shortLabel,
    revoked: false,
    expiresAtIso: expiresAtDate.toISOString(),
    petName: params.petName.slice(0, 60),
    petSpecies: params.petSpecies.slice(0, 30),
    petBreed: isPublic ? '' : params.petBreed.slice(0, 80),
    petSex: isPublic ? '' : params.petSex.slice(0, 20),
    petBirthDate: isPublic ? '' : params.petBirthDate.slice(0, 20),
    petWeightLabel: isPublic ? '' : params.petWeightLabel.slice(0, 30),
    petPhotoUrl: isPublic && !effectiveVis.showPhoto ? '' : params.petPhotoUrl.slice(0, 250000),
    physicalTraits: isPublic && !effectiveVis.showPhysicalTraits ? '' : passport.physicalTraits.slice(0, 240),
    microchip: isPublic ? '' : params.microchip.slice(0, 40),
    habitualClinic: isPublic && !effectiveVis.showHabitualClinic ? '' : clinicLine,
    emergencyContactLine:
      isPublic && !effectiveVis.showEmergencyContact
        ? 'Contacto protegido por configuración de privacidad del propietario'
        : emergencyLine ||
          passport.authorizedContactNote.slice(0, 140) ||
          'Contacto gestionado por Zoovio Pet',
    allergiesSummary: isPublic && !effectiveVis.showAllergies ? [] : passport.allergies.slice(0, 20),
    chronicSummary: isPublic ? [] : passport.chronicConditions.slice(0, 20),
    medicationsSummary: isPublic ? [] : passport.permanentMedications.slice(0, 20),
    vaccinesSummary: isPublic ? [] : params.vaccinesSummary.slice(0, 20),
    recentClinicalSummary: isVet ? params.recentClinicalSummary.slice(0, 20) : [],
    publicVisibility: effectiveVis,
    createdByName: params.createdByName.slice(0, 80) || 'Tutor Zoovio Pet',
    createdAtIso: new Date().toISOString(),
  };
}

export function loadLocalPassports(): Record<string, PetPassport> {
  try {
    const raw = localStorage.getItem(LOCAL_PASSPORTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PetPassport>) : {};
  } catch {
    return {};
  }
}

export function saveLocalPassports(map: Record<string, PetPassport>): void {
  try {
    localStorage.setItem(LOCAL_PASSPORTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalQrTokens(): QrAccessToken[] {
  try {
    const raw = localStorage.getItem(LOCAL_QR_TOKENS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QrAccessToken[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalQrTokens(tokens: QrAccessToken[]): void {
  try {
    localStorage.setItem(LOCAL_QR_TOKENS_KEY, JSON.stringify(tokens));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalAuditLogs(): PassportAuditLog[] {
  try {
    const raw = localStorage.getItem(LOCAL_AUDIT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PassportAuditLog[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAuditLogs(logs: PassportAuditLog[]): void {
  try {
    localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(logs));
  } catch {
    // Ignore storage quota errors
  }
}
