import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueSyncOperation,
  flushOfflineOutbox,
  getPendingChatCountByThread,
  getPendingHistoryItemIds,
  getPendingMessagesForThread,
  getPendingThreadsFromOutbox,
  isNetworkOfflineError,
  loadCloudSnapshot,
  loadSyncOutbox,
  readSyncOutbox,
  syncJournalPrefix,
  runFirestoreWriteWithOfflineFallback,
  saveCloudSnapshot,
  saveSyncOutbox,
  persistJournalOperation,
  type CloudSnapshotCache,
  type SyncOperation,
} from './offlineSync';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

test('enqueueSyncOperation coalesces clinical record edits & cancellations while keeping chat FIFO order', () => {
  let queue: SyncOperation[] = [];

  queue = enqueueSyncOperation(queue, {
    opId: 'op1',
    createdAtIso: '2026-11-21T10:00:00Z',
    kind: 'upsert_record',
    petId: 'pet_1',
    recordId: 'rec_1',
    isUpdate: false,
    payload: {
      category: 'consulta',
      title: 'Control inicial',
      date: '2026-11-21',
      clinicOrVet: 'Vet',
      severityOrDose: '10 kg',
      nextDueDate: '',
      status: 'completado',
      notes: 'v1',
    },
  });

  // Update same offline-created record -> coalesces and keeps isUpdate: false
  queue = enqueueSyncOperation(queue, {
    opId: 'op2',
    createdAtIso: '2026-11-21T10:01:00Z',
    kind: 'upsert_record',
    petId: 'pet_1',
    recordId: 'rec_1',
    isUpdate: true,
    payload: {
      category: 'consulta',
      title: 'Control actualizado',
      date: '2026-11-21',
      clinicOrVet: 'Vet',
      severityOrDose: '10.2 kg',
      nextDueDate: '',
      status: 'completado',
      notes: 'v2',
    },
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].kind, 'upsert_record');
  if (queue[0].kind === 'upsert_record') {
    assert.equal(queue[0].isUpdate, false);
    assert.equal(queue[0].payload.title, 'Control actualizado');
  }

  // Enqueue two chat messages -> FIFO preserved, never coalesced
  queue = enqueueSyncOperation(queue, {
    opId: 'op3',
    createdAtIso: '2026-11-21T10:02:00Z',
    kind: 'send_chat_message',
    threadId: 'thr_1',
    messageId: 'msg_1',
    message: {
      ownerId: 'u1',
      clinicOwnerId: 'v1',
      senderId: 'u1',
      senderName: 'Ana',
      senderRole: 'owner',
      messageType: 'texto',
      healthStatus: '',
      text: 'Primer mensaje offline',
      attachmentPacketId: '',
      attachmentTitle: '',
    },
  });
  queue = enqueueSyncOperation(queue, {
    opId: 'op4',
    createdAtIso: '2026-11-21T10:03:00Z',
    kind: 'send_chat_message',
    threadId: 'thr_1',
    messageId: 'msg_2',
    message: {
      ownerId: 'u1',
      clinicOwnerId: 'v1',
      senderId: 'u1',
      senderName: 'Ana',
      senderRole: 'owner',
      messageType: 'texto',
      healthStatus: '',
      text: 'Segundo mensaje offline',
      attachmentPacketId: '',
      attachmentTitle: '',
    },
  });

  assert.equal(queue.length, 3);
  const pendingMsgs = getPendingMessagesForThread(queue, 'thr_1');
  assert.equal(pendingMsgs.messages.length, 2);
  assert.equal(pendingMsgs.messages[0].text, 'Primer mensaje offline');
  assert.equal(pendingMsgs.messages[0].pendingSync, true);
  assert.equal(pendingMsgs.messages[1].text, 'Segundo mensaje offline');

  // Delete an offline-created record -> removes upsert completely
  queue = enqueueSyncOperation(queue, {
    opId: 'op5',
    createdAtIso: '2026-11-21T10:04:00Z',
    kind: 'delete_record',
    petId: 'pet_1',
    recordId: 'rec_1',
  });
  assert.equal(getPendingHistoryItemIds(queue).has('rec_1'), false);
  assert.equal(queue.length, 2);
});

