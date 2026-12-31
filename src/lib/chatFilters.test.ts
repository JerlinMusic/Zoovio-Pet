import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThreadMessageSignature,
  countTotalUnreadForThreads,
  filterMessagesByQuickFilter,
  getThreadUnreadCount,
  hasAppointmentNoticeInThread,
  isMedicalDoctorConversation,
  isThreadArchivedForRole,
  isThreadPendingRead,
  resolveEffectiveChatRole,
  searchMessagesInThread,
  sameChatThreadReceiptHead,
  threadMatchesKeywordQuery,
} from './chatFilters';
import type { Appointment, ChatAttachment, ChatMessage, ChatThread, Clinic } from '../types/zoovioPet';

const baseClinic: Clinic = {
  id: 'clinic_1',
  ownerId: 'vet_1',
  name: 'Clínica Veterinaria Andes',
  specialty: 'Medicina general y urgencias',
  address: 'Cra 15 # 80',
  city: 'Bogotá',
  hours: '08:00 - 19:00',
  clinicContact: '3001112233',
  vetName: 'Dra. Camila Rojas',
  avatarUrl: '',
  isActive: true,
  createdAt: null as unknown as Clinic['createdAt'],
  updatedAt: null as unknown as Clinic['updatedAt'],
};

const groomingClinic: Clinic = {
  ...baseClinic,
  id: 'clinic_groom',
  name: 'Spa Canino Peludos',
  specialty: 'Peluquería y baño estético',
  vetName: 'Estilista Juan',
};

const threadVet: ChatThread = {
  id: 'thr_1',
  ownerId: 'owner_1',
  ownerName: 'Laura',
  petId: 'pet_1',
  petName: 'Luna',
  clinicId: 'clinic_1',
  clinicName: 'Clínica Veterinaria Andes',
  clinicOwnerId: 'vet_1',
  lastMessage: 'Aviso de cita: Vacunación confirmada',
  lastSenderRole: 'vet',
};

const sampleMessages: ChatMessage[] = [
  {
    id: 'm1',
    threadId: 'thr_1',
    ownerId: 'owner_1',
    clinicOwnerId: 'vet_1',
    senderId: 'owner_1',
    senderName: 'Laura',
    senderRole: 'owner',
    messageType: 'texto',
    healthStatus: '',
    text: 'Hola doctora, adjunto examen',
    attachmentPacketId: '',
    attachmentTitle: '',
  },
  {
    id: 'm2',
    threadId: 'thr_1',
    ownerId: 'owner_1',
    clinicOwnerId: 'vet_1',
    senderId: 'vet_1',
    senderName: 'Dra. Camila Rojas',
    senderRole: 'vet',
    messageType: 'aviso_cita',
    healthStatus: '',
    text: 'Aviso de cita confirmada para mañana 9:00 AM',
    attachmentPacketId: '',
    attachmentTitle: '',
  },
];

test('isMedicalDoctorConversation distinguishes medical vet threads from grooming-only without vet replies', () => {
  assert.equal(
    isMedicalDoctorConversation({
      thread: threadVet,
      threadMessages: sampleMessages,
      clinics: [baseClinic],
    }),
    true
  );

  assert.equal(
    isMedicalDoctorConversation({
      thread: {
        ...threadVet,
        id: 'thr_g',
        clinicId: 'clinic_groom',
        lastSenderRole: 'owner',
        lastMessage: '¿Tienen turno para baño?',
      },
      threadMessages: [],
      clinics: [groomingClinic],
    }),
    false
  );
});

test('hasAppointmentNoticeInThread detects appointment messages and active appointments', () => {
  assert.equal(
    hasAppointmentNoticeInThread({
      thread: threadVet,
      threadMessages: sampleMessages,
      appointments: [],
    }),
    true
  );

  const appts: Appointment[] = [
    {
      id: 'a1',
      ownerId: 'owner_1',
      ownerName: 'Laura',
      petId: 'pet_1',
      petName: 'Luna',
      petSpecies: 'Perro',
      clinicId: 'clinic_1',
      clinicName: 'Clínica Veterinaria Andes',
      clinicOwnerId: 'vet_1',
      requestedDate: '2026-12-01',
      requestedTime: '10:00',
      reason: 'Control anual',
      status: 'confirmada',
      packetId: '',
      ownerNotes: '',
      clinicNotes: '',
    },
  ];

  assert.equal(
    hasAppointmentNoticeInThread({
      thread: { ...threadVet, lastMessage: 'Gracias', lastSenderRole: 'owner' },
      threadMessages: [sampleMessages[0]],
      appointments: appts,
    }),
    true
  );
});

