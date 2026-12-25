import type { PassportAccessLevel, QrAccessToken, QrPublicVisibility } from '../types/zoovioPet';
import { resolveEffectiveQrVisibility } from './passport';

export const QR_TOKEN_ID_MIN_LENGTH = 16;
export const QR_TOKEN_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

const ACCESS_LEVELS: readonly PassportAccessLevel[] = ['publico_limitado', 'cuidador', 'veterinario'];

export function isValidQrTokenId(tokenId: unknown): tokenId is string {
  return (
    typeof tokenId === 'string' &&
    tokenId.length >= QR_TOKEN_ID_MIN_LENGTH &&
    tokenId.length <= 128 &&
    QR_TOKEN_ID_PATTERN.test(tokenId)
  );
}

export function qrAccessRequiresAuthentication(accessLevel: unknown): boolean {
  return accessLevel === 'cuidador' || accessLevel === 'veterinario';
}

export function normalizeQrAccessLevel(value: unknown): PassportAccessLevel | null {
  return ACCESS_LEVELS.includes(value as PassportAccessLevel) ? (value as PassportAccessLevel) : null;
}

function asBoundedString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function asBoundedStringList(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.slice(0, maxLen))
    .slice(0, maxItems);
}

export function qrTokenExpiryMs(data: { expiresAtIso?: unknown; expiresAt?: unknown }): number {
  if (typeof data.expiresAtIso === 'string') {
    const parsed = Date.parse(data.expiresAtIso);
    if (Number.isFinite(parsed)) return parsed;
  }
  const stamp = data.expiresAt as
    | { toMillis?: () => number; seconds?: number; _seconds?: number }
    | string
    | undefined;
  if (stamp && typeof stamp === 'object') {
    if (typeof stamp.toMillis === 'function') return stamp.toMillis();
    if (typeof stamp.seconds === 'number') return stamp.seconds * 1000;
    if (typeof stamp._seconds === 'number') return stamp._seconds * 1000;
  }
  if (typeof stamp === 'string') {
    const parsed = Date.parse(stamp);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Number.NaN;
}

export function isLiveQrAccessToken(
  data: { revoked?: unknown; expiresAtIso?: unknown; expiresAt?: unknown },
  now = Date.now()
): boolean {
  if (data.revoked === true) return false;
  const expiry = qrTokenExpiryMs(data);
  return Number.isFinite(expiry) && expiry > now;
}

export type PublicQrPassportPayload = Omit<QrAccessToken, 'ownerId' | 'petId' | 'expiresAt' | 'createdAt' | 'updatedAt'> & {
  ownerId?: never;
  petId?: never;
};

function basePassportFields(tokenId: string, data: Record<string, unknown>): Omit<
  PublicQrPassportPayload,
  | 'petBreed'
  | 'petSex'
  | 'petBirthDate'
  | 'petWeightLabel'
  | 'petPhotoUrl'
  | 'physicalTraits'
  | 'microchip'
  | 'habitualClinic'
  | 'emergencyContactLine'
  | 'allergiesSummary'
  | 'chronicSummary'
  | 'medicationsSummary'
  | 'vaccinesSummary'
  | 'recentClinicalSummary'
> {
  const accessLevel = normalizeQrAccessLevel(data.accessLevel) || 'publico_limitado';
  return {
    id: tokenId,
    tokenId,
    passportCode: asBoundedString(data.passportCode, 40),
    accessLevel,
    recipientLabel: asBoundedString(data.recipientLabel, 100),
    revoked: data.revoked === true,
    expiresAtIso: asBoundedString(data.expiresAtIso, 40),
    petName: asBoundedString(data.petName, 60),
    petSpecies: asBoundedString(data.petSpecies, 30),
    publicVisibility: resolveEffectiveQrVisibility(
      data.publicVisibility && typeof data.publicVisibility === 'object'
        ? (data.publicVisibility as Partial<QrPublicVisibility>)
        : undefined
    ),
    createdByName: asBoundedString(data.createdByName, 80) || 'Tutor Zoovio Pet',
    createdAtIso: asBoundedString(data.createdAtIso, 40) || undefined,
  };
}

/** Unauthenticated emergency view: no ownerId, petId, microchip, or clinical history. */
export function toPublicLimitedQrPassport(
  tokenId: string,
  data: Record<string, unknown>
): PublicQrPassportPayload {
  const vis = resolveEffectiveQrVisibility(
    data.publicVisibility && typeof data.publicVisibility === 'object'
      ? (data.publicVisibility as Partial<QrPublicVisibility>)
      : undefined
  );
  return {
    ...basePassportFields(tokenId, data),
    accessLevel: 'publico_limitado',
    petBreed: '',
    petSex: '',
    petBirthDate: '',
    petWeightLabel: '',
    petPhotoUrl: vis.showPhoto ? asBoundedString(data.petPhotoUrl, 250000) : '',
    physicalTraits: vis.showPhysicalTraits ? asBoundedString(data.physicalTraits, 240) : '',
    microchip: '',
    habitualClinic: vis.showHabitualClinic ? asBoundedString(data.habitualClinic, 140) : '',
    emergencyContactLine: vis.showEmergencyContact
      ? asBoundedString(data.emergencyContactLine, 140)
      : 'Contacto protegido por configuración de privacidad del propietario',
    allergiesSummary: vis.showAllergies ? asBoundedStringList(data.allergiesSummary, 20, 200) : [],
    chronicSummary: [],
    medicationsSummary: [],
    vaccinesSummary: [],
    recentClinicalSummary: [],
    publicVisibility: vis,
  };
}

/** Authenticated caregiver/vet view. Internal owner identifiers stay omitted unless the caller is the owner. */
export function toAuthorizedQrPassport(
  tokenId: string,
  data: Record<string, unknown>,
  options: { includeOwnerIdentifiers?: boolean } = {}
): QrAccessToken {
  const accessLevel = normalizeQrAccessLevel(data.accessLevel) || 'publico_limitado';
  const isVet = accessLevel === 'veterinario';
  const isPublic = accessLevel === 'publico_limitado';
  if (isPublic) {
    return {
      ...toPublicLimitedQrPassport(tokenId, data),
      petId: options.includeOwnerIdentifiers ? asBoundedString(data.petId, 128) : '',
      ownerId: options.includeOwnerIdentifiers ? asBoundedString(data.ownerId, 128) : '',
    };
  }
  return {
    id: tokenId,
    tokenId,
    petId: options.includeOwnerIdentifiers ? asBoundedString(data.petId, 128) : '',
    ownerId: options.includeOwnerIdentifiers ? asBoundedString(data.ownerId, 128) : '',
    passportCode: asBoundedString(data.passportCode, 40),
    accessLevel,
    recipientLabel: asBoundedString(data.recipientLabel, 100),
    revoked: data.revoked === true,
    expiresAtIso: asBoundedString(data.expiresAtIso, 40),
    petName: asBoundedString(data.petName, 60),
    petSpecies: asBoundedString(data.petSpecies, 30),
    petBreed: asBoundedString(data.petBreed, 80),
    petSex: asBoundedString(data.petSex, 20),
    petBirthDate: asBoundedString(data.petBirthDate, 20),
    petWeightLabel: asBoundedString(data.petWeightLabel, 30),
    petPhotoUrl: asBoundedString(data.petPhotoUrl, 250000),
    physicalTraits: asBoundedString(data.physicalTraits, 240),
    microchip: asBoundedString(data.microchip, 40),
    habitualClinic: asBoundedString(data.habitualClinic, 140),
    emergencyContactLine: asBoundedString(data.emergencyContactLine, 140),
    allergiesSummary: asBoundedStringList(data.allergiesSummary, 20, 200),
    chronicSummary: asBoundedStringList(data.chronicSummary, 20, 200),
    medicationsSummary: asBoundedStringList(data.medicationsSummary, 20, 200),
    vaccinesSummary: asBoundedStringList(data.vaccinesSummary, 20, 200),
    recentClinicalSummary: isVet ? asBoundedStringList(data.recentClinicalSummary, 20, 240) : [],
    publicVisibility: resolveEffectiveQrVisibility(
      data.publicVisibility && typeof data.publicVisibility === 'object'
        ? (data.publicVisibility as Partial<QrPublicVisibility>)
        : undefined
    ),
    createdByName: asBoundedString(data.createdByName, 80) || 'Tutor Zoovio Pet',
    createdAtIso: asBoundedString(data.createdAtIso, 40) || undefined,
  };
}

export function stripInternalQrFields<T extends Record<string, unknown>>(data: T): Omit<T, 'ownerId' | 'petId'> {
  const { ownerId: _ownerId, petId: _petId, ...rest } = data;
  return rest;
}
