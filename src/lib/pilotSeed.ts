import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ASSETS } from '../types/zoovioPet';
import { sanitizeDocId } from './files';
import { db, handleFirestoreError, OperationType } from './firebase';

export async function seedPilotWorkspace(
  uid: string,
  displayName: string
): Promise<{ clinicId: string; lunaId: string }> {
  const clinicId = sanitizeDocId('clinic');
  const lunaId = sanitizeDocId('pet');
  const miloId = sanitizeDocId('pet');
  const kokoId = sanitizeDocId('pet');
  const packetId = sanitizeDocId('pkt');
  const apptId = sanitizeDocId('appt');
  const threadId = sanitizeDocId('thr');

  const now = serverTimestamp();

  // Step 1: Create parent entities first so Master Gate exists() checks succeed on subcollections
  const parentBatch = writeBatch(db);

  parentBatch.set(doc(db, 'clinics', clinicId), {
    ownerId: uid,
    name: 'Clínica Veterinaria Bosque Verde',
    specialty: 'Medicina preventiva, dermatología y urgencias',
    address: 'Calle 72 # 14-38, Chapinero',
    city: 'Bogotá',
    hours: 'Lun–Sáb 08:00 – 19:00',
    clinicContact: '601 555 0194 · recepción@bosqueverde.vet',
    vetName: 'Dra. Camila Restrepo',
    avatarUrl: ASSETS.VET_AVATAR,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  parentBatch.set(doc(db, 'pets', lunaId), {
    ownerId: uid,
    name: 'Luna',
    species: 'Perro',
    breed: 'Labrador Mestizo',
    birthDate: '2022-04-12',
    weightKg: 18.4,
    sex: 'Hembra',
    microchip: '900118000492175',
    neutered: true,
    photoUrl: ASSETS.LUNA_AVATAR,
    emergencyContact: 'Hermano (Andrés) · 310 555 0142',
    notes: 'Suele ponerse nerviosa en sala de espera; responder muy bien con premios suaves.',
    createdAt: now,
    updatedAt: now,
  });

  parentBatch.set(doc(db, 'pets', miloId), {
    ownerId: uid,
    name: 'Milo',
    species: 'Gato',
    breed: 'Tabby Europeo',
    birthDate: '2023-09-03',
    weightKg: 4.6,
    sex: 'Macho',
    microchip: '900118000511092',
    neutered: true,
    photoUrl: ASSETS.MILO_AVATAR,
    emergencyContact: `${displayName} · Contacto principal`,
    notes: 'Gato de interior. Sensible a cambios bruscos de alimento.',
    createdAt: now,
    updatedAt: now,
  });

  parentBatch.set(doc(db, 'pets', kokoId), {
    ownerId: uid,
    name: 'Koko',
    species: 'Otro',
    breed: 'Conejo Belier',
    birthDate: '2024-02-18',
    weightKg: 2.1,
    sex: 'Macho',
    microchip: '',
    neutered: true,
    photoUrl: '',
    emergencyContact: `${displayName} · Contacto principal`,
    notes: 'Dieta alta en heno timothy. Control dental semestral.',
    createdAt: now,
    updatedAt: now,
  });

  try {
    await parentBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'clinics / pets (pilot seed)');
  }

  // Step 2: Populate subcollections, shared packet, appointment, and chat thread
  const detailBatch = writeBatch(db);

  const lunaRecords = [
    {
      id: sanitizeDocId('rec'),
      category: 'alergia',
      title: 'Alergia alimentaria a proteína de pollo',
      date: '2025-08-19',
      clinicOrVet: 'Clínica Veterinaria El Nogal',
      severityOrDose: 'Severa · Picazón e inflamación en orejas',
      nextDueDate: '',
      status: 'critico',
      notes: 'Dieta estricta con proteína hidrolizada o salmón. Evitar snacks con subproductos aviares.',
    },
    {
      id: sanitizeDocId('rec'),
      category: 'alergia',
      title: 'Reacción cutánea leve a Amoxicilina',
      date: '2024-11-04',
      clinicOrVet: 'Dr. Julián Méndez',
      severityOrDose: 'Moderada · Enrojecimiento ventral',
      nextDueDate: '',
      status: 'critico',
      notes: 'Consultar alternativa antibiótica antes de formular.',
    },
    {
      id: sanitizeDocId('rec'),
      category: 'medicamento',
      title: 'Oclacitinib (Apoquel) 5.4 mg',
      date: '2026-10-28',
      clinicOrVet: 'Dra. Camila Restrepo',
      severityOrDose: '1 tableta cada 24 horas',
      nextDueDate: '2026-11-28',
      status: 'vigente',
      notes: 'Control de prurito estacional. Evaluar evolución de piel en el control de noviembre.',
    },
    {
      id: sanitizeDocId('rec'),
      category: 'vacuna',
      title: 'Vacuna Antirrábica + Pentavalente anual',
      date: '2026-03-14',
      clinicOrVet: 'Clínica Veterinaria Bosque Verde',
      severityOrDose: 'Lote RB-2026-88A',
      nextDueDate: '2027-03-14',
      status: 'vigente',
      notes: 'Sin reacciones posteriores. Sello registrado en carné físico y digital.',
    },
    {
      id: sanitizeDocId('rec'),
      category: 'vacuna',
      title: 'Refuerzo anual Bordetella (Tos de las perreras)',
      date: '2025-11-21',
      clinicOrVet: 'Clínica Veterinaria Bosque Verde',
      severityOrDose: 'Lote BD-2025-41C',
      nextDueDate: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
      status: 'pendiente',
      notes: 'Próximo refuerzo anual requerido para guardería y controles preventivos.',
    },
    {
      id: sanitizeDocId('rec'),
      category: 'consulta',
      title: 'Consulta dermatológica por dermatitis atópica',
      date: '2026-10-28',
      clinicOrVet: 'Dra. Camila Restrepo',
      severityOrDose: 'Control en 3 semanas',
      nextDueDate: '2026-11-20',
      status: 'completado',
      notes: 'Se observó eritema en pliegues axilares. Se ordenó baño medicado con clorhexidina 2 veces por semana.',
    },
  ];

  for (const rec of lunaRecords) {
    detailBatch.set(doc(db, 'pets', lunaId, 'records', rec.id), {
      petId: lunaId,
      ownerId: uid,
      category: rec.category,
      title: rec.title,
      date: rec.date,
      clinicOrVet: rec.clinicOrVet,
      severityOrDose: rec.severityOrDose,
      nextDueDate: rec.nextDueDate,
      status: rec.status,
      notes: rec.notes,
      createdAt: now,
      updatedAt: now,
    });
  }

  detailBatch.set(doc(db, 'pets', miloId, 'records', sanitizeDocId('rec')), {
    petId: miloId,
    ownerId: uid,
    category: 'vacuna',
    title: 'Triple Felina (Refuerzo anual)',
    date: '2026-05-10',
    clinicOrVet: 'Clínica Veterinaria Bosque Verde',
    severityOrDose: 'Lote TF-9021',
    nextDueDate: '2027-05-10',
    status: 'vigente',
    notes: 'Peso estable en 4.6 kg. Vacuna aplicada sin novedad.',
    createdAt: now,
    updatedAt: now,
  });

  const lunaDocs = [
    {
      id: sanitizeDocId('doc'),
      title: 'Carné de vacunación actualizado 2026',
      docType: 'carne_vacunas',
      availability: 'disponible',
      date: '2026-03-14',
      clinicSource: 'Clínica Veterinaria Bosque Verde',
      fileName: 'carne_vacunas_luna.txt',
      mimeType: 'text/plain',
      fileDataUrl: '',
      notes: 'Incluye registro de Antirrábica y Pentavalente 2026.',
    },
    {
      id: sanitizeDocId('doc'),
      title: 'Fórmula dermatológica (Apoquel + Champú clorhexidina)',
      docType: 'formula',
      availability: 'disponible',
      date: '2026-10-28',
      clinicSource: 'Dra. Camila Restrepo',
      fileName: 'formula_dermatologia_oct2026.txt',
      mimeType: 'text/plain',
      fileDataUrl: '',
      notes: 'Fórmula entregada al hermano después de la última consulta.',
    },
    {
      id: sanitizeDocId('doc'),
      title: 'Resultados cuadro hemático completo',
      docType: 'laboratorio',
      availability: 'pendiente_recibir',
      date: '2026-11-15',
      clinicSource: 'Laboratorio VetLab',
      fileName: '',
      mimeType: '',
      fileDataUrl: '',
      notes: 'La clínica quedó de enviar el PDF por correo esta semana.',
    },
    {
      id: sanitizeDocId('doc'),
      title: 'Resumen clínico anterior (Clínica El Nogal 2025)',
      docType: 'resumen_atencion',
      availability: 'pendiente_solicitar',
      date: '2025-08-19',
      clinicSource: 'Clínica Veterinaria El Nogal',
      fileName: '',
      mimeType: '',
      fileDataUrl: '',
      notes: 'Pendiente pedir copia digital del episodio de alergia alimentaria.',
    },
  ];

  for (const d of lunaDocs) {
    detailBatch.set(doc(db, 'pets', lunaId, 'documents', d.id), {
      petId: lunaId,
      ownerId: uid,
      title: d.title,
      docType: d.docType,
      availability: d.availability,
      date: d.date,
      clinicSource: d.clinicSource,
      fileName: d.fileName,
      mimeType: d.mimeType,
      fileDataUrl: d.fileDataUrl,
      notes: d.notes,
      createdAt: now,
      updatedAt: now,
    });
  }

  detailBatch.set(doc(db, 'sharedPackets', packetId), {
    ownerId: uid,
    petId: lunaId,
    petName: 'Luna',
    petSpecies: 'Perro',
    petBreed: 'Labrador Mestizo',
    petWeightKg: 18.4,
    petPhotoUrl: ASSETS.LUNA_AVATAR,
    clinicId,
    clinicName: 'Clínica Veterinaria Bosque Verde',
    clinicOwnerId: uid,
    reason: 'Control de piel por picazón en orejas y axilas',
    summaryNotes:
      'Presenta enrojecimiento leve desde hace 4 días. Confirmamos que no ha comido pollo y sigue con Apoquel 5.4 mg diario.',
    allergiesSnapshot: [
      'Alergia alimentaria a proteína de pollo (Severa)',
      'Reacción cutánea leve a Amoxicilina (Moderada)',
    ],
    medicationsSnapshot: ['Oclacitinib (Apoquel) 5.4 mg — 1 tableta cada 24 h'],
    vaccinesSnapshot: ['Antirrábica + Pentavalente anual (Vigente hasta 2027-03-14)'],
    attachedDocumentTitles: [
      'Carné de vacunación actualizado 2026',
      'Fórmula dermatológica (Apoquel + Champú clorhexidina)',
    ],
    status: 'activo',
    createdAt: now,
    updatedAt: now,
  });

  detailBatch.set(doc(db, 'appointments', apptId), {
    ownerId: uid,
    ownerName: displayName,
    petId: lunaId,
    petName: 'Luna',
    petSpecies: 'Perro',
    clinicId,
    clinicName: 'Clínica Veterinaria Bosque Verde',
    clinicOwnerId: uid,
    packetId,
    reason: 'Control dermatológico por picazón en piel',
    requestedDate: '2026-11-21',
    requestedTime: '10:30',
    status: 'solicitada',
    clinicNotes: '',
    ownerNotes: 'Compartimos la ficha con alergias y fórmula actual antes de ir.',
    createdAt: now,
    updatedAt: now,
  });

  // Additional appointments across recent months & species so the clinic dashboard shows real multi-month volume
  const extraSeedAppts: {
    id: string;
    petId: string;
    petName: string;
    petSpecies: 'Perro' | 'Gato' | 'Otro';
    reason: string;
    requestedDate: string;
    requestedTime: string;
    targetStatus: 'completada' | 'confirmada' | 'cancelada';
    clinicNotes: string;
  }[] = [
    {
      id: sanitizeDocId('appt'),
      petId: miloId,
      petName: 'Milo',
      petSpecies: 'Gato',
      reason: 'Refuerzo anual Triple Felina y control de peso',
      requestedDate: '2026-06-14',
      requestedTime: '09:30',
      targetStatus: 'completada',
      clinicNotes: 'Vacuna aplicada sin reacciones. Peso 4.6 kg.',
    },
    {
      id: sanitizeDocId('appt'),
      petId: lunaId,
      petName: 'Luna',
      petSpecies: 'Perro',
      reason: 'Limpieza de oídos y revisión preventiva',
      requestedDate: '2026-07-19',
      requestedTime: '11:00',
      targetStatus: 'completada',
      clinicNotes: 'Sin otitis activa. Continuar limpieza semanal.',
    },
    {
      id: sanitizeDocId('appt'),
      petId: kokoId,
      petName: 'Koko',
      petSpecies: 'Otro',
      reason: 'Control dental y recorte de uñas',
      requestedDate: '2026-07-28',
      requestedTime: '16:00',
      targetStatus: 'completada',
      clinicNotes: 'Incisivos alineados, sin desgaste irregular.',
    },
    {
      id: sanitizeDocId('appt'),
      petId: lunaId,
      petName: 'Luna',
      petSpecies: 'Perro',
      reason: 'Evaluación por alergia alimentaria',
      requestedDate: '2026-08-19',
      requestedTime: '15:30',
      targetStatus: 'completada',
      clinicNotes: 'Inicio de dieta con proteína hidrolizada.',
    },
    {
      id: sanitizeDocId('appt'),
      petId: miloId,
      petName: 'Milo',
      petSpecies: 'Gato',
      reason: 'Chequeo digestivo por cambio de alimento',
      requestedDate: '2026-09-10',
      requestedTime: '10:00',
      targetStatus: 'completada',
      clinicNotes: 'Hidratación normal, transición gradual de dieta.',
    },
    {
      id: sanitizeDocId('appt'),
      petId: kokoId,
      petName: 'Koko',
      petSpecies: 'Otro',
      reason: 'Chequeo respiratorio preventivo',
      requestedDate: '2026-09-24',
      requestedTime: '14:30',
      targetStatus: 'cancelada',
      clinicNotes: 'Reagendada por el tutor para el mes siguiente.',
    },
    {
      id: sanitizeDocId('appt'),
      petId: lunaId,
      petName: 'Luna',
      petSpecies: 'Perro',
      reason: 'Consulta dermatológica por dermatitis atópica',
      requestedDate: '2026-10-28',
      requestedTime: '09:00',
      targetStatus: 'completada',
      clinicNotes: 'Se ordena Apoquel 5.4 mg y baño medicado.',
    },
    {
      id: sanitizeDocId('appt'),
      petId: miloId,
      petName: 'Milo',
      petSpecies: 'Gato',
      reason: 'Control de desparasitación interna',
      requestedDate: '2026-10-15',
      requestedTime: '17:00',
      targetStatus: 'completada',
      clinicNotes: 'Esquema antiparasitario completado.',
    },
    {
      id: sanitizeDocId('appt'),
      petId: kokoId,
      petName: 'Koko',
      petSpecies: 'Otro',
      reason: 'Revisión dental de seguimiento',
      requestedDate: '2026-11-26',
      requestedTime: '11:30',
      targetStatus: 'confirmada',
      clinicNotes: 'Traer muestra de heno habitual.',
    },
  ];

  for (const ex of extraSeedAppts) {
    detailBatch.set(doc(db, 'appointments', ex.id), {
      ownerId: uid,
      ownerName: displayName,
      petId: ex.petId,
      petName: ex.petName,
      petSpecies: ex.petSpecies,
      clinicId,
      clinicName: 'Clínica Veterinaria Bosque Verde',
      clinicOwnerId: uid,
      packetId: '',
      reason: ex.reason,
      requestedDate: ex.requestedDate,
      requestedTime: ex.requestedTime,
      status: 'solicitada',
      clinicNotes: '',
      ownerNotes: '',
      createdAt: now,
      updatedAt: now,
    });
  }

  detailBatch.set(doc(db, 'chatThreads', threadId), {
    ownerId: uid,
    ownerName: displayName,
    petId: lunaId,
    petName: 'Luna',
    clinicId,
    clinicName: 'Clínica Veterinaria Bosque Verde',
    clinicOwnerId: uid,
    lastMessage:
      'Hola equipo, solicité cita para Luna el sábado y compartí su ficha de alergias y fórmula.',
    lastSenderRole: 'owner',
    lastMessageAt: now,
    createdAt: now,
    updatedAt: now,
  });

  detailBatch.set(doc(db, 'chatThreads', threadId, 'messages', sanitizeDocId('msg')), {
    threadId,
    ownerId: uid,
    clinicOwnerId: uid,
    senderId: uid,
    senderName: displayName,
    senderRole: 'owner',
    messageType: 'texto',
    healthStatus: '',
    text: 'Hola equipo, solicité cita para Luna el sábado y compartí su ficha de alergias y fórmula.',
    attachmentPacketId: packetId,
    attachmentTitle: 'Ficha de consulta · Control de piel',
    createdAt: now,
  });

  try {
    await detailBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'pets/subcollections (pilot seed)');
  }

  const seedServices = [
    {
      category: 'consulta',
      name: 'Consulta médica general',
      description: 'Valoración física completa, toma de peso y plan diagnóstico.',
      durationMinutes: 30,
      priceCop: 75000,
    },
    {
      category: 'vacunacion',
      name: 'Vacunación y refuerzos anuales',
      description: 'Aplicación de vacuna con verificación de historial y lote.',
      durationMinutes: 20,
      priceCop: 65000,
    },
    {
      category: 'desparasitacion',
      name: 'Desparasitación interna y externa',
      description: 'Dosificación calculada según peso actual del paciente.',
      durationMinutes: 20,
      priceCop: 48000,
    },
    {
      category: 'peluqueria',
      name: 'Peluquería y baño medicado',
      description: 'Baño dermatológico con clorhexidina, oídos y uñas.',
      durationMinutes: 90,
      priceCop: 85000,
    },
    {
      category: 'control',
      name: 'Control preventivo y seguimiento',
      description: 'Evaluación de evolución clínica y ajuste de fórmula.',
      durationMinutes: 25,
      priceCop: 55000,
    },
  ];

  const extraBatch = writeBatch(db);
  const extraNow = serverTimestamp();

  for (const srv of seedServices) {
    extraBatch.set(doc(db, 'clinicServices', sanitizeDocId('srv')), {
      clinicId,
      ownerId: uid,
      category: srv.category,
      name: srv.name,
      description: srv.description,
      durationMinutes: srv.durationMinutes,
      priceCop: srv.priceCop,
      isActive: true,
      createdAt: extraNow,
      updatedAt: extraNow,
    });
  }

  const planId = sanitizeDocId('plan');
  const todayIso = new Date().toISOString().slice(0, 10);
  const twoDaysAgoIso = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  const oneDayAgoIso = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  extraBatch.set(doc(db, 'medicationPlans', planId), {
    ownerId: uid,
    clinicOwnerId: uid,
    petId: lunaId,
    petName: 'Luna',
    medicationName: 'Oclacitinib (Apoquel) 5.4 mg',
    dosage: '1 tableta',
    timesPerDay: 2,
    dailyTimes: ['08:00', '20:00'],
    startDate: twoDaysAgoIso,
    durationDays: 10,
    instructions: 'Administrar con alimento para control dermatológico.',
    prescribedBy: 'Dra. Camila Restrepo · Bosque Verde',
    status: 'activo',
    createdAt: extraNow,
    updatedAt: extraNow,
  });

  try {
    await extraBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'clinicServices / medicationPlans (pilot seed)');
  }

  // Step 3: Transition historical/confirmed pilot appointments via clinic owner status updates & seed dose logs
  const statusBatch = writeBatch(db);
  const statusTime = serverTimestamp();
  for (const ex of extraSeedAppts) {
    statusBatch.update(doc(db, 'appointments', ex.id), {
      status: ex.targetStatus,
      clinicNotes: ex.clinicNotes,
      updatedAt: statusTime,
    });
  }

  const seedDoses = [
    { doseDate: twoDaysAgoIso, slotIndex: 0, scheduledTime: '08:00' },
    { doseDate: twoDaysAgoIso, slotIndex: 1, scheduledTime: '20:00' },
    { doseDate: oneDayAgoIso, slotIndex: 0, scheduledTime: '08:00' },
  ];
  for (const d of seedDoses) {
    statusBatch.set(doc(db, 'medicationPlans', planId, 'doseLogs', sanitizeDocId('dose')), {
      planId,
      ownerId: uid,
      clinicOwnerId: uid,
      petId: lunaId,
      doseDate: d.doseDate,
      slotIndex: d.slotIndex,
      scheduledTime: d.scheduledTime,
      taken: true,
      administeredAtIso: `${d.doseDate}T${d.scheduledTime}:05`,
      notes: 'Toma registrada sin novedad',
      createdAt: statusTime,
      updatedAt: statusTime,
    });
  }
  void todayIso;

  try {
    await statusBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'appointments / doseLogs (pilot seed)');
  }

  return { clinicId, lunaId };
}
