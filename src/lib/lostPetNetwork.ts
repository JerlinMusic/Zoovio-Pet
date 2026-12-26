import type { LostPetReport, PetSpecies } from '../types/zoovioPet';
import { sanitizeLostPetPublicCard } from './zoovioPet';

/**
 * Red de mascotas extraviadas: proyecciones seguras para el muro comunitario.
 * Las tarjetas NUNCA incluyen ownerId, petId, correo, dirección exacta ni
 * datos clínicos; solo lo que el propietario ya publicó en su alerta segura.
 */

export type LostNetworkRole = 'owner' | 'vet' | 'store';

export interface LostNetworkCard {
  id: string;
  kind: 'extraviada';
  petName: string;
  species: PetSpecies;
  breed: string;
  photoUrl: string;
  physicalTraits: string;
  lostDate: string;
  lastSeenZone: string;
  contactPhone: string;
  rewardNote: string;
  status: 'activo';
  createdAtIso: string;
  updatedAtIso: string;
}

export interface FoundPetDraft {
  species: PetSpecies;
  breed: string;
  physicalTraits: string;
  zone: string;
  photoUrl: string;
  contactPhone: string;
  notes: string;
  inClinic: boolean;
}

export interface FoundNetworkCard {
  id: string;
  kind: 'encontrada';
  species: PetSpecies;
  breed: string;
  physicalTraits: string;
  zone: string;
  photoUrl: string;
  contactPhone: string;
  notes: string;
  reporterKind: LostNetworkRole;
  clinicName: string;
  inClinic: boolean;
  status: 'activo';
  createdAtIso: string;
  updatedAtIso: string;
}

export type NetworkCard = LostNetworkCard | FoundNetworkCard;

export function toLostNetworkCard(report: LostPetReport): LostNetworkCard | null {
  if (report.status !== 'activo') return null;
  const safe = sanitizeLostPetPublicCard(report);
  return {
    id: safe.id,
    kind: 'extraviada',
    petName: safe.petName,
    species: safe.species,
    breed: safe.breed,
    photoUrl: safe.photoUrl,
    physicalTraits: safe.physicalTraits,
    lostDate: safe.lostDate,
    lastSeenZone: safe.lastSeenZone,
    contactPhone: safe.contactPhone,
    rewardNote: safe.rewardNote,
    status: 'activo',
    createdAtIso: report.createdAtIso,
    updatedAtIso: report.updatedAtIso,
  };
}

export function validateFoundPetInput(draft: FoundPetDraft): { valid: boolean; error?: string } {
  if (!draft.zone.trim() || draft.zone.trim().length < 3) {
    return { valid: false, error: 'Indica la ciudad, barrio o zona aproximada donde encontraste a la mascota.' };
  }
  if (!draft.physicalTraits.trim() || draft.physicalTraits.trim().length < 6) {
    return { valid: false, error: 'Describe las señas visibles (color, tamaño, collar, marcas) sin datos sensibles.' };
  }
  if (!draft.contactPhone.trim() || draft.contactPhone.trim().length < 7) {
    return { valid: false, error: 'Incluye un teléfono de contacto para que el propietario te ubique.' };
  }
  return { valid: true };
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(text: string): Set<string> {
  return new Set(normalize(text).split(' ').filter((t) => t.length >= 3));
}

export interface NetworkFilter {
  query?: string;
  species?: PetSpecies | 'todas';
  kind?: 'todas' | 'extraviada' | 'encontrada';
}

export function filterNetworkCards(cards: NetworkCard[], filter: NetworkFilter): NetworkCard[] {
  const q = normalize(filter.query || '');
  return cards
    .filter((card) => {
      if (filter.kind && filter.kind !== 'todas' && card.kind !== filter.kind) return false;
      if (filter.species && filter.species !== 'todas' && card.species !== filter.species) return false;
      if (!q) return true;
      const zone = card.kind === 'extraviada' ? card.lastSeenZone : card.zone;
      const name = card.kind === 'extraviada' ? card.petName : '';
      const haystack = normalize(`${name} ${card.species} ${card.breed} ${zone} ${card.physicalTraits}`);
      return q.split(' ').every((word) => haystack.includes(word));
    })
    .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
}

export interface MatchSuggestion {
  card: LostNetworkCard;
  score: number;
  reasons: string[];
}

/**
 * Cruce SUGERIDO entre una mascota encontrada y alertas activas.
 * Nunca afirma coincidencia: el propietario confirma siempre.
 */
export function suggestLostMatches(found: FoundNetworkCard, lostCards: LostNetworkCard[]): MatchSuggestion[] {
  const foundZone = tokens(found.zone);
  const foundTraits = tokens(`${found.breed} ${found.physicalTraits}`);
  return lostCards
    .filter((card) => card.species === found.species)
    .map((card) => {
      const reasons: string[] = ['misma especie'];
      let score = 1;
      const zoneHit = [...tokens(card.lastSeenZone)].some((t) => foundZone.has(t));
      if (zoneHit) {
        score += 2;
        reasons.push('zona parecida');
      }
      const traitHits = [...tokens(`${card.breed} ${card.physicalTraits}`)].filter((t) => foundTraits.has(t));
      if (traitHits.length > 0) {
        score += Math.min(3, traitHits.length);
        reasons.push('señas parecidas');
      }
      return { card, score, reasons };
    })
    .filter((s) => s.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

export function isNewNetworkAlert(createdAtIso: string, now = new Date()): boolean {
  const created = Date.parse(createdAtIso);
  if (!Number.isFinite(created)) return false;
  return now.getTime() - created <= 72 * 60 * 60 * 1000;
}
