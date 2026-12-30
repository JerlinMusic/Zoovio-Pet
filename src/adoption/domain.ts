export type AdoptionPublisherType = 'owner' | 'clinic';
export type AdoptionStatus = 'disponible' | 'en_proceso' | 'adoptada' | 'retirada';
export type AdoptionSpecies = 'Perro' | 'Gato' | 'Conejo' | 'Otro';
export type AdoptionSex = 'Hembra' | 'Macho' | 'No especificado';
export type AdoptionSize = 'Pequeño' | 'Mediano' | 'Grande' | 'No especificado';
export type ExternalContactChannel = 'telefono' | 'whatsapp';

export interface AdoptionPublicListing {
  id: string;
  status: Extract<AdoptionStatus, 'disponible' | 'en_proceso'>;
  petName: string;
  species: AdoptionSpecies;
  ageLabel: string;
  sex: AdoptionSex;
  size: AdoptionSize;
  city: string;
  department: string;
  description: string;
  photoStoragePaths: string[];
  healthSummary: string;
  sterilization: 'si' | 'no' | 'desconocido';
  vaccination: 'al_dia' | 'parcial' | 'desconocida';
  publisherType: AdoptionPublisherType;
  publisherDisplayName: string;
  clinicDisplayName?: string;
  hasExternalContact: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  expiresAtIso: string;
}

export interface AdoptionPrivateRecord {
  listingId: string;
  publisherUid: string;
  clinicId?: string;
  externalContact?: {
    channel: ExternalContactChannel;
    value: string;
    consentedAtIso: string;
  };
  moderationNotes?: string;
}

export interface CreateAdoptionListingInput {
  petName: string;
  species: AdoptionSpecies;
  ageLabel: string;
  sex: AdoptionSex;
  size: AdoptionSize;
  city: string;
  department: string;
  description: string;
  photoStoragePaths: string[];
  healthSummary?: string;
  sterilization?: 'si' | 'no' | 'desconocido';
  vaccination?: 'al_dia' | 'parcial' | 'desconocida';
  externalContact?: {
    channel: ExternalContactChannel;
    value: string;
  };
}

export const ADOPTION_VISIBLE_STATUSES = ['disponible', 'en_proceso'] as const;
export const ADOPTION_MAX_PHOTOS = 6;
export const ADOPTION_MAX_DESCRIPTION_LENGTH = 1200;
export const ADOPTION_LISTING_TTL_DAYS = 30;

const cleanText = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().replace(/\\s+/g, ' ').slice(0, max) : '';

export function isAdoptionVisible(status: AdoptionStatus): boolean {
  return ADOPTION_VISIBLE_STATUSES.includes(status as (typeof ADOPTION_VISIBLE_STATUSES)[number]);
}

export function normalizeExternalContact(
  contact: CreateAdoptionListingInput['externalContact']
): AdoptionPrivateRecord['externalContact'] | undefined {
  if (!contact) return undefined;
  const value = contact.value.replace(/[\\s().-]/g, '');
  // E.164 format; reject extensions, URLs and non-phone payloads.
  if (!/^\\+[1-9]\\d{7,14}$/.test(value)) {
    throw new Error('ADOPTION_INVALID_EXTERNAL_CONTACT');
  }
  return { channel: contact.channel, value, consentedAtIso: new Date().toISOString() };
}

export function validateAdoptionListingInput(input: CreateAdoptionListingInput): CreateAdoptionListingInput {
  const petName = cleanText(input.petName, 60);
  const ageLabel = cleanText(input.ageLabel, 40);
  const city = cleanText(input.city, 80);
  const department = cleanText(input.department, 80);
  const description = cleanText(input.description, ADOPTION_MAX_DESCRIPTION_LENGTH);
  const healthSummary = cleanText(input.healthSummary, 400);
  const photoStoragePaths = [...new Set(input.photoStoragePaths.map((path) => path.trim()))];

  if (petName.length < 2 || ageLabel.length < 2 || city.length < 2 || department.length < 2) {
    throw new Error('ADOPTION_REQUIRED_FIELD_MISSING');
  }
  if (description.length < 20) throw new Error('ADOPTION_DESCRIPTION_TOO_SHORT');
  if (photoStoragePaths.length > ADOPTION_MAX_PHOTOS) throw new Error('ADOPTION_TOO_MANY_PHOTOS');
  if (photoStoragePaths.some((path) => !/^adoption\\/[a-zA-Z0-9_-]+\\/[a-zA-Z0-9_-]+\\.(jpg|jpeg|png|webp)$/i.test(path))) {
    throw new Error('ADOPTION_INVALID_PHOTO_PATH');
  }
  if (input.externalContact) normalizeExternalContact(input.externalContact);

  return {
    ...input,
    petName,
    ageLabel,
    city,
    department,
    description,
    healthSummary,
    photoStoragePaths,
  };
}

export function buildPublicAdoptionProjection(
  listing: Omit<AdoptionPublicListing, 'hasExternalContact'>,
  hasExternalContact: boolean
): AdoptionPublicListing {
  const { id, status, petName, species, ageLabel, sex, size, city, department, description,
    photoStoragePaths, healthSummary, sterilization, vaccination, publisherType,
    publisherDisplayName, clinicDisplayName, createdAtIso, updatedAtIso, expiresAtIso } = listing;
  return {
    id, status, petName, species, ageLabel, sex, size, city, department, description,
    photoStoragePaths, healthSummary, sterilization, vaccination, publisherType,
    publisherDisplayName, clinicDisplayName, hasExternalContact, createdAtIso, updatedAtIso, expiresAtIso,
  };
}

export function canTransitionAdoptionStatus(current: AdoptionStatus, next: AdoptionStatus): boolean {
  if (current === next) return true;
  if (current === 'adoptada' || current === 'retirada') return false;
  return (current === 'disponible' && ['en_proceso', 'adoptada', 'retirada'].includes(next))
    || (current === 'en_proceso' && ['disponible', 'adoptada', 'retirada'].includes(next));
}
