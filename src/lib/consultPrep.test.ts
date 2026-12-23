import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConsultationPrepChatMessage,
  buildConsultationPrepFilename,
  buildConsultationPrepSummaryNotes,
  buildConsultationPrepText,
  cleanRecordNotesForPrep,
  createEmptyConsultPrepDraft,
  hasConsultPrepInput,
  getPrepAppointmentSuggestion,
  resolveAttendingClinicForPet,
  resolveRecordOriginLabel,
  selectRecentConsultAntecedents,
  type ConsultPrepHistorySource,
} from './consultPrep';
import type { Appointment, ChatThread, Clinic } from '../types/zoovioPet';

test('selectRecentConsultAntecedents excludes samples, sorts newest first, caps at 6, and preserves source', () => {
  const source: ConsultPrepHistorySource[] = [
    {
      id: 'sample-1',
      title: 'Vacuna ficticia',
      typeLabel: 'Vacuna',
      date: '2026-12-01',
      sample: true,
    },
    {
      id: 'sample-2',
      title: 'Documento ejemplo nube',
      typeLabel: 'Vacuna',
      date: '2026-11-30',
      notes: '__sample__',
    },
    {
      id: 'r1',
      title: 'Control dermatológico',
      typeLabel: 'Consulta',
      date: '2026-05-01',
      clinic: 'Clínica El Bosque',
      notes: '[Emitido por veterinaria] Piel sin lesiones activas.',
    },
    {
      id: 'r2',
      title: 'Hemograma completo',
      typeLabel: 'Examen',
      date: '2026-09-12',
      clinic: 'LabVet',
      notes: '[Digitalizado con OCR de PetBot y verificado por el usuario] Valores normales',
    },
    {
      id: 'r3',
      title: 'Desparasitación interna',
      typeLabel: 'Fórmula',
      date: '2026-10-02',
      clinic: 'Casa',
      notes: 'Tableta oral administrada en la mañana.',
    },
    {
      id: 'r4',
      title: 'Consulta enero',
      typeLabel: 'Consulta',
      date: '2026-01-15',
    },
    {
      id: 'r5',
      title: 'Vacuna múltiple',
      typeLabel: 'Vacuna',
      date: '2026-07-10',
      notes: '__next_vaccine__:2027-07-10',
    },
    {
      id: 'r6',
      title: 'Control de peso',
      typeLabel: 'Consulta',
      date: '2026-08-20',
    },
    {
      id: 'r7',
      title: 'Revisión dental',
      typeLabel: 'Consulta',
      date: '2026-06-05',
    },
  ];

  const snapshotBefore = JSON.stringify(source);
  const selected = selectRecentConsultAntecedents(source, 6);

  assert.equal(JSON.stringify(source), snapshotBefore, 'Source entries must not be mutated');
  assert.equal(selected.length, 6, 'Should cap at 6 real events');
  assert.deepEqual(
    selected.map((s) => s.id),
    ['r3', 'r2', 'r6', 'r5', 'r7', 'r1'],
    'Should exclude samples and order newest-first'
  );
  assert.equal(selected[0].originLabel, 'Aportado por el propietario');
  assert.equal(selected[1].originLabel, 'Digitalizado con verificación del propietario');
  assert.equal(selected[5].originLabel, 'Emitido por veterinaria');
  assert.equal(selected[5].notes, 'Piel sin lesiones activas.');
  assert.equal(selected[3].notes, '', 'Internal next vaccine marker should be stripped cleanly');
});

test('resolveRecordOriginLabel and cleanRecordNotesForPrep handle empty and tagged strings', () => {
  assert.equal(resolveRecordOriginLabel(undefined), 'Aportado por el propietario');
  assert.equal(
    resolveRecordOriginLabel('[Emitido por veterinaria] Hallazgo'),
    'Emitido por veterinaria'
  );
  assert.equal(
    resolveRecordOriginLabel('Texto · [Digitalizado con OCR de PetBot y verificado por el usuario]'),
    'Digitalizado con verificación del propietario'
  );
  assert.equal(
    cleanRecordNotesForPrep('Resumen clínico · [Recordatorio creado con PetBot]'),
    'Resumen clínico'
  );
});