test('isThreadPendingRead tracks unread messages from counterparty and clears after mark-read signature', () => {
  const sig = buildThreadMessageSignature(threadVet, sampleMessages);
  assert.equal(
    isThreadPendingRead({
      thread: threadVet,
      viewerRole: 'owner',
      threadMessages: sampleMessages,
      readStateMap: {},
    }),
    true
  );

  assert.equal(
    isThreadPendingRead({
      thread: threadVet,
      viewerRole: 'owner',
      threadMessages: sampleMessages,
      readStateMap: {
        thr_1: { readAtMs: Date.now(), lastMessageSignature: sig },
      },
    }),
    false
  );

  // Viewer's own latest message is never pending read for the viewer
  assert.equal(
    isThreadPendingRead({
      thread: threadVet,
      viewerRole: 'vet',
      threadMessages: sampleMessages,
      readStateMap: {},
    }),
    false
  );
});

test('filterMessagesByQuickFilter filters stream cleanly by medicos, avisos_citas, and pendientes_lectura', () => {
  assert.equal(filterMessagesByQuickFilter(sampleMessages, 'todos', 'owner').length, 2);
  assert.deepEqual(
    filterMessagesByQuickFilter(sampleMessages, 'medicos', 'owner').map((m) => m.id),
    ['m2']
  );
  assert.deepEqual(
    filterMessagesByQuickFilter(sampleMessages, 'avisos_citas', 'owner').map((m) => m.id),
    ['m2']
  );
  assert.deepEqual(
    filterMessagesByQuickFilter(sampleMessages, 'pendientes_lectura', 'vet').map((m) => m.id),
    ['m1']
  );
});

test('isThreadArchivedForRole isolates archive visibility per participant role', () => {
  const thr: ChatThread = {
    ...threadVet,
    archivedByOwner: true,
    archivedByVet: false,
  };
  assert.equal(isThreadArchivedForRole(thr, 'owner'), true);
  assert.equal(isThreadArchivedForRole(thr, 'vet'), false);
});

test('getThreadUnreadCount and countTotalUnreadForThreads track multi-message unread counts accurately', () => {
  const multiVetMsgs: ChatMessage[] = [
    ...sampleMessages,
    {
      ...sampleMessages[1],
      id: 'm3',
      text: 'Te enviamos la receta actualizada.',
    },
    {
      ...sampleMessages[1],
      id: 'm4',
      text: 'Confirma si recibiste el PDF.',
    },
  ];
  const multiThread: ChatThread = {
    ...threadVet,
    lastMessage: 'Confirma si recibiste el PDF.',
    unreadOwnerCount: 3,
  };

  assert.equal(
    getThreadUnreadCount({
      thread: multiThread,
      viewerRole: 'owner',
      threadMessages: multiVetMsgs,
      readStateMap: {},
    }),
    3
  );

  // When marked read via signature, unread drops to 0
  const sigAll = buildThreadMessageSignature(multiThread, multiVetMsgs);
  assert.equal(
    getThreadUnreadCount({
      thread: multiThread,
      viewerRole: 'owner',
      threadMessages: multiVetMsgs,
      readStateMap: {
        thr_1: { readAtMs: Date.now(), lastMessageSignature: sigAll },
      },
    }),
    0
  );

  // If m2 was previously marked read, only the 2 subsequent vet messages (m3, m4) are counted when persisted count is absent
  const sigM2 = buildThreadMessageSignature(threadVet, sampleMessages);
  assert.equal(
    getThreadUnreadCount({
      thread: { ...threadVet, lastMessage: 'Confirma si recibiste el PDF.' },
      viewerRole: 'owner',
      threadMessages: multiVetMsgs,
      readStateMap: {
        thr_1: { readAtMs: 0, lastMessageSignature: sigM2 },
      },
    }),
    2
  );

  // Explicit 0 from Firestore clears unread across devices even without localStorage marker
  assert.equal(
    getThreadUnreadCount({
      thread: { ...threadVet, unreadOwnerCount: 0 },
      viewerRole: 'owner',
      threadMessages: [],
      readStateMap: {},
    }),
    0
  );

  // Archived threads are excluded from active unread totals by default
  const totalActiveUnread = countTotalUnreadForThreads({
    threads: [
      multiThread,
      { ...multiThread, id: 'thr_arch', archivedByOwner: true, unreadOwnerCount: 4 },
    ],
    viewerRole: 'owner',
    messagesByThread: { thr_1: multiVetMsgs },
    readStateMap: {},
  });
  assert.equal(totalActiveUnread, 3);
});

