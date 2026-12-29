import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advancePetBotTask,
  buildAuditSummary,
  detectPetBotTaskIntent,
  parseCopAmount,
  parseDurationMinutes,
  parseStockCount,
  resolveIsoDateFromText,
  startPetBotTask,
  type PetBotAgentContext,
} from './petbotAgent.ts';

const ownerContext: PetBotAgentContext = {
  roleMode: 'owner',
  owner: {
    activePetId: 'pet_1',
    activePetName: 'Luna',
    pets: [
      {
        id: 'pet_1',
        name: 'Luna',
        species: 'Perro',
        completenessPercent: 65,
        missingFields: ['Color / pelaje', 'Clínica habitual'],
        vaccineAlerts: ['Rabia próxima a vencer'],
      },
    ],
    knownClinics: ['Clínica Patitas', 'Vet Central'],
  },
};

const storeContext: PetBotAgentContext = {
  roleMode: 'store',
  store: {
    providerId: 'prov_1',
    commercialName: 'Huella Feliz',
    city: 'Bogotá',
    categories: [
      { id: 'alimentacion', name: 'Alimentación' },
      { id: 'accesorios', name: 'Accesorios' },
    ],
    products: [
      {
        id: 'prd_1',
        name: 'Collar reflejante',
        categoryId: 'accesorios',
        priceCop: 32000,
        stock: 2,
        publicationStatus: 'borrador',
        description: 'Corto',
      },
      {
        id: 'prd_2',
        name: 'Concentrado Premium 2 kg',
        categoryId: 'alimentacion',
        priceCop: 68000,
        stock: 15,
        publicationStatus: 'publicado',
        description: 'Fórmula completa para perros adultos de todas las razas.',
      },
    ],
  },
};

const vetContext: PetBotAgentContext = {
  roleMode: 'vet',
  vet: {
    clinicId: 'cli_1',
    clinicName: 'Clínica Patitas',
    activePatientId: 'pet_1',
    canCreateService: true,
    patients: [
      {
        petId: 'pet_1',
        petName: 'Luna',
        species: 'Perro',
        weightKg: 12.5,
        allergies: ['Pollo'],
        canReadEmr: true,
        canWriteConsultation: true,
      },
      {
        petId: 'pet_2',
        petName: 'Milo',
        species: 'Gato',
        missingClinicalFields: ['Peso registrado'],
        canReadEmr: true,
        canWriteConsultation: false,
      },
    ],
  },
};

test('date, COP price, stock, and duration parsers extract natural language values', () => {
  const fixedNow = new Date('2026-12-29T12:00:00.000Z');
  assert.equal(resolveIsoDateFromText('hoy', fixedNow), '2026-12-29');
  assert.equal(resolveIsoDateFromText('mañana', fixedNow), '2026-12-30');
  assert.equal(resolveIsoDateFromText('2027-01-15', fixedNow), '2027-01-15');
  assert.equal(parseCopAmount('$45.000'), 45000);
  assert.equal(parseCopAmount('precio 85 mil'), 85000);
  assert.equal(parseStockCount('12 unidades en stock'), 12);
  assert.equal(parseDurationMinutes('1.5 horas'), 90);
  assert.equal(parseDurationMinutes('45 min'), 45);
});

test('strict role isolation prevents cross-module task detection and execution', () => {
  assert.equal(detectPetBotTaskIntent('crear producto nuevo', 'owner', ownerContext), null);
  assert.equal(detectPetBotTaskIntent('preparar consulta soap', 'owner', ownerContext), null);
  assert.equal(detectPetBotTaskIntent('agendar cita veterinaria', 'store', storeContext), null);
  assert.equal(detectPetBotTaskIntent('preparar consulta soap', 'store', storeContext), null);
  assert.equal(detectPetBotTaskIntent('crear producto nuevo', 'vet', vetContext), null);

  const blocked = startPetBotTask('store_create_product', 'crear producto', ownerContext);
  assert.equal(blocked.cancelled, true);
  assert.equal(blocked.task.phase, 'cancelado');
  assert.equal(blocked.readyToExecute, false);
});

test('owner reminder multi-step workflow validates and only executes on explicit confirmation', () => {
  const start = startPetBotTask('owner_create_reminder', 'recordarme vacuna mañana', ownerContext);
  assert.equal(start.cancelled, false);
  assert.equal(start.task.values.category, 'vacuna');
  assert.ok(start.task.values.date);
  assert.equal(start.readyToExecute, false);

  const step1 = advancePetBotTask(start.task, 'Refuerzo antirrábica');
  assert.equal(step1.readyToExecute, false);

  const step2 = advancePetBotTask(step1.task, 'omitir');
  assert.equal(step2.task.phase, 'validar');
  assert.equal(step2.readyToExecute, false);

  const confirm = advancePetBotTask(step2.task, 'confirmar');
  assert.equal(confirm.readyToExecute, true);
  assert.equal(confirm.task.phase, 'ejecutar');
});

test('cancelar aborts active task cleanly without executing', () => {
  const start = startPetBotTask('store_create_product', 'crear producto "Arnés azul" $55.000', storeContext);
  assert.equal(start.task.values.name, 'Arnés azul');
  assert.equal(start.task.values.priceCop, '55000');

  const cancelled = advancePetBotTask(start.task, 'cancelar');
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.readyToExecute, false);
  assert.equal(cancelled.task.phase, 'cancelado');
});

test('store catalog audit detects incomplete products and exposes actionable fix items', () => {
  const audit = buildAuditSummary('store_catalog_audit', storeContext);
  assert.equal(audit.items.length, 1);
  assert.equal(audit.items[0].id, 'prd_1');
  assert.equal(audit.items[0].actionKind, 'store_update_product');
  assert.equal(audit.items[0].actionSeedValues?.productId, 'prd_1');
});

test('vet consultation draft enforces write permission and mandatory confirmation gate', () => {
  const start = startPetBotTask('vet_draft_consultation', 'preparar consulta de control para Luna hoy', vetContext);
  assert.equal(start.task.requiresClinicalReview, true);
  assert.equal(start.task.values.petId, 'pet_1');
  assert.equal(start.task.values.consultationType, 'control');
  assert.equal(start.readyToExecute, false);
  // Milo lacks write permission so must not be offered as target option
  const petField = start.task.fields.find((f) => f.key === 'petId');
  assert.ok(petField?.options?.some((o) => o.value === 'pet_1'));
  assert.ok(!petField?.options?.some((o) => o.value === 'pet_2'));

  const s1 = advancePetBotTask(start.task, 'Control post vacunación');
  const s2 = advancePetBotTask(s1.task, 'Constantes normales');
  const s3 = advancePetBotTask(s2.task, 'omitir');
  assert.equal(s3.task.phase, 'validar');
  assert.equal(s3.readyToExecute, false);
  assert.match(s3.reply, /revisión y firma/i);

  const confirmed = advancePetBotTask(s3.task, 'confirmar');
  assert.equal(confirmed.readyToExecute, true);
});
