import type { PetSpecies, PetSex } from '../types/zoovioPet';

export type AdoptionPublisherType = 'owner' | 'clinic';
export type AdoptionStatus = 'disponible' | 'en_proceso' | 'adoptada' | 'retirada';
export type AdoptionContactMethod = 'none' | 'phone' | 'whatsapp' | 'both';

export const MAX_ADOPTION_PHOTOS = 3;
export const MAX_ADOPTION_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ADOPTION_PHOTO_DATA_URL_LENGTH = 220_000;
export const ADOPTION_PHOTO_TARGET_DATA_URL_LENGTH = 140_000;
export const MAX_ADOPTION_TOTAL_PHOTOS_DATA_URL_LENGTH = 480_000;
export const MAX_ADOPTION_EMAIL_LENGTH = 160;
export const MAX_ADOPTION_PHONE_LENGTH = 40;
export const MAX_ADOPTION_EXTERNAL_CONTACT_LENGTH = 160;
export const ALLOWED_ADOPTION_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export interface AdoptionListing {
  id: string;
  publisherType: AdoptionPublisherType;
  publisherUid: string;
  clinicId: string;
  clinicOwnerUid: string;
  publisherName: string;
  petName: string;
  species: PetSpecies;
  breed: string;
  ageText: string;
  sex: PetSex;
  size: 'Pequeño' | 'Mediano' | 'Grande' | 'No especificado';
  city: string;
  department: string;
  description: string;
  healthSummary: string;
  photoUrls: string[];
  // Legacy read-only fallback fields for listings published before separation
  contactConsent?: boolean;
  contactPhone?: string;
  contactMethod?: AdoptionContactMethod;
  externalContact?: string;
  status: AdoptionStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AdoptionPrivateContact {
  listingId: string;
  publisherUid: string;
  clinicId: string;
  clinicOwnerUid: string;
  whatsappConsent: boolean;
  whatsappPhone: string;
  emailConsent: boolean;
  contactEmail: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AdoptionListingDraft {
  publisherType: AdoptionPublisherType;
  publisherName: string;
  petName: string;
  species: PetSpecies;
  breed: string;
  ageText: string;
  sex: PetSex;
  size: AdoptionListing['size'];
  city: string;
  department: string;
  description: string;
  healthSummary: string;
  photoUrls: string[];
  whatsappConsent: boolean;
  whatsappPhone: string;
  emailConsent: boolean;
  contactEmail: string;
}

export interface AdoptionFilters {
  query?: string;
  species?: PetSpecies | 'todas';
  city?: string;
  size?: AdoptionListing['size'] | 'todos';
}

export function buildAdoptionThreadId(listingId: string, inquirerUid: string): string {
  const safeListing = listingId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56);
  const safeUid = inquirerUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56);
  return `adopt_${safeListing}_${safeUid}`;
}

export function isValidEmailAddress(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_ADOPTION_EMAIL_LENGTH) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function normalizeWhatsappDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidWhatsappNumber(value: string): boolean {
  const digits = normalizeWhatsappDigits(value);
  return digits.length >= 7 && digits.length <= 15;
}

export function buildWhatsappHref(phone: string, petName: string): string {
  const digits = normalizeWhatsappDigits(phone);
  if (digits.length < 7) return '';
  const text = encodeURIComponent(`Hola, vi a ${petName} en Zoovio Adopta y me gustaría conocer más información.`);
  return `https://wa.me/${digits}?text=${text}`;
}

export function buildAdoptionMailtoHref(email: string, petName: string): string {
  const trimmed = email.trim();
  if (!isValidEmailAddress(trimmed)) return '';
  const subject = encodeURIComponent(`Consulta de adopción: ${petName} (Zoovio Adopta)`);
  return `mailto:${trimmed}?subject=${subject}`;
}

