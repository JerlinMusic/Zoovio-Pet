import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdoptionMailtoHref,
  buildAdoptionThreadId,
  buildWhatsappHref,
  canDisplayAdoptionContact,
  canDisplayEmailContact,
  canDisplayWhatsappContact,
  classifyExternalContact,
  estimateAdoptionPhotosBytes,
  filterAdoptionListings,
  MAX_ADOPTION_FILE_BYTES,
  MAX_ADOPTION_TOTAL_PHOTOS_DATA_URL_LENGTH,
  promotePrimaryPhoto,
  resolveEffectiveAdoptionContacts,
  validateAdoptionDraft,
  validateAdoptionPhotoFile,
  validateAdoptionPrivateContact,
  type AdoptionListing,
  type AdoptionListingDraft,
  type AdoptionPrivateContact,
} from './adoptionNetwork.ts';

const baseDraft: AdoptionListingDraft = {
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
  photoUrls: ['data:image/jpeg;base64,/9j/4AAQSkZJRg=='],
  whatsappConsent: false,
  whatsappPhone: '',
  emailConsent: false,
  contactEmail: '',
};

const listing = (overrides: Partial<AdoptionListing> = {}): AdoptionListing => ({
  id: 'adoption_luna_001',
  publisherType: 'owner',
  publisherUid: 'owner_1',
  clinicId: '',
  clinicOwnerUid: '',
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
  photoUrls: ['data:image/jpeg;base64,/9j/4AAQSkZJRg=='],
  status: 'disponible',
  createdAtIso: '2026-12-30T10:00:00.000Z',
  updatedAtIso: '2026-12-30T10:00:00.000Z',
  ...overrides,
});

const privateContact = (overrides: Partial<AdoptionPrivateContact> = {}): AdoptionPrivateContact => ({
  listingId: 'adoption_luna_001',
  publisherUid: 'owner_1',
  clinicId: '',
  clinicOwnerUid: '',
  whatsappConsent: false,
  whatsappPhone: '',
  emailConsent: false,
  contactEmail: '',
  createdAtIso: '2026-12-30T10:00:00.000Z',
  updatedAtIso: '2026-12-30T10:00:00.000Z',
  ...overrides,
});

test('accepts owner and clinic publications without external contact channels', () => {
  assert.deepEqual(validateAdoptionDraft(baseDraft), { valid: true });
  assert.deepEqual(validateAdoptionDraft({ ...baseDraft, publisherType: 'clinic', publisherName: 'Clínica Norte' }), { valid: true });
});

test('enforces explicit independent consent for WhatsApp and email', () => {
  assert.equal(validateAdoptionDraft({ ...baseDraft, whatsappConsent: true, whatsappPhone: '+57 300 123 4567' }).valid, true);
  assert.equal(validateAdoptionDraft({ ...baseDraft, whatsappConsent: false, whatsappPhone: '+57 300 123 4567' }).valid, false);
  assert.equal(validateAdoptionDraft({ ...baseDraft, emailConsent: true, contactEmail: 'adopciones@clinica.org' }).valid, true);
  assert.equal(validateAdoptionDraft({ ...baseDraft, emailConsent: false, contactEmail: 'adopciones@clinica.org' }).valid, false);
  assert.equal(validateAdoptionDraft({ ...baseDraft, emailConsent: true, contactEmail: 'correo-invalido' }).valid, false);
  assert.equal(validateAdoptionPrivateContact({
    whatsappConsent: true,
    whatsappPhone: '123',
    emailConsent: false,
    contactEmail: '',
  }).valid, false);
});

test('hides contacts immediately when consent is revoked and respects legacy records', () => {
  const active = privateContact({
    whatsappConsent: true,
    whatsappPhone: '+573001234567',
    emailConsent: true,
    contactEmail: 'contacto@refugio.org',
  });
  assert.equal(canDisplayWhatsappContact(active), true);
  assert.equal(canDisplayEmailContact(active), true);
  assert.deepEqual(resolveEffectiveAdoptionContacts(listing(), active), {
    whatsappPhone: '+573001234567',
    contactEmail: 'contacto@refugio.org',
    legacyPhoneOnly: '',
  });

  const revoked = privateContact({
    whatsappConsent: false,
    whatsappPhone: '+573001234567',
    emailConsent: false,
    contactEmail: 'contacto@refugio.org',
  });
  assert.equal(canDisplayWhatsappContact(revoked), false);
  assert.equal(canDisplayEmailContact(revoked), false);
  assert.deepEqual(resolveEffectiveAdoptionContacts(listing(), revoked), {
    whatsappPhone: '',
    contactEmail: '',
    legacyPhoneOnly: '',
  });

  assert.equal(canDisplayAdoptionContact(listing({ contactConsent: false, contactPhone: '+573001234567', contactMethod: 'whatsapp' })), false);
});

