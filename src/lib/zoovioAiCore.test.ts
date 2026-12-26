import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildPersonalizedPetBotGreeting,
  formatPetListLabel,
  getPetBotQuickPrompts,
  PETBOT_WELCOME_BY_LANG,
} from './petbot.ts';
import {
  createZoovioAiCore,
  validateAiTextInput,
} from './zoovioAiCore.ts';

test('PETBOT_WELCOME_BY_LANG uses PetBot IA / PetBot AI without 2.0 suffix', () => {
  for (const text of Object.values(PETBOT_WELCOME_BY_LANG)) {
    assert.equal(/2\.0/.test(text), false, `Found 2.0 in welcome text: ${text}`);
  }
  assert.match(PETBOT_WELCOME_BY_LANG.es, /PetBot IA/);
  assert.match(PETBOT_WELCOME_BY_LANG.en, /PetBot AI/);
});

test('buildPersonalizedPetBotGreeting personalizes owner greeting with authorized history', () => {
  const greeting = buildPersonalizedPetBotGreeting({
    roleMode: 'owner',
    language: 'es',
    userDisplayName: 'Carlos Pérez',
    historyAuthorized: true,
    context: {
      portalMode: 'owner',
      activePet: {
        id: 'pet-1',
        name: 'Luna',
        species: 'Canino',
        breed: 'Labrador',
        sex: 'Hembra',
        age: '3 años',
        weight: '22 kg',
        microchip: '',
        neutered: true,
        completenessPercent: 90,
        missingFields: [],
        allergies: [],
        noKnownAllergies: false,
        chronicConditions: [],
        permanentMedications: [],
        vaccineAlerts: ['Rabia próxima'],
        passportCode: 'ZV-1',
        habitualClinic: 'Clínica Norte',
        recentEntries: [],
      },
      activeMedications: [
        { petName: 'Luna', medicationName: 'Omega 3', dosage: '1 tab', timesPerDay: 1, status: 'activo' },
      ],
      upcomingAppointments: [
        {
          petName: 'Luna',
          clinicName: 'Clínica Norte',
          reason: 'Control',
          date: '2026-12-30',
          time: '10:00',
          status: 'confirmada',
        },
      ],
    },
  });

  assert.match(greeting, /Carlos/);
  assert.match(greeting, /PetBot IA/);
  assert.match(greeting, /Luna/);
  assert.match(greeting, /1 alerta\(s\) de vacunación/);
  assert.match(greeting, /1 tratamiento\(s\) activo\(s\)/);
  assert.match(greeting, /2026-12-30/);
  assert.equal(/2\.0/.test(greeting), false);
});

test('buildPersonalizedPetBotGreeting does not leak clinical summary when owner history is not authorized', () => {
  const greeting = buildPersonalizedPetBotGreeting({
    roleMode: 'owner',
    language: 'es',
    userDisplayName: 'Ana Gómez',
    historyAuthorized: false,
    context: {
      portalMode: 'owner',
      activePet: {
        id: 'pet-2',
        name: 'Milo',
        species: 'Felino',
        breed: 'Mestizo',
        sex: 'Macho',
        age: '2 años',
        weight: '4 kg',
        microchip: '',
        neutered: true,
        completenessPercent: 75,
        missingFields: [],
        allergies: [],
        noKnownAllergies: false,
        chronicConditions: [],
        permanentMedications: [],
        vaccineAlerts: ['Triple felina vencida'],
        passportCode: 'ZV-2',
        habitualClinic: '',
        recentEntries: [],
      },
    },
  });

  assert.match(greeting, /Ana/);
  assert.match(greeting, /Milo/);
  assert.match(greeting, /Activa la autorización de historial/);
  assert.equal(/alerta\(s\) de vacunación/.test(greeting), false);
});

