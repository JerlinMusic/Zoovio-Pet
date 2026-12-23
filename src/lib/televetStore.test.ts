import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acknowledgeTeleVetSession,
  addTeleVetFollowUpNote,
  buildDefaultTeleVetRoomUrl,
  formatTeleVetSummaryText,
  legacyTeleVetStorageKey,
  loadSharedTeleVetSessions,
  saveSharedTeleVetSessions,
  sharedTeleVetStorageKey,
  toggleTeleVetPostOpCheck,
  updateTeleVetSessionStatus,
  upsertTeleVetSession,
  type StorageLike,
  type TeleVetSessionRecord,
} from './televetStore';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function makeSession(overrides: Partial<TeleVetSessionRecord> = {}): TeleVetSessionRecord {
  return {
    id: overrides.id || 'tv_1',
    petId: overrides.petId || 'pet-luna',
    petName: overrides.petName || 'Luna',
    clinicName: overrides.clinicName || 'Clínica Norte',
    createdAt: '2026-12-22',
    createdAtIso: '2026-12-22T10:00:00.000Z',
    updatedAtIso: '2026-12-22T10:00:00.000Z',
    authorRole: overrides.authorRole || 'owner',
    authorLabel: overrides.authorLabel || 'Tutor',
    status: overrides.status || 'programada',
    meetingUrl: buildDefaultTeleVetRoomUrl('pet-luna'),
    evolution: overrides.evolution || 'estable',
    postOpChecks: {
      herida: false,
      apetito: true,
      dolorControlado: true,
      medicacionAlDia: true,
    },
    sharedDocumentLabel: 'Control posoperatorio',
    recommendations: 'Vigilar herida y mantener reposo.',
    acknowledgedByOwner: true,
    acknowledgedByVet: false,
    followUpNotes: [],
    ...overrides,
  };
}

test('loadSharedTeleVetSessions migrates and merges legacy owner and vet v1 keys for the same pet', () => {
  const storage = createMemoryStorage({
    [legacyTeleVetStorageKey('owner1_pet-luna')]: JSON.stringify([
      {
        id: 'legacy_owner',
        createdAt: '2026-12-20',
        meetingUrl: 'https://meet.jit.si/ZoovioTeleVet-legacy1',
        evolution: 'estable',
        postOpChecks: { herida: false, apetito: true, dolorControlado: true, medicacionAlDia: true },
        sharedDocumentLabel: 'Foto herida',
        recommendations: 'Todo tranquilo hoy.',
      },
    ]),
    [legacyTeleVetStorageKey('clinic9_pet-luna')]: JSON.stringify([
      {
        id: 'legacy_vet',
        createdAt: '2026-12-21',
        meetingUrl: 'https://meet.jit.si/ZoovioTeleVet-legacy2',
        evolution: 'mejorando',
        postOpChecks: { herida: true, apetito: true, dolorControlado: true, medicacionAlDia: true },
        sharedDocumentLabel: 'Receta control',
        recommendations: 'Continuar antibiótico 3 días.',
      },
    ]),
  });

  const merged = loadSharedTeleVetSessions('pet-luna', { petName: 'Luna', storage });
  assert.equal(merged.length, 2);
  assert.ok(merged.some((s) => s.id === 'legacy_owner'));
  assert.ok(merged.some((s) => s.id === 'legacy_vet'));
  assert.ok(storage.getItem(sharedTeleVetStorageKey('pet-luna')));
});

test('owner and vet actions stay synchronized via shared pet-scoped store helpers', () => {
  const storage = createMemoryStorage();
  let sessions = upsertTeleVetSession([], makeSession({ id: 'tv_sync' }));
  saveSharedTeleVetSessions('pet-luna', sessions, storage);

  // Vet opens the exact same pet and acknowledges + updates status + adds inline note
  sessions = loadSharedTeleVetSessions('pet-luna', { petName: 'Luna', storage });
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].acknowledgedByVet, false);

  sessions = acknowledgeTeleVetSession(sessions, 'tv_sync', 'vet', '2026-12-22T11:00:00.000Z');
  sessions = toggleTeleVetPostOpCheck(sessions, 'tv_sync', 'herida', '2026-12-22T11:01:00.000Z');
  sessions = updateTeleVetSessionStatus(
    sessions,
    'tv_sync',
    'requiere_presencial',
    'vet',
    '2026-12-22T11:02:00.000Z'
  );
  sessions = addTeleVetFollowUpNote(
    sessions,
    'tv_sync',
    { authorRole: 'vet', authorLabel: 'Clínica Norte', text: 'Acudir a revisión mañana en la mañana.' },
    '2026-12-22T11:03:00.000Z'
  );
  saveSharedTeleVetSessions('pet-luna', sessions, storage);

  // Owner reloads and sees every update from clinic
  const reloadedByOwner = loadSharedTeleVetSessions('pet-luna', { petName: 'Luna', storage });
  assert.equal(reloadedByOwner[0].acknowledgedByVet, true);
  assert.equal(reloadedByOwner[0].postOpChecks.herida, true);
  assert.equal(reloadedByOwner[0].status, 'requiere_presencial');
  assert.equal(reloadedByOwner[0].evolution, 'requiere_revision');
  assert.equal(reloadedByOwner[0].followUpNotes.length, 1);

  const summary = formatTeleVetSummaryText(reloadedByOwner[0]);
  assert.ok(summary.includes('Revisión presencial'));
  assert.ok(summary.includes('Acudir a revisión mañana en la mañana.'));
  assert.ok(summary.includes('[x] Herida / incisión revisada sin secreción'));
});