export function validateAdoptionPhotoFile(file: { type: string; size: number }): { valid: boolean; error?: string } {
  if (!ALLOWED_ADOPTION_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_ADOPTION_IMAGE_TYPES)[number])) {
    return { valid: false, error: 'Solo se permiten imágenes JPEG, PNG o WebP.' };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'El archivo seleccionado está vacío o no es válido.' };
  }
  if (file.size > MAX_ADOPTION_FILE_BYTES) {
    return { valid: false, error: 'Cada fotografía debe pesar máximo 5 MB.' };
  }
  return { valid: true };
}

export function estimateAdoptionPhotosBytes(urls: readonly string[]): number {
  let total = 0;
  for (const url of urls) {
    if (!url) continue;
    total += url.length;
  }
  return total;
}

export function isSafeImageUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith('data:image/')) {
    return (
      value.length <= MAX_ADOPTION_PHOTO_DATA_URL_LENGTH
      && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
    );
  }
  if (value.length > 2000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

export type ExternalContactDisplay =
  | { kind: 'url'; label: string; href: string }
  | { kind: 'email'; label: string; href: string }
  | { kind: 'text'; label: string };

export function classifyExternalContact(raw?: string): ExternalContactDisplay | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (isValidEmailAddress(value)) {
    return { kind: 'email', label: value, href: `mailto:${value}` };
  }
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.username === '' && url.password === '') {
      const host = url.hostname.replace(/^www\./, '');
      return { kind: 'url', label: host || value, href: url.toString() };
    }
  } catch {
    // Plain handle or note (e.g. @usuario)
  }
  return { kind: 'text', label: value };
}

export function validateAdoptionPrivateContact(input: {
  whatsappConsent: boolean;
  whatsappPhone: string;
  emailConsent: boolean;
  contactEmail: string;
}): { valid: boolean; error?: string } {
  const cleanPhone = input.whatsappPhone.trim();
  const cleanEmail = input.contactEmail.trim();

  if (input.whatsappConsent) {
    if (!isValidWhatsappNumber(cleanPhone)) {
      return { valid: false, error: 'Ingresa un número de WhatsApp válido (7 a 15 dígitos).' };
    }
  } else if (cleanPhone) {
    return { valid: false, error: 'Debes autorizar expresamente compartir tu teléfono para WhatsApp.' };
  }

  if (input.emailConsent) {
    if (!isValidEmailAddress(cleanEmail)) {
      return { valid: false, error: 'Ingresa un correo electrónico válido.' };
    }
  } else if (cleanEmail) {
    return { valid: false, error: 'Debes autorizar expresamente compartir tu correo electrónico.' };
  }

  return { valid: true };
}