test('searchMessagesInThread and threadMatchesKeywordQuery locate old messages across text, accents, and voice transcripts', () => {
  const voiceMsg: ChatMessage = {
    ...sampleMessages[0],
    id: 'm_voice',
    messageType: 'nota_voz',
    text: 'Nota de voz (0:18)',
    attachmentTitle: 'Nota de voz (0:18)',
  };
  const oldMsg: ChatMessage = {
    ...sampleMessages[1],
    id: 'm_old',
    text: 'Recuerda administrar meloxicam después de comer.',
  };
  const attachmentsByMsg = new Map<string, ChatAttachment>([
    [
      'm_voice',
      {
        id: 'att_voice',
        threadId: 'thr_1',
        messageId: 'm_voice',
        senderId: 'owner_1',
        ownerId: 'owner_1',
        clinicOwnerId: 'vet_1',
        fileName: 'nota-voz.webm',
        mimeType: 'audio/webm',
        fileDataUrl: 'data:audio/webm;base64,AAA=',
        attachmentType: 'nota_voz',
        durationSeconds: 18,
        transcription: 'La respiración de Luna mejoró bastante desde ayer.',
      },
    ],
  ]);

  const allMsgs = [oldMsg, voiceMsg, ...sampleMessages];

  // Accent-insensitive match on voice transcription
  const voiceMatch = searchMessagesInThread(allMsgs, attachmentsByMsg, 'respiracion luna');
  assert.deepEqual(voiceMatch.matchedMessageIds, ['m_voice']);

  // Accent-insensitive match on old clinical text
  const oldMatch = searchMessagesInThread(allMsgs, attachmentsByMsg, 'despues meloxicam');
  assert.deepEqual(oldMatch.matchedMessageIds, ['m_old']);

  // Thread sidebar search locates thread even when keyword is only in older message
  assert.equal(
    threadMatchesKeywordQuery({
      thread: threadVet,
      threadMessages: allMsgs,
      attachmentsByMessageId: attachmentsByMsg,
      query: 'meloxicam',
    }),
    true
  );
  assert.equal(
    threadMatchesKeywordQuery({
      thread: threadVet,
      threadMessages: allMsgs,
      attachmentsByMessageId: attachmentsByMsg,
      query: 'vacuna inexistente xyz',
    }),
    false
  );
});

const readableTimestamp = (ms: number) => ({ toMillis: () => ms }) as ChatMessage['createdAt'];

test('new thread metadata outranks a cached owner message and a previously read vet message', () => {
  const previous = sampleMessages.map((message, index) => ({
    ...message,
    createdAt: readableTimestamp(1000 + index * 1000),
  }));
  const thread = { ...threadVet, lastMessage: 'Mensaje nuevo', lastMessageAt: readableTimestamp(3000), unreadOwnerCount: 2 };
  const query = { thread, viewerRole: 'owner' as const, readStateMap: {} };
  assert.equal(getThreadUnreadCount({ ...query, threadMessages: previous.slice(0, 1) }), 2);
  const oldSignature = buildThreadMessageSignature(
    { ...threadVet, lastMessageAt: readableTimestamp(2000) }, previous
  );
  assert.equal(getThreadUnreadCount({
    ...query, threadMessages: previous,
    readStateMap: { thr_1: { readAtMs: 2200, lastMessageSignature: oldSignature } },
  }), 2);
  assert.equal(getThreadUnreadCount({ ...query, thread: { ...thread, unreadOwnerCount: 0 }, threadMessages: previous }), 0);
});

test('a later message snapshot wins even when the text repeats and persisted unread is still zero', () => {
  const message = { ...sampleMessages[1], createdAt: readableTimestamp(3000) };
  const thread = { ...threadVet, lastMessage: message.text, lastMessageAt: readableTimestamp(2000), unreadOwnerCount: 0 };
  const query = { viewerRole: 'owner' as const, threadMessages: [message], readStateMap: {} };
  assert.equal(getThreadUnreadCount({ ...query, thread }), 1);
  assert.equal(getThreadUnreadCount({ ...query, thread: { ...thread, lastMessageAt: readableTimestamp(3000) } }), 0);
  assert.equal(getThreadUnreadCount({
    ...query, thread, threadMessages: [{ ...sampleMessages[0], createdAt: readableTimestamp(3000) }],
  }), 0);
});

