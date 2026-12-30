import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDisplayAdoptionContact,
  filterAdoptionListings,
  validateAdoptionDraft,
  type AdoptionListing,
  type AdoptionListingDraft,
} from './adoptionNetwork';

const draft: AdoptionListingDraft = {
  publisherType: 'owner',
  publisherName: 'María',
  petName: 'Luna',
  species: 'Perro',
  breed: 'Criolla',
  ageText: '2 años',
  sex: 'Hembra',
  size: 'Mediano',
  city: 'Bogotá',
  department: 'Cundinamarca',
  description: 'Es una perrita tranquila, sociable y busca un hogar responsable.',
  healthSummary: 'Vacunación reportada al día.',
  photoUrls: ['https://images.example.org/luna.webp'],
  contactConsent: true,
  contactPhone: '+573001234567',
  contactMethod: 'whatsapp',
};

const listing = (overrides: Partial<AdoptionListing> = {}): AdoptionListing => ({
  id: 'adoption_luna_001',
  publisherUid: 'owner_1',
  clinicId: '',
  clinicOwnerUid: '',
  status: 'disponible',
  createdAtIso: '2026-12-30T10:00:00.000Z',
  updatedAtIso: '2026-12-30T10:00:00.000Z',
  ...draft,
  ...overrides,
});

test('accepts a valid owner adoption listing with explicitly shared WhatsApp', () => {
  assert.deepEqual(validateAdoptionDraft(draft), { valid: true });
  assert.equal(canDisplayAdoptionContact(listing()), true);
});

test('does not allow a phone number to be published without explicit consent', () => {
  assert.equal(validateAdoptionDraft({
    ...draft, contactConsent: false, contactPhone: '', contactMethod: 'none',
  }).valid, true);
  assert.equal(validateAdoptionDraft({
    ...draft, contactConsent: false,
  }).valid, false);
  assert.equal(canDisplayAdoptionContact(listing({ contactConsent: false })), false);
});

test('rejects insecure image URLs and excessive image count', () => {
  assert.equal(validateAdoptionDraft({ ...draft, photoUrls: ['http://example.org/luna.jpg'] }).valid, false);
  assert.equal(validateAdoptionDraft({ ...draft, photoUrls: Array(6).fill('https://example.org/pet.jpg') }).valid, false);
});

test('filters only available or in-process listings and supports search filters', () => {
  const items = [
    listing(),
    listing({ id: 'adoption_max_002', petName: 'Max', city: 'Medellín', status: 'en_proceso' }),
    listing({ id: 'adoption_nala_003', petName: 'Nala', status: 'adoptada' }),
    listing({ id: 'adoption_bella_004', petName: 'Bella', species: 'Gato' }),
  ];
  assert.deepEqual(filterAdoptionListings(items).map((item) => item.id), [
    'adoption_bella_004', 'adoption_max_002', 'adoption_luna_001',
  ]);
  assert.deepEqual(filterAdoptionListings(items, { species: 'Perro', city: 'bogotá' }).map((item) => item.id), [
    'adoption_luna_001',
  ]);
  assert.deepEqual(filterAdoptionListings(items, { query: 'max medellin' }).map((item) => item.id), [
    'adoption_max_002',
  ]);
});