export function validateAdoptionDraft(draft: AdoptionListingDraft): { valid: boolean; error?: string } {
  if (!draft.petName.trim() || draft.petName.trim().length > 80) {
    return { valid: false, error: 'Escribe un nombre válido para la mascota (máximo 80 caracteres).' };
  }
  if (!['Perro', 'Gato', 'Conejo', 'Otro'].includes(draft.species)) {
    return { valid: false, error: 'Selecciona una especie válida.' };
  }
  if (!draft.city.trim() || draft.city.trim().length < 2 || draft.city.trim().length > 100) {
    return { valid: false, error: 'Indica la ciudad donde se encuentra la mascota.' };
  }
  if (draft.department.trim().length > 100) {
    return { valid: false, error: 'El departamento no puede superar 100 caracteres.' };
  }
  if (!draft.description.trim() || draft.description.trim().length < 20 || draft.description.trim().length > 1200) {
    return { valid: false, error: 'La descripción debe tener entre 20 y 1.200 caracteres.' };
  }
  if (draft.healthSummary.trim().length > 500) {
    return { valid: false, error: 'La información de salud no puede superar 500 caracteres.' };
  }
  if (draft.photoUrls.length > MAX_ADOPTION_PHOTOS || draft.photoUrls.some((url) => !isSafeImageUrl(url))) {
    return { valid: false, error: `Puedes subir hasta ${MAX_ADOPTION_PHOTOS} fotografías válidas (JPEG, PNG o WebP).` };
  }
  if (estimateAdoptionPhotosBytes(draft.photoUrls) > MAX_ADOPTION_TOTAL_PHOTOS_DATA_URL_LENGTH) {
    return { valid: false, error: 'El peso combinado de las fotografías excede el límite permitido. Reduce o reemplaza alguna imagen.' };
  }
  return validateAdoptionPrivateContact({
    whatsappConsent: draft.whatsappConsent,
    whatsappPhone: draft.whatsappPhone,
    emailConsent: draft.emailConsent,
    contactEmail: draft.contactEmail,
  });
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function filterAdoptionListings(
  listings: readonly AdoptionListing[],
  filters: AdoptionFilters = {}
): AdoptionListing[] {
  const query = normalize(filters.query || '');
  const city = normalize(filters.city || '');
  return listings
    .filter((listing) => listing.status === 'disponible' || listing.status === 'en_proceso')
    .filter((listing) => !filters.species || filters.species === 'todas' || listing.species === filters.species)
    .filter((listing) => !filters.size || filters.size === 'todos' || listing.size === filters.size)
    .filter((listing) => {
      if (!city) return true;
      return normalize(`${listing.city} ${listing.department}`).includes(city);
    })
    .filter((listing) => {
      if (!query) return true;
      const searchable = normalize([
        listing.petName,
        listing.species,
        listing.breed,
        listing.city,
        listing.department,
        listing.description,
        listing.publisherName,
      ].join(' '));
      return query.split(/\s+/).every((term) => searchable.includes(term));
    })
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export function canDisplayWhatsappContact(
  contact?: Pick<AdoptionPrivateContact, 'whatsappConsent' | 'whatsappPhone'> | null
): boolean {
  return Boolean(
    contact
    && contact.whatsappConsent === true
    && isValidWhatsappNumber(contact.whatsappPhone || '')
  );
}

export function canDisplayEmailContact(
  contact?: Pick<AdoptionPrivateContact, 'emailConsent' | 'contactEmail'> | null
): boolean {
  return Boolean(
    contact
    && contact.emailConsent === true
    && isValidEmailAddress(contact.contactEmail || '')
  );
}

export function canDisplayAdoptionContact(
  listing: Pick<AdoptionListing, 'contactConsent' | 'contactPhone' | 'contactMethod'>
): boolean {
  return listing.contactConsent === true
    && Boolean(listing.contactPhone && listing.contactPhone.trim().length >= 7)
    && listing.contactMethod !== 'none';
}

export function resolveEffectiveAdoptionContacts(
  listing: AdoptionListing,
  privateContact?: AdoptionPrivateContact | null
): {
  whatsappPhone: string;
  contactEmail: string;
  legacyPhoneOnly: string;
} {
  if (privateContact) {
    return {
      whatsappPhone: canDisplayWhatsappContact(privateContact) ? privateContact.whatsappPhone.trim() : '',
      contactEmail: canDisplayEmailContact(privateContact) ? privateContact.contactEmail.trim() : '',
      legacyPhoneOnly: '',
    };
  }
  const hasLegacy = canDisplayAdoptionContact(listing);
  const legacyMethod = listing.contactMethod || 'none';
  return {
    whatsappPhone: hasLegacy && (legacyMethod === 'whatsapp' || legacyMethod === 'both') ? (listing.contactPhone || '').trim() : '',
    contactEmail: listing.externalContact && isValidEmailAddress(listing.externalContact) ? listing.externalContact.trim() : '',
    legacyPhoneOnly: hasLegacy && legacyMethod === 'phone' ? (listing.contactPhone || '').trim() : '',
  };
}

export function promotePrimaryPhoto(photos: readonly string[], index: number): string[] {
  if (index <= 0 || index >= photos.length) return [...photos];
  const selected = photos[index];
  return [selected, ...photos.filter((_, i) => i !== index)];
}