test('a metadata read marker stays cleared when its message hydrates, but a newer repeated message is unread', () => {
  const message = { ...sampleMessages[1], createdAt: readableTimestamp(3000) };
  const thread = { ...threadVet, lastMessage: message.text, lastMessageAt: readableTimestamp(3000), unreadOwnerCount: 1 };
  const previous = { ...sampleMessages[0], createdAt: readableTimestamp(1000) };
  const signature = buildThreadMessageSignature(thread, [previous]);
  assert.equal(signature, buildThreadMessageSignature(thread));
  const query = { thread, viewerRole: 'owner' as const, readStateMap: { thr_1: { readAtMs: 3100, lastMessageSignature: signature } } };
  assert.equal(getThreadUnreadCount({ ...query, threadMessages: [previous] }), 0);
  assert.equal(getThreadUnreadCount({ ...query, threadMessages: [previous, message] }), 0);
  assert.equal(getThreadUnreadCount({
    ...query, threadMessages: [previous, message],
    thread: { ...thread, lastMessageAt: readableTimestamp(4000) },
  }), 1);
});


test('a read receipt cannot clear a later message even if the text is identical', () => {
  const observed = { ...threadVet, lastSenderRole: 'owner' as const, lastMessage: 'Gracias', lastMessageAt: readableTimestamp(1000) };
  assert.equal(sameChatThreadReceiptHead(observed, { ...observed }), true);
  assert.equal(sameChatThreadReceiptHead(observed, { ...observed, lastMessageAt: readableTimestamp(1001) }), false);
  assert.equal(sameChatThreadReceiptHead(observed, { ...observed, lastSenderRole: 'vet' }), false);
  assert.equal(sameChatThreadReceiptHead(observed, { ...observed, lastMessage: 'Otro' }), false);
});

test('resolveEffectiveChatRole maps owner-publisher and vet-inquirer symmetrically on adoption threads without affecting clinical threads', () => {
  const adoptionThread: ChatThread = {
    ...threadVet,
    id: 'adopt_lid1_inquirer1',
    threadContext: 'adoption',
    adoptionListingId: 'lid1',
    ownerId: 'inquirer1',
    clinicOwnerId: 'publisher1',
    lastSenderRole: 'owner',
    unreadOwnerCount: 0,
    unreadVetCount: 2,
    archivedByOwner: true,
    archivedByVet: false,
  };

  // Owner-publisher viewing from owner portal resolves to 'vet'
  assert.equal(resolveEffectiveChatRole(adoptionThread, 'owner', 'publisher1'), 'vet');
  assert.equal(isThreadArchivedForRole(adoptionThread, 'owner', 'publisher1'), false);
  assert.equal(
    getThreadUnreadCount({ thread: adoptionThread, viewerRole: 'owner', currentUserUid: 'publisher1', readStateMap: {} }),
    2
  );
  assert.equal(
    countTotalUnreadForThreads({ threads: [adoptionThread], viewerRole: 'owner', currentUserUid: 'publisher1', readStateMap: {} }),
    2
  );

  // Vet-inquirer viewing from vet portal resolves to 'owner'
  const vetInquiryThread: ChatThread = {
    ...adoptionThread,
    lastSenderRole: 'vet',
    unreadOwnerCount: 1,
    unreadVetCount: 0,
    archivedByOwner: false,
    archivedByVet: true,
  };
  assert.equal(resolveEffectiveChatRole(vetInquiryThread, 'vet', 'inquirer1'), 'owner');
  assert.equal(isThreadArchivedForRole(vetInquiryThread, 'vet', 'inquirer1'), false);
  assert.equal(
    getThreadUnreadCount({ thread: vetInquiryThread, viewerRole: 'vet', currentUserUid: 'inquirer1', readStateMap: {} }),
    1
  );

  // Clinical threads keep viewerRole untouched even if UIDs match
  assert.equal(resolveEffectiveChatRole(threadVet, 'owner', 'vet_1'), 'owner');
  assert.equal(resolveEffectiveChatRole(threadVet, 'vet', 'owner_1'), 'vet');
});

