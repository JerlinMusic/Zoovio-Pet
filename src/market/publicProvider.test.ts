import assert from 'node:assert/strict';
import test from 'node:test';
import { toPublicProvider, type MarketProviderRecord } from './types.ts';

const provider: MarketProviderRecord = {
  id: 'internal-firestore-provider-document-id',
  publicStoreId: 'store_public_opaque_1234567890',
  ownerUid: 'private-firebase-uid',
  commercialName: 'Tienda de prueba',
  vendorType: 'comercio_aliado',
  description: 'Comercio aliado de prueba.',
  city: 'Bogotá',
  neighborhood: 'Chapinero',
  specialty: 'Bienestar animal',
  categories: ['alimentacion'],
  species: ['perro'],
  status: 'aprobado',
  nit: '900123456',
  contactName: 'Contacto privado',
  contactEmail: 'privado@example.test',
  contactPhone: '3000000000',
  address: 'Dirección privada',
  reviewedByUid: 'private-admin-uid',
  reviewNotes: 'Nota interna',
  createdAtIso: '2026-01-01T00:00:00.000Z',
  updatedAtIso: '2026-01-02T00:00:00.000Z',
};

test('public provider projection omits ownerUid field and private contact data', () => {
  const result = toPublicProvider(provider);
  assert.equal(result.id, provider.publicStoreId);
  assert.notEqual(result.id, provider.id);
  assert.equal(result.commercialName, provider.commercialName);
  assert.equal('ownerUid' in result, false);
  assert.equal('nit' in result, false);
  assert.equal('contactName' in result, false);
  assert.equal('contactEmail' in result, false);
  assert.equal('contactPhone' in result, false);
  assert.equal('address' in result, false);
  assert.equal('reviewedByUid' in result, false);
  assert.equal('reviewNotes' in result, false);
});
