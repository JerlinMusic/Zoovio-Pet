import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isLiveQrAccessToken,
  isValidQrTokenId,
  qrAccessRequiresAuthentication,
  toAuthorizedQrPassport,
  toPublicLimitedQrPassport,
} from './qrPassportAccess.ts';

const TOKEN_ID = 'qr_public_e2e_token_0001';

const sensitiveFixture = {
  tokenId: TOKEN_ID,
  petId: 'pet_secret',
  ownerId: 'owner_secret_uid',
  passportCode: 'PP-CO-LUNA-2026',
  accessLevel: 'publico_limitado',
  recipientLabel: 'Collar QR',
  revoked: false,
  expiresAtIso: '2029-12-31T00:00:00.000Z',
  petName: 'Luna',
  petSpecies: 'Perro',
  petBreed: 'Golden Retriever',
  petSex: 'Hembra',
  petBirthDate: '2022-05-10',
  petWeightLabel: '24 kg',
  petPhotoUrl: 'https://example.test/luna.jpg',
  physicalTraits: 'Mancha blanca en pata izquierda',
  microchip: '900111222333444',
  habitualClinic: 'Clínica Veterinaria Alfa · 6015550101',
  emergencyContactLine: 'Carlos (Tutor) +573001234567',
  allergiesSummary: ['Penicilina'],
  chronicSummary: ['Dermatitis atópica'],
  medicationsSummary: ['Oclacitinib 16mg'],
  vaccinesSummary: ['Rabia 2026'],
  recentClinicalSummary: ['Consulta general 2026-11-10'],
  createdByName: 'Tutor E2E',
  publicVisibility: {
    showPhoto: true,
    showPhysicalTraits: true,
    showEmergencyContact: true,
    showAllergies: true,
    showHabitualClinic: true,
    showLostBanner: true,
  },
};

test('QR token identifiers shorter than 16 characters are rejected', () => {
  assert.equal(isValidQrTokenId('corto'), false);
  assert.equal(isValidQrTokenId(TOKEN_ID), true);
});

test('cuidador and veterinario QR access requires authentication', () => {
  assert.equal(qrAccessRequiresAuthentication('publico_limitado'), false);
  assert.equal(qrAccessRequiresAuthentication('cuidador'), true);
  assert.equal(qrAccessRequiresAuthentication('veterinario'), true);
});

test('public QR redemption omits ownerId, petId, microchip, and clinical history', () => {
  const payload = toPublicLimitedQrPassport(TOKEN_ID, sensitiveFixture);
  assert.equal('ownerId' in payload, false);
  assert.equal('petId' in payload, false);
  assert.equal(payload.microchip, '');
  assert.deepEqual(payload.chronicSummary, []);
  assert.deepEqual(payload.medicationsSummary, []);
  assert.deepEqual(payload.vaccinesSummary, []);
  assert.deepEqual(payload.recentClinicalSummary, []);
  assert.equal(payload.petName, 'Luna');
  assert.equal(payload.allergiesSummary[0], 'Penicilina');
  assert.equal(JSON.stringify(payload).includes('owner_secret_uid'), false);
  assert.equal(JSON.stringify(payload).includes('pet_secret'), false);
  assert.equal(JSON.stringify(payload).includes('900111222333444'), false);
  assert.equal(JSON.stringify(payload).includes('Oclacitinib'), false);
});

test('authorized caregiver redemption still omits owner identifiers for non-owners', () => {
  const payload = toAuthorizedQrPassport(
    TOKEN_ID,
    { ...sensitiveFixture, accessLevel: 'cuidador' },
    { includeOwnerIdentifiers: false }
  );
  assert.equal(payload.ownerId, '');
  assert.equal(payload.petId, '');
  assert.equal(payload.microchip, '900111222333444');
  assert.equal(payload.medicationsSummary[0], 'Oclacitinib 16mg');
  assert.deepEqual(payload.recentClinicalSummary, []);
});

test('revoked or expired QR tokens are not live', () => {
  assert.equal(isLiveQrAccessToken({ revoked: true, expiresAtIso: '2029-12-31T00:00:00.000Z' }), false);
  assert.equal(isLiveQrAccessToken({ revoked: false, expiresAtIso: '2020-01-01T00:00:00.000Z' }), false);
  assert.equal(isLiveQrAccessToken({ revoked: false, expiresAtIso: '2029-12-31T00:00:00.000Z' }), true);
});