test('buildConsultationPrepText formats answers, checklist, origins, and disclaimer cleanly', () => {
  const draft = createEmptyConsultPrepDraft();
  draft.reason = 'Picazón frecuente en oreja izquierda';
  draft.symptoms = 'Se rasca y sacude la cabeza desde el lunes.';
  draft.onsetDate = '2026-11-16';
  draft.frequency = 'Cada 2 horas';
  draft.evolution = 'Leve enrojecimiento sin secreción.';
  draft.questions = '¿Necesita cultivo ótico?';
  draft.checklist.medsReviewed = true;
  draft.checklist.questionsPrepared = true;

  const antecedents = selectRecentConsultAntecedents([
    {
      id: 'a1',
      title: 'Limpieza auditiva previa',
      typeLabel: 'Consulta',
      date: '2026-10-15',
      clinic: 'Clínica San Martín',
      notes: '[Emitido por veterinaria] Buena evolución.',
    },
    {
      id: 'a2',
      title: 'Carnet antirrábica',
      typeLabel: 'Vacuna',
      date: '2026-09-01',
      clinic: 'Tutor',
    },
  ]);

  const txt = buildConsultationPrepText({
    petName: 'Luna Sofía',
    speciesLabel: 'Perro',
    preparedAtIso: '2026-11-20T14:30:00Z',
    draft,
    antecedents,
  });

  assert.match(txt, /Mascota: Luna Sofía \(Perro\)/);
  assert.match(txt, /Fecha de preparación: 2026-11-20 14:30/);
  assert.match(txt, /Picazón frecuente en oreja izquierda/);
  assert.match(txt, /¿Necesita cultivo ótico\?/);
  assert.match(txt, /\[x\] Medicamentos y tratamientos revisados/);
  assert.match(txt, /\[ \] Vacunas, alergias y documentos disponibles/);
  assert.match(txt, /\[x\] Preguntas para el profesional preparadas/);
  assert.match(txt, /Estado de verificación \/ origen: Emitido por veterinaria/);
  assert.match(txt, /Estado de verificación \/ origen: Aportado por el propietario/);
  assert.match(txt, /AVISO IMPORTANTE/);
  assert.match(txt, /No constituye un registro clínico/);
});

test('buildConsultationPrepFilename produces a sanitized .txt filename', () => {
  const filename = buildConsultationPrepFilename('Luna & Max!');
  assert.match(filename, /^Zoovio-Pet-Preparacion-Consulta-luna-max-\d{4}-\d{2}-\d{2}\.txt$/);
});

test('hasConsultPrepInput enables only when owner fills clinical prep details or checklist', () => {
  const empty = createEmptyConsultPrepDraft();
  assert.equal(hasConsultPrepInput(empty), false);

  assert.equal(hasConsultPrepInput({ ...empty, reason: 'Control general' }), true);
  assert.equal(hasConsultPrepInput({ ...empty, symptoms: 'Tos leve nocturna' }), true);
  assert.equal(
    hasConsultPrepInput({
      ...empty,
      checklist: { ...empty.checklist, medsReviewed: true },
    }),
    true
  );
});