test('buildPersonalizedPetBotGreeting personalizes veterinary clinic greeting', () => {
  const greeting = buildPersonalizedPetBotGreeting({
    roleMode: 'vet',
    language: 'es',
    context: {
      portalMode: 'vet',
      vetClinic: {
        name: 'Vet Central',
        specialty: 'Medicina interna',
        city: 'Bogotá',
        vetName: 'Dra. Sofía Ruiz',
        appointmentsCount: 4,
        packetsCount: 7,
        threadsCount: 2,
        appointments: [],
        packets: [],
      },
    },
  });

  assert.match(greeting, /Dra\. Sofía Ruiz/);
  assert.match(greeting, /Vet Central/);
  assert.match(greeting, /Medicina interna/);
  assert.match(greeting, /Bogotá/);
  assert.match(greeting, /4 cita\(s\)/);
  assert.match(greeting, /7 ficha\(s\)/);
  assert.match(greeting, /2 conversación\(es\)/);
  assert.equal(/2\.0/.test(greeting), false);
});

test('createZoovioAiCore tracks quota, warning state, rollover, and sanitized events', () => {
  let current = new Date('2026-12-24T12:00:00.000Z');
  const core = createZoovioAiCore({
    softDailyLimit: 5,
    maxAuditEvents: 5,
    now: () => current,
  });

  core.recordEvent({ feature: 'petbot_chat', outcome: 'success', roleMode: 'owner', durationMs: 120 });
  core.recordEvent({ feature: 'petbot_chat', outcome: 'fallback', roleMode: 'owner', durationMs: 90, errorCode: 'empty reply!' });
  core.recordEvent({ feature: 'exam_analysis', outcome: 'error', roleMode: 'vet', durationMs: 250, errorCode: 'HTTP_502' });
  core.recordEvent({ feature: 'document_analysis', outcome: 'success', roleMode: 'owner', durationMs: 180 });

  const mid = core.getSummary();
  assert.equal(mid.budgetMode, 'zero_cost');
  assert.equal(mid.totalRequests, 4);
  assert.equal(mid.remainingSoftQuota, 1);
  assert.equal(mid.quotaState, 'warning');
  assert.equal(mid.fallbackCount, 1);
  assert.equal(mid.errorCount, 1);
  assert.equal(mid.recentEvents.length, 4);
  assert.equal(mid.recentEvents[1].errorCode, 'HTTP_502');
  assert.equal(mid.recentEvents[2].errorCode, 'EMPTYREPLY');

  core.recordEvent({ feature: 'voice_transcribe', outcome: 'quota_blocked', roleMode: 'system', durationMs: 5 });
  core.recordEvent({ feature: 'chat_assistant', outcome: 'success', roleMode: 'owner', durationMs: 80 });
  const capped = core.getSummary();
  assert.equal(capped.quotaState, 'limit_reached');
  assert.equal(capped.remainingSoftQuota, 0);
  assert.equal(capped.quotaBlockedCount, 1);
  assert.equal(capped.recentEvents.length, 5);
  assert.equal(core.checkQuota().allowed, false);

  // Next UTC day resets counters cleanly.
  current = new Date('2026-12-25T00:00:01.000Z');
  const nextDay = core.getSummary();
  assert.equal(nextDay.dateUtc, '2026-12-25');
  assert.equal(nextDay.totalRequests, 0);
  assert.equal(nextDay.remainingSoftQuota, 5);
  assert.equal(nextDay.quotaState, 'normal');
  assert.equal(nextDay.recentEvents.length, 0);
});

test('validateAiTextInput validates type, empty string, and maxLength', () => {
  assert.deepEqual(validateAiTextInput(123), { ok: false, reason: 'invalid_type' });
  assert.deepEqual(validateAiTextInput('   \n  '), { ok: false, reason: 'empty' });
  assert.deepEqual(validateAiTextInput('abcdef', 5), { ok: false, reason: 'too_long' });
  assert.deepEqual(validateAiTextInput('  hola mundo  ', 20), { ok: true, value: 'hola mundo' });
});