test('getPendingThreadsFromOutbox builds thread preview from latest pending chat message', () => {
  const queue: SyncOperation[] = [
    {
      opId: 't1',
      createdAtIso: '2026-11-21T10:00:00Z',
      kind: 'create_chat_thread',
      threadId: 'thr_offline',
      thread: {
        ownerId: 'u1',
        ownerName: 'Ana',
        petId: 'p1',
        petName: 'Luna',
        clinicId: 'c1',
        clinicName: 'Clínica Sur',
        clinicOwnerId: 'v1',
        lastMessage: 'Inicio',
        lastSenderRole: 'owner',
      },
    },
    {
      opId: 'm1',
      createdAtIso: '2026-11-21T10:01:00Z',
      kind: 'send_chat_message',
      threadId: 'thr_offline',
      messageId: 'msg_99',
      message: {
        ownerId: 'u1',
        clinicOwnerId: 'v1',
        senderId: 'u1',
        senderName: 'Ana',
        senderRole: 'owner',
        messageType: 'texto',
        healthStatus: '',
        text: 'Mensaje más reciente pendiente',
        attachmentPacketId: '',
        attachmentTitle: '',
      },
    },
  ];

  const threads = getPendingThreadsFromOutbox(queue);
  assert.equal(threads.length, 1);
  assert.equal(threads[0].id, 'thr_offline');
  assert.equal(threads[0].lastMessage, 'Mensaje más reciente pendiente');
});

test('flushOfflineOutbox replays operations in FIFO order and halts cleanly on network drop', async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = { localStorage: createMemoryStorage() };

  try {
    const ops: SyncOperation[] = [
      {
        opId: 'op_a',
        createdAtIso: '2026-11-21T10:00:00Z',
        kind: 'revoke_qr_token',
        tokenId: 'tok_1',
      },
      {
        opId: 'op_b',
        createdAtIso: '2026-11-21T10:01:00Z',
        kind: 'send_chat_message',
        threadId: 'thr_1',
        messageId: 'msg_1',
        message: {
          ownerId: 'u1',
          clinicOwnerId: 'v1',
          senderId: 'u1',
          senderName: 'Ana',
          senderRole: 'owner',
          messageType: 'texto',
          healthStatus: '',
          text: 'Hola',
          attachmentPacketId: '',
          attachmentTitle: '',
        },
      },
      {
        opId: 'op_c',
        createdAtIso: '2026-11-21T10:02:00Z',
        kind: 'revoke_qr_token',
        tokenId: 'tok_2',
      },
    ];

    const executed: string[] = [];
    const partialResult = await flushOfflineOutbox({
      uid: 'uid_test',
      outbox: ops,
      executeOp: async (op) => {
        if (op.opId === 'op_b') {
          throw Object.assign(new Error('Client is offline'), { code: 'unavailable' });
        }
        executed.push(op.opId);
      },
    });

    assert.deepEqual(executed, ['op_a']);
    assert.equal(partialResult.syncedCount, 1);
    assert.equal(partialResult.stoppedOffline, true);
    assert.equal(partialResult.remainingOps.length, 2);
    assert.deepEqual(
      loadSyncOutbox('uid_test').map((o) => o.opId),
      ['op_b', 'op_c']
    );

    // Reconnect and flush remaining FIFO
    const finalResult = await flushOfflineOutbox({
      uid: 'uid_test',
      outbox: partialResult.remainingOps,
      executeOp: async (op) => {
        executed.push(op.opId);
      },
    });
    assert.deepEqual(executed, ['op_a', 'op_b', 'op_c']);
    assert.equal(finalResult.syncedCount, 2);
    assert.equal(finalResult.stoppedOffline, false);
    assert.equal(finalResult.remainingOps.length, 0);
    assert.equal(loadSyncOutbox('uid_test').length, 0);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window: unknown }).window = prevWindow;
    }
  }
});