test('resolveAttendingClinicForPet prioritizes active appointment, then passport, then chat/history', () => {
  const clinics: Clinic[] = [
    {
      id: 'c1',
      ownerId: 'vet1',
      name: 'Clínica Veterinaria Bosque Verde',
      specialty: 'Preventiva',
      address: 'Calle 72',
      city: 'Bogotá',
      hours: '8-19',
      clinicContact: '601 555',
      vetName: 'Dra. Camila',
      avatarUrl: '',
      isActive: true,
    } as Clinic,
    {
      id: 'c2',
      ownerId: 'vet2',
      name: 'Hospital Veterinario Laureles',
      specialty: 'Urgencias',
      address: 'Circular 4',
      city: 'Medellín',
      hours: '24h',
      clinicContact: '604 555',
      vetName: 'Dra. Sofía',
      avatarUrl: '',
      isActive: true,
    } as Clinic,
  ];

  const appts: Appointment[] = [
    {
      id: 'a1',
      ownerId: 'u1',
      ownerName: 'Tutor',
      petId: 'luna',
      petName: 'Luna',
      petSpecies: 'Perro',
      clinicId: 'c2',
      clinicName: 'Hospital Veterinario Laureles',
      clinicOwnerId: 'vet2',
      packetId: '',
      reason: 'Control',
      requestedDate: '2026-11-28',
      requestedTime: '10:00',
      status: 'confirmada',
      clinicNotes: '',
      ownerNotes: '',
    },
  ];

  const byAppt = resolveAttendingClinicForPet({
    petId: 'luna',
    habitualClinicName: 'Clínica Veterinaria Bosque Verde',
    clinics,
    appointments: appts,
    chatThreads: [],
    historyEntries: [],
  });
  assert.equal(byAppt.clinic?.id, 'c2');
  assert.equal(byAppt.matchSource, 'cita_activa');

  const byPassport = resolveAttendingClinicForPet({
    petId: 'max',
    habitualClinicName: 'hospital veterinario laureles',
    clinics,
    appointments: appts,
    chatThreads: [],
    historyEntries: [],
  });
  assert.equal(byPassport.clinic?.id, 'c2');
  assert.equal(byPassport.matchSource, 'pasaporte');

  const threads: ChatThread[] = [
    {
      id: 't1',
      ownerId: 'u1',
      ownerName: 'Tutor',
      petId: 'milo',
      petName: 'Milo',
      clinicId: 'c2',
      clinicName: 'Hospital Veterinario Laureles',
      clinicOwnerId: 'vet2',
      lastMessage: 'Hola',
      lastSenderRole: 'owner',
    },
  ];

  const byChat = resolveAttendingClinicForPet({
    petId: 'milo',
    clinics,
    appointments: [],
    chatThreads: threads,
    historyEntries: [],
  });
  assert.equal(byChat.clinic?.id, 'c2');
  assert.equal(byChat.matchSource, 'chat_directo');
});

test('buildConsultationPrepSummaryNotes and chat message stay concise and bounded', () => {
  const draft = {
    ...createEmptyConsultPrepDraft(),
    reason: 'Picazón en oídos',
    symptoms: 'Se rasca seguido y sacude la cabeza',
    questions: '¿Requiere gotas óticas?',
  };
  const summary = buildConsultationPrepSummaryNotes(draft, []);
  const chatMsg = buildConsultationPrepChatMessage({
    petName: 'Luna',
    speciesLabel: 'Perro',
    draft,
  });

  assert.ok(summary.length <= 980);
  assert.match(summary, /Se rasca seguido/);
  assert.match(chatMsg, /Preparación de consulta enviada para Luna/);
  assert.match(chatMsg, /Picazón en oídos/);
});

test('preparation reuses only the current pet appointment, never guesses a directory recipient', () => {
  const active = {id:'c1',isActive:true} as Clinic;
  const disabled = {id:'c2',isActive:false} as Clinic;
  const appointment = {petId:'luna',clinicId:'c1',reason:'  Control preventivo ',status:'confirmada'} as Appointment;
  assert.deepEqual(getPrepAppointmentSuggestion(appointment,'luna',[active,disabled]),{reason:'Control preventivo',clinicId:'c1'});
  assert.deepEqual(getPrepAppointmentSuggestion(appointment,'milo',[active]),{reason:'',clinicId:''});
  assert.deepEqual(getPrepAppointmentSuggestion({...appointment,status:'cancelada'},'luna',[active]),{reason:'',clinicId:''});
  assert.deepEqual(getPrepAppointmentSuggestion({...appointment,status:'completada'},'luna',[active]),{reason:'',clinicId:''});
  assert.deepEqual(getPrepAppointmentSuggestion({...appointment,clinicId:'c2'},'luna',[active,disabled]),{reason:'Control preventivo',clinicId:''});
  assert.deepEqual(getPrepAppointmentSuggestion({...appointment,clinicId:'missing'},'luna',[active]),{reason:'Control preventivo',clinicId:''});
});
