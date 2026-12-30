import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicAdoptionProjection,
  canTransitionAdoptionStatus,
  isAdoptionVisible,
  normalizeExternalContact,
  validateAdoptionListingInput,
} from './domain.ts';

describe('Zoovio Adopta domain', () => {
  it('only exposes available and in-process listings', () => {
    assert.equal(isAdoptionVisible('disponible'), true);
    assert.equal(isAdoptionVisible('en_proceso'), true);
    assert.equal(isAdoptionVisible('adoptada'), false);
    assert.equal(isAdoptionVisible('retirada'), false);
  });

  it('keeps external contact in a private record, not in the public projection', () => {
    const publicListing = buildPublicAdoptionProjection({
      id: 'listing_1', status: 'disponible', petName: 'Luna', species: 'Gato',
      ageLabel: '2 años', sex: 'Hembra', size: 'Pequeño', city: 'Bogotá',
      department: 'Cundinamarca', description: 'Gata tranquila que busca hogar responsable.',
      photoStoragePaths: ['adoption/u1/p1.webp'], healthSummary: 'Valoración veterinaria reciente.',
      sterilization: 'si', vaccination: 'al_dia', publisherType: 'owner',
      publisherDisplayName: 'Responsable Zoovio', createdAtIso: '2026-12-30T00:00:00.000Z',
      updatedAtIso: '2026-12-30T00:00:00.000Z', expiresAtIso: '2027-01-29T00:00:00.000Z',
    }, true);
    assert.equal(publicListing.hasExternalContact, true);
    assert.equal('publisherUid' in publicListing, false);
    assert.equal('externalContact' in publicListing, false);
    assert.equal('phone' in publicListing, false);
  });

  it('requires international phone format when external contact is voluntarily shared', () => {
    assert.equal(normalizeExternalContact({ channel: 'whatsapp', value: '+57 300 123 4567' })?.value, '+573001234567');
    assert.throws(() => normalizeExternalContact({ channel: 'telefono', value: '3001234567' }), /ADOPTION_INVALID_EXTERNAL_CONTACT/);
  });

  it('validates required content, image count and controlled storage paths', () => {
    const valid = {
      petName: 'Luna', species: 'Gato' as const, ageLabel: '2 años', sex: 'Hembra' as const,
      size: 'Pequeño' as const, city: 'Bogotá', department: 'Cundinamarca',
      description: 'Gata tranquila que busca un hogar responsable y seguro.',
      photoStoragePaths: ['adoption/u1/p1.webp'],
    };
    assert.equal(validateAdoptionListingInput(valid).petName, 'Luna');
    assert.throws(() => validateAdoptionListingInput({ ...valid, photoStoragePaths: ['../../private.jpg'] }), /ADOPTION_INVALID_PHOTO_PATH/);
    assert.throws(() => validateAdoptionListingInput({ ...valid, description: 'Corta' }), /ADOPTION_DESCRIPTION_TOO_SHORT/);
  });

  it('prevents reopening a listing after adoption or withdrawal', () => {
    assert.equal(canTransitionAdoptionStatus('disponible', 'en_proceso'), true);
    assert.equal(canTransitionAdoptionStatus('en_proceso', 'disponible'), true);
    assert.equal(canTransitionAdoptionStatus('disponible', 'adoptada'), true);
    assert.equal(canTransitionAdoptionStatus('adoptada', 'disponible'), false);
    assert.equal(canTransitionAdoptionStatus('retirada', 'disponible'), false);
  });
});