test('saveCloudSnapshot & loadCloudSnapshot roundtrip Timestamp-like objects cleanly', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = { localStorage: createMemoryStorage() };

  try {
    const fakeTs = {
      seconds: 1795250000,
      nanoseconds: 0,
      toMillis: () => 1795250000_000,
      toDate: () => new Date(1795250000_000),
    };

    const snapshot = {
      uid: 'uid_snap',
      cachedAtIso: '2026-11-21T12:00:00Z',
      userProfile: null,
      vetRegistration: null,
      pets: [
        {
          id: 'p1',
          ownerId: 'uid_snap',
          name: 'Luna',
          species: 'Perro',
          breed: 'Criollo',
          birthDate: '2022-01-01',
          weightKg: 11,
          sex: 'Hembra',
          microchip: '',
          neutered: true,
          photoUrl: '',
          emergencyContact: '',
          notes: '',
          updatedAt: fakeTs,
        },
      ],
      dataByPet: {},
      passports: {},
      qrTokens: [],
      auditLogs: [],
      clinics: [],
      directoryClinics: [],
      activeServices: [],
      vetOwnedServices: [],
      ownerAppointments: [],
      vetAppointments: [],
      medPlans: [],
      doseLogsByPlan: {},
      ownerThreads: [],
      vetThreads: [],
      messagesByThread: {},
      attachmentsByThread: {},
    } as unknown as CloudSnapshotCache;

    saveCloudSnapshot(snapshot);
    const loaded = loadCloudSnapshot('uid_snap');
    assert.ok(loaded);
    assert.equal(loaded.pets.length, 1);
    assert.equal(loaded.pets[0].updatedAt?.toMillis(), 1795250000_000);
    assert.equal(isNetworkOfflineError({ code: 'unavailable' }), true);
    assert.equal(isNetworkOfflineError({ code: 'deadline-exceeded' }), true);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window: unknown }).window = prevWindow;
    }
  }
});

test('pet coalescing keeps offline creation ahead of child records and computes pending chat counts', () => {
  let queue: SyncOperation[] = [];
  queue = enqueueSyncOperation(queue, {
    opId: 'pet_create',
    createdAtIso: '2026-11-22T08:00:00Z',
    kind: 'upsert_pet',
    petId: 'pet_new',
    isUpdate: false,
    payload: {
      name: 'Max',
      species: 'Perro',
      breed: 'Labrador',
      birthDate: '2023-01-01',
      weightKg: 14,
      sex: 'Macho',
      microchip: '',
      neutered: false,
      photoUrl: '',
      emergencyContact: '',
      notes: '',
    },
  });
  queue = enqueueSyncOperation(queue, {
    opId: 'rec_child',
    createdAtIso: '2026-11-22T08:01:00Z',
    kind: 'upsert_record',
    petId: 'pet_new',
    recordId: 'rec_1',
    isUpdate: false,
    payload: {
      category: 'consulta',
      title: 'Consulta inicial',
      date: '2026-11-22',
      clinicOrVet: 'Clínica Sur',
      severityOrDose: '14 kg',
      nextDueDate: '',
      status: 'completado',
      notes: '',
    },
  });
  queue = enqueueSyncOperation(queue, {
    opId: 'pet_patch',
    createdAtIso: '2026-11-22T08:02:00Z',
    kind: 'update_pet_fields',
    petId: 'pet_new',
    payload: { weightKg: 14.5 },
  });

  // Parent pet upsert must stay at index 0 ahead of child record
  assert.equal(queue.length, 2);
  assert.equal(queue[0].kind, 'upsert_pet');
  assert.equal(queue[1].kind, 'upsert_record');
  if (queue[0].kind === 'upsert_pet') {
    assert.equal(queue[0].isUpdate, false);
    assert.equal(queue[0].payload.weightKg, 14.5);
  }

  queue = enqueueSyncOperation(queue, {
    opId: 'chat_1',
    createdAtIso: '2026-11-22T08:03:00Z',
    kind: 'send_chat_message',
    threadId: 'thr_a',
    messageId: 'm1',
    message: {
      ownerId: 'u1',
      clinicOwnerId: 'v1',
      senderId: 'u1',
      senderName: 'Ana',
      senderRole: 'owner',
      messageType: 'texto',
      healthStatus: '',
      text: 'Uno',
      attachmentPacketId: '',
      attachmentTitle: '',
    },
  });
  queue = enqueueSyncOperation(queue, {
    opId: 'chat_2',
    createdAtIso: '2026-11-22T08:04:00Z',
    kind: 'send_chat_message',
    threadId: 'thr_a',
    messageId: 'm2',
    message: {
      ownerId: 'u1',
      clinicOwnerId: 'v1',
      senderId: 'u1',
      senderName: 'Ana',
      senderRole: 'owner',
      messageType: 'texto',
      healthStatus: '',
      text: 'Dos',
      attachmentPacketId: '',
      attachmentTitle: '',
    },
  });

  const counts = getPendingChatCountByThread(queue);
  assert.equal(counts['thr_a'], 2);
});