test('buildPersonalizedPetBotGreeting and getPetBotQuickPrompts support multiple selected pets and Market awareness', () => {
  assert.equal(formatPetListLabel(['Luna', 'Max'], 'es'), 'Luna y Max');
  assert.equal(formatPetListLabel(['Luna', 'Max', 'Mishi'], 'es'), 'Luna, Max y Mishi');

  const petBase = {
    breed: 'Mestizo',
    sex: 'Hembra',
    age: '3 años',
    weight: '12 kg',
    microchip: '',
    neutered: true,
    completenessPercent: 80,
    missingFields: [],
    allergies: [],
    noKnownAllergies: false,
    chronicConditions: [],
    permanentMedications: [],
    passportCode: 'ZV-1',
    habitualClinic: 'Vet Central',
    recentEntries: [],
  };

  const greeting = buildPersonalizedPetBotGreeting({
    roleMode: 'owner',
    language: 'es',
    userDisplayName: 'Jerlin',
    historyAuthorized: true,
    context: {
      portalMode: 'owner',
      activePet: { ...petBase, id: 'p1', name: 'Luna', species: 'Perro', vaccineAlerts: ['Rabia próxima'] },
      selectedPets: [
        { ...petBase, id: 'p1', name: 'Luna', species: 'Perro', vaccineAlerts: ['Rabia próxima'] },
        { ...petBase, id: 'p2', name: 'Mishi', species: 'Gato', vaccineAlerts: ['Triple felina'] },
      ],
    },
  });

  assert.match(greeting, /Luna y Mishi/);
  assert.match(greeting, /2 mascotas seleccionadas/);
  assert.match(greeting, /2 alerta\(s\) de vacunación/);
  assert.match(greeting, /Zoovio Market/);

  const prompts = getPetBotQuickPrompts('owner', 'es', 'Luna', 'general', ['Luna', 'Mishi']);
  assert.ok(prompts.some((p) => p.label.includes('Luna y Mishi')));
  assert.ok(prompts.some((p) => p.id === 'owner-market' && /Zoovio Market/.test(p.prompt)));
});

test('unified PetBot IA maintains a single identity across owner Market browsing, store operations, and vet clinic mode', () => {
  const shoppingGreeting = buildPersonalizedPetBotGreeting({
    roleMode: 'owner',
    assistantMode: 'shopping',
    language: 'es',
    userDisplayName: 'Jerlin',
    historyAuthorized: true,
    context: {
      portalMode: 'owner',
      assistantMode: 'shopping',
    },
  });
  assert.match(shoppingGreeting, /PetBot IA/);
  assert.equal(/Zoovio Shopping AI/i.test(shoppingGreeting), false);

  const storeGreeting = buildPersonalizedPetBotGreeting({
    roleMode: 'store',
    language: 'es',
    context: {
      portalMode: 'store',
      storeContext: {
        commercialName: 'NutriPatas',
        productsCount: 12,
        servicesCount: 2,
        lowStockCount: 3,
        outOfStockCount: 1,
        pendingApprovalCount: 2,
        ordersCount: 8,
        pendingOrdersCount: 4,
        unshippedOrdersCount: 2,
        products: [],
        orders: [],
      },
    },
  });
  assert.match(storeGreeting, /PetBot IA/);
  assert.match(storeGreeting, /NutriPatas/);
  assert.match(storeGreeting, /12 producto\(s\)/);
  assert.match(storeGreeting, /1 agotado\(s\)/);
  assert.match(storeGreeting, /4 pedido\(s\) pendiente\(s\)/);

  const storePrompts = getPetBotQuickPrompts('store', 'es');
  assert.ok(storePrompts.some((p) => p.id === 'store-pending-orders'));
  assert.ok(storePrompts.some((p) => p.id === 'store-stock'));
  assert.ok(storePrompts.some((p) => p.id === 'store-sales'));

  const vetPrompts = getPetBotQuickPrompts('vet', 'es');
  assert.ok(vetPrompts.some((p) => p.id === 'vet-admin'));
});

