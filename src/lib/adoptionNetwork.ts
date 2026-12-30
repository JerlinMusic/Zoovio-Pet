import type { PetSpecies, PetSex } from '../types/zoovioPet';

export type AdoptionPublisherType = 'owner' | 'clinic';
export type AdoptionStatus = 'disponible' | 'en_proceso' | 'adoptada' | 'retirada';
export type AdoptionContactMethod = 'none' | 'phone' | 'whatsapp' | 'both';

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
  contactConsent: boolean;
  contactPhone: string;
  contactMethod: AdoptionContactMethod;
  status: AdoptionStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export type AdoptionListingDraft = Omit<
  AdoptionListing,
  'id' | 'publisherUid' | 'clinicId' | 'clinicOwnerUid' | 'status' | 'createdAtIso' | 'updatedAtIso'
>;

export interface AdoptionFilters {
  query?: string;
  species?: PetSpecies | 'todas';
  city?: string;
  size?: AdoptionListing['size'] | 'todos';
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
  if (!draft.description.trim() || draft.description.trim().length < 20 || draft.description.trim().length > 1200) {
    return { valid: false, error: 'La descripción debe tener entre 20 y 1.200 caracteres.' };
  }
  if (draft.photoUrls.length > 5 || draft.photoUrls.some((url) => !isSafeImageUrl(url))) {
    return { valid: false, error: 'Usa hasta cinco enlaces de imagen HTTPS válidos.' };
  }
  if (draft.contactConsent) {
    if (draft.contactPhone.replace(/\D/g, '').length < 7) {
      return { valid: false, error: 'Incluye un teléfono válido para recibir consultas.' };
    }
    if (!['phone', 'whatsapp', 'both'].includes(draft.contactMethod)) {
      return { valid: false, error: 'Selecciona si prefieres llamadas, WhatsApp o ambos.' };
    }
  } else if (draft.contactPhone.trim() || draft.contactMethod !== 'none') {
    return { valid: false, error: 'No se puede publicar un teléfono sin autorizar expresamente su divulgación.' };
  }
  return { valid: true };
}

export function isSafeImageUrl(value: string): boolean {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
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
    .filter((listing) => !city || normalize(listing.city).includes(city))
    .filter((listing) => {
      if (!query) return true;
      const searchable = normalize([
        listing.petName, listing.species, listing.breed, listing.city,
        listing.department, listing.description, listing.publisherName,
      ].join(' '));
      return query.split(/\s+/).every((term) => searchable.includes(term));
    })
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export function canDisplayAdoptionContact(listing: Pick<AdoptionListing, 'contactConsent' | 'contactPhone' | 'contactMethod'>): boolean {
  return listing.contactConsent === true
    && listing.contactPhone.trim().length >= 7
    && listing.contactMethod !== 'none';
}