test('saveSyncOutbox compacts read cache on quota error and timeout fallback rejects as offline', async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>();
  let failOnceOnOutbox = true;

  const quotaStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (key.startsWith('zoovio_sync_outbox_v1_') && failOnceOnOutbox) {
        failOnceOnOutbox = false;
        throw new Error('QuotaExceededError');
      }
      store.set(key, String(value));
    },
  };

  (globalThis as { window: unknown }).window = { localStorage: quotaStorage };

  try {
    saveCloudSnapshot({
      uid: 'uid_q',
      cachedAtIso: '2026-11-22T00:00:00Z',
      userProfile: null,
      vetRegistration: null,
      pets: [],
      dataByPet: {
        p1: {
          records: [],
          docs: [
            {
              id: 'd1',
              petId: 'p1',
              ownerId: 'uid_q',
              title: 'Carne',
              docType: 'carne_vacunas',
              availability: 'disponible',
              date: '2026-11-01',
              clinicSource: 'Clínica',
              fileName: 'c.pdf',
              mimeType: 'application/pdf',
              fileDataUrl: 'data:application/pdf;base64,' + 'A'.repeat(40_000),
              notes: '',
              createdAt: null as unknown as CloudSnapshotCache['pets'][number]['createdAt'],
              updatedAt: null as unknown as CloudSnapshotCache['pets'][number]['updatedAt'],
            },
          ],
        },
      },
      passports: {},
      qrTokens: [],
      auditLogs: [],
      clinics: [],
      directoryClinics: [],
      activeServices: [],
      vetOwnedServices: [],
      ownerAppointments: [],
      vetAppointments: [],
      medPlans: [],
      doseLogsByPlan: {},
      ownerThreads: [],
      vetThreads: [],
      messagesByThread: {},
      attachmentsByThread: {},
    });

    const saved = saveSyncOutbox('uid_q', [
      {
        opId: 'msg_q',
        createdAtIso: '2026-11-22T08:00:00Z',
        kind: 'revoke_qr_token',
        tokenId: 'tok_x',
      },
    ]);
    assert.equal(saved, true);
    assert.equal(loadSyncOutbox('uid_q').length, 1);

    const compactedSnap = loadCloudSnapshot('uid_q');
    assert.equal(compactedSnap?.dataByPet.p1.docs[0].fileDataUrl, '');

    await assert.rejects(
      () =>
        runFirestoreWriteWithOfflineFallback(
          () => new Promise(() => {}),
          30
        ),
      (err: unknown) => isNetworkOfflineError(err)
    );
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window: unknown }).window = prevWindow;
    }
  }
});

test('send_chat_message outbox preserves nota_voz attachmentType and durationSeconds', () => {
  const queue: SyncOperation[] = enqueueSyncOperation([], {
    opId: 'op_voice_1',
    createdAtIso: '2026-11-22T11:00:00Z',
    kind: 'send_chat_message',
    threadId: 'thr_voice',
    messageId: 'msg_voice_1',
    message: {
      ownerId: 'u1',
      clinicOwnerId: 'v1',
      senderId: 'u1',
      senderName: 'Ana',
      senderRole: 'owner',
      messageType: 'nota_voz',
      healthStatus: '',
      text: 'Nota de voz (0:14)',
      attachmentPacketId: '',
      attachmentTitle: 'nota-voz-1730000000000.webm',
    },
    attachment: {
      attachmentId: 'att_voice_1',
      attachmentType: 'nota_voz',
      durationSeconds: 14,
      transcription: 'Hola doctora, ya tomó la pastilla de la mañana.',
      fileName: 'nota-voz-1730000000000.webm',
      mimeType: 'audio/webm;codecs=opus',
      fileDataUrl: 'data:audio/webm;codecs=opus;base64,GkXfo59C',
    },
  });

  const pending = getPendingMessagesForThread(queue, 'thr_voice');
  assert.equal(pending.messages.length, 1);
  assert.equal(pending.messages[0].messageType, 'nota_voz');
  assert.equal(pending.attachments.length, 1);
  assert.equal(pending.attachments[0].attachmentType, 'nota_voz');
  assert.equal(pending.attachments[0].durationSeconds, 14);
  assert.equal(pending.attachments[0].mimeType, 'audio/webm;codecs=opus');
  assert.equal(
    pending.attachments[0].transcription,
    'Hola doctora, ya tomó la pastilla de la mañana.'
  );
});