test('validates 1 to 3 photos, rejects 4th photo, invalid formats and >5 MB files', () => {
  const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  assert.equal(validateAdoptionDraft({ ...baseDraft, photoUrls: [jpg] }).valid, true);
  assert.equal(validateAdoptionDraft({ ...baseDraft, photoUrls: [jpg, jpg] }).valid, true);
  assert.equal(validateAdoptionDraft({ ...baseDraft, photoUrls: [jpg, jpg, jpg] }).valid, true);
  assert.equal(validateAdoptionDraft({ ...baseDraft, photoUrls: [jpg, jpg, jpg, jpg] }).valid, false);
  assert.equal(validateAdoptionDraft({ ...baseDraft, photoUrls: ['http://example.org/luna.jpg'] }).valid, false);
  assert.equal(validateAdoptionDraft({ ...baseDraft, photoUrls: ['data:image/svg+xml;base64,PHN2Zz4='] }).valid, false);

  assert.equal(validateAdoptionPhotoFile({ type: 'image/jpeg', size: 1024 }).valid, true);
  assert.equal(validateAdoptionPhotoFile({ type: 'image/png', size: 1024 }).valid, true);
  assert.equal(validateAdoptionPhotoFile({ type: 'image/webp', size: MAX_ADOPTION_FILE_BYTES }).valid, true);
  assert.equal(validateAdoptionPhotoFile({ type: 'image/webp', size: MAX_ADOPTION_FILE_BYTES + 1 }).valid, false);
  assert.equal(validateAdoptionPhotoFile({ type: 'application/pdf', size: 1024 }).valid, false);
  assert.equal(validateAdoptionPhotoFile({ type: 'image/jpeg', size: 0 }).valid, false);
});

test('enforces combined photo payload cap and estimates photo bytes accurately', () => {
  const bigChunk = `data:image/jpeg;base64,${'A'.repeat(170_000)}`;
  assert.equal(estimateAdoptionPhotosBytes([bigChunk, bigChunk]), bigChunk.length * 2);
  assert.equal(validateAdoptionDraft({ ...baseDraft, photoUrls: [bigChunk, bigChunk] }).valid, true);
  assert.equal(estimateAdoptionPhotosBytes([bigChunk, bigChunk, bigChunk]) > MAX_ADOPTION_TOTAL_PHOTOS_DATA_URL_LENGTH, true);
  assert.equal(validateAdoptionDraft({ ...baseDraft, photoUrls: [bigChunk, bigChunk, bigChunk] }).valid, false);
});

test('promotes selected photo to primary position without losing others', () => {
  assert.deepEqual(promotePrimaryPhoto(['p1', 'p2', 'p3'], 2), ['p3', 'p1', 'p2']);
  assert.deepEqual(promotePrimaryPhoto(['p1', 'p2', 'p3'], 0), ['p1', 'p2', 'p3']);
  assert.deepEqual(promotePrimaryPhoto(['p1', 'p2'], 5), ['p1', 'p2']);
});

test('builds deterministic chat thread IDs and safe contact links', () => {
  const idA = buildAdoptionThreadId('listing_123', 'user_abc');
  const idB = buildAdoptionThreadId('listing_123', 'user_abc');
  assert.equal(idA, idB);
  assert.equal(idA, 'adopt_listing_123_user_abc');

  assert.match(buildWhatsappHref('+57 300 123 4567', 'Luna'), /^https:\/\/wa\.me\/573001234567\?text=/);
  assert.match(buildAdoptionMailtoHref('adopciones@clinica.org', 'Luna'), /^mailto:adopciones@clinica\.org\?subject=/);
  assert.equal(buildAdoptionMailtoHref('javascript:alert(1)', 'Luna'), '');
  assert.deepEqual(classifyExternalContact('javascript:alert(1)'), {
    kind: 'text',
    label: 'javascript:alert(1)',
  });
});

test('filters available or in-process listings, hides adopted/withdrawn, and supports size/location/search filters', () => {
  const items = [
    listing({ id: 'adoption_luna_001', petName: 'Luna', size: 'Mediano', createdAtIso: '2026-12-30T10:00:00.000Z' }),
    listing({ id: 'adoption_max_002', petName: 'Max', city: 'Medellín', department: 'Antioquia', size: 'Grande', status: 'en_proceso', createdAtIso: '2026-12-30T11:00:00.000Z' }),
    listing({ id: 'adoption_nala_003', petName: 'Nala', status: 'adoptada', createdAtIso: '2026-12-30T11:30:00.000Z' }),
    listing({ id: 'adoption_rocky_004', petName: 'Rocky', status: 'retirada', createdAtIso: '2026-12-30T11:45:00.000Z' }),
    listing({ id: 'adoption_bella_005', petName: 'Bella', species: 'Gato', size: 'Pequeño', createdAtIso: '2026-12-30T12:00:00.000Z' }),
  ];

  assert.deepEqual(filterAdoptionListings(items).map((item) => item.id), [
    'adoption_bella_005', 'adoption_max_002', 'adoption_luna_001',
  ]);
  assert.deepEqual(filterAdoptionListings(items, { species: 'Perro', city: 'bogotá' }).map((item) => item.id), [
    'adoption_luna_001',
  ]);
  assert.deepEqual(filterAdoptionListings(items, { size: 'Grande', city: 'antioquia' }).map((item) => item.id), [
    'adoption_max_002',
  ]);
  assert.deepEqual(filterAdoptionListings(items, { query: 'max medellin' }).map((item) => item.id), [
    'adoption_max_002',
  ]);
});
