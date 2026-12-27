import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LostPetReport } from '../types/zoovioPet';
import {
  filterNetworkCards,
  isNewNetworkAlert,
  suggestLostMatches,
  toLostNetworkCard,
  validateFoundPetInput,
  type FoundNetworkCard,
} from './lostPetNetwork';

const report: LostPetReport = {
  id: 'report_1234567890',
  petId: 'pet_secret_id',
  ownerId: 'owner_secret_uid',
  petName: 'Luna',
  species: 'Perro',
  breed: 'Criolla',
  photoUrl: 'https://example.com/luna.jpg',
  physicalTraits: 'Blanca con mancha café, collar azul',
  lostDate: '2026-12-25',
  lastSeenZone: 'Hayuelos, Fontibón, Bogotá',
  contactPhone: '3001234567',
  rewardNote: 'Recompensa',
  status: 'activo',
  createdAtIso: '2026-12-25T10:00:00.000Z',
  updatedAtIso: '2026-12-25T10:00:00.000Z',
};

const found: FoundNetworkCard = {
  id: 'found_1234567890',
  kind: 'encontrada',
  species: 'Perro',
  breed: 'Criolla',
  physicalTraits: 'Blanca con mancha café y collar azul',
  zone: 'Fontibón, Bogotá',
  photoUrl: '',
  contactPhone: '3109876543',
  notes: 'Está resguardada',
  reporterKind: 'vet',
  clinicName: 'Clínica Central',
  inClinic: true,
  status: 'activo',
  createdAtIso: '2026-12-26T09:00:00.000Z',
  updatedAtIso: '2026-12-26T09:00:00.000Z',
};

test('la tarjeta de red no expone ownerId ni petId', () => {
  const card = toLostNetworkCard(report);
  assert.ok(card);
  const serialized = JSON.stringify(card);
  assert.equal(serialized.includes('owner_secret_uid'), false);
  assert.equal(serialized.includes('pet_secret_id'), false);
  assert.equal(card.petName, 'Luna');
});

test('una alerta encontrada no entra al muro activo', () => {
  assert.equal(toLostNetworkCard({ ...report, status: 'encontrado' }), null);
});

test('filtro por zona sin tildes y por especie', () => {
  const lost = toLostNetworkCard(report)!;
  assert.equal(filterNetworkCards([lost, found], { query: 'fontibon' }).length, 2);
  assert.equal(filterNetworkCards([lost, found], { query: 'hayuelos' }).length, 1);
  assert.equal(filterNetworkCards([lost, found], { species: 'Gato' }).length, 0);
  assert.equal(filterNetworkCards([lost, found], { kind: 'encontrada' }).length, 1);
});

test('cruce sugerido exige especie y suma zona/señas, sin afirmar coincidencia', () => {
  const lost = toLostNetworkCard(report)!;
  const suggestions = suggestLostMatches(found, [lost]);
  assert.equal(suggestions.length, 1);
  assert.ok(suggestions[0].score >= 3);
  assert.ok(suggestions[0].reasons.includes('zona parecida'));
  const catFound = { ...found, species: 'Gato' as const };
  assert.equal(suggestLostMatches(catFound, [lost]).length, 0);
});

test('validación de mascota encontrada', () => {
  assert.equal(
    validateFoundPetInput({
      species: 'Perro', breed: '', physicalTraits: 'Blanca con collar', zone: 'Fontibón',
      photoUrl: '', contactPhone: '3001234567', notes: '', inClinic: false,
    }).valid,
    true,
  );
  assert.equal(
    validateFoundPetInput({
      species: 'Perro', breed: '', physicalTraits: 'x', zone: 'Fontibón',
      photoUrl: '', contactPhone: '3001234567', notes: '', inClinic: false,
    }).valid,
    false,
  );
});

test('indicador de alerta nueva de 72 horas', () => {
  const now = new Date('2026-12-26T10:00:00.000Z');
  assert.equal(isNewNetworkAlert('2026-12-25T10:00:00.000Z', now), true);
  assert.equal(isNewNetworkAlert('2026-12-20T10:00:00.000Z', now), false);
});