test('changes appended while an older operation is in flight survive successful synchronization', async () => {
  const previous = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = { localStorage: createMemoryStorage() };
  try {
    const first: SyncOperation = { opId: 'first', kind: 'revoke_qr_token', tokenId: 'one', createdAtIso: new Date().toISOString() };
    const later: SyncOperation = { ...first, opId: 'later', tokenId: 'two' };
    let queue: SyncOperation[] = [first];
    const result = await flushOfflineOutbox({
      uid: 'test', outbox: queue,
      getLatestQueue: () => queue,
      executeOp: async () => { queue = [...queue, later]; },
      onOpSynced: (_, remaining) => { queue = remaining; },
    });
    assert.deepEqual(result.remainingOps, [later]);
    assert.deepEqual(loadSyncOutbox('test'), [later]);
    assert.deepEqual(enqueueSyncOperation(queue, later), [later]);
  } finally {
    (globalThis as { window?: unknown }).window = previous;
  }
});

test('journal retains distinct tab operations, legacy queue and writes during flush', async () => {
  const previous = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = { localStorage: createMemoryStorage() };
  try {
    const op = (id: string, minute: string): SyncOperation => ({
      opId: id, kind: 'revoke_qr_token', tokenId: id, createdAtIso: `2026-12-05T12:${minute}:00Z`,
    });
    const legacy = op('legacy', '00'), a = op('tab-a', '01'), b = op('tab-b', '02'), c = op('tab-c', '03');
    saveSyncOutbox('account', [legacy]);
    assert.equal(persistJournalOperation('account', a), true);
    assert.equal(persistJournalOperation('account', b), true);
    assert.deepEqual(loadSyncOutbox('account'), [legacy, a, b]);
    assert.deepEqual(loadSyncOutbox('other'), []);
    const first = await flushOfflineOutbox({
      uid: 'account', outbox: loadSyncOutbox('account'), journal: true,
      getLatestQueue: () => loadSyncOutbox('account'),
      executeOp: async entry => {
        if (entry.opId === 'legacy') persistJournalOperation('account', c);
        if (entry.opId === 'tab-a') throw Object.assign(new Error('offline'), { code: 'unavailable' });
      },
    });
    assert.equal(first.stoppedOffline, true);
    assert.deepEqual(loadSyncOutbox('account'), [a, b, c]);
    const executed: string[] = [];
    await flushOfflineOutbox({ uid: 'account', outbox: loadSyncOutbox('account'), journal: true,
      executeOp: async entry => { executed.push(entry.opId); } });
    assert.deepEqual(executed, ['tab-a', 'tab-b', 'tab-c']);
    assert.deepEqual(loadSyncOutbox('account'), []);
  } finally { (globalThis as { window?: unknown }).window = previous; }
});


test('corrupt or mismatched journal entries remain on disk and are not replayed', async () => {
  const prior = (globalThis as { window?: unknown }).window;
  const storage = createMemoryStorage();
  (globalThis as { window: unknown }).window = {localStorage:storage};
  try {
    const uid='journal-owner';
    const valid: SyncOperation = {opId:'valid',createdAtIso:'2026-12-05T08:00:00Z',kind:'revoke_qr_token',tokenId:'token'};
    const corruptKey=syncJournalPrefix(uid)+'mismatched';
    storage.setItem(corruptKey,JSON.stringify({...valid,opId:'different'}));
    persistJournalOperation(uid,valid);
    const result=readSyncOutbox(uid);
    assert.equal(result.unreadable,true);
    assert.deepEqual(result.operations,[valid]);
    await flushOfflineOutbox({uid,outbox:result.operations,journal:true,executeOp:async()=>{}});
    assert.ok(storage.getItem(corruptKey));
    assert.equal(readSyncOutbox(uid).unreadable,true);
    assert.deepEqual(readSyncOutbox(uid).operations,[]);
  } finally { (globalThis as { window?: unknown }).window=prior; }
});
