import { getTodayLocalIso } from './careHub';
import type {
  Appointment,
  ChatMessage,
  ChatThread,
  Clinic,
  ClinicService,
  ClinicVetOp,
  LegalDocumentVersion,
  MedicalRecord,
  MedicationDoseLog,
  MedicationPlan,
  OwnerMedicationAdherenceLog,
  OwnerPetEntry,
  OwnerPrivacySettings,
  Pet,
  PetDocument,
  PetPassport,
  PilotFeedbackItem,
  PilotOnboardingState,
  PilotParticipant,
  QrAccessToken,
  QrPublicVisibility,
  SharedPacket,
  VetClinicBranch,
  VetStaffMember,
  VeterinaryTriageEntry,
} from '../types/zoovioPet';

export interface IsolatedPilotDemoState {
  demoOwnerUid: string;
  demoOwnerName: string;
  demoOwnerEmail: string;
  demoVetOwnerUid: string;
  demoVetName: string;
  demoClinic: Clinic;
  pets: Pet[];
  passportsByPetId: Record<string, PetPassport>;
  recordsByPetId: Record<string, MedicalRecord[]>;
  documentsByPetId: Record<string, PetDocument[]>;
  ownerEntries: OwnerPetEntry[];
  privacySettings: OwnerPrivacySettings;
  clinics: Clinic[];
  clinicServices: ClinicService[];
  appointments: Appointment[];
  medicationPlans: MedicationPlan[];
  doseLogsByPlan: Record<string, MedicationDoseLog[]>;
  ownerAdherenceLogsByPlan: Record<string, OwnerMedicationAdherenceLog[]>;
  chatThreads: ChatThread[];
  messagesByThread: Record<string, ChatMessage[]>;
  qrTokens: QrAccessToken[];
  sharedPackets: SharedPacket[];
  clinicVetOps: ClinicVetOp[];
  onboardingOwner: PilotOnboardingState;
  onboardingVet: PilotOnboardingState;
  feedbackItems: PilotFeedbackItem[];
  publishedLegalDocs: LegalDocumentVersion[];
}

export const DEMO_SYNTHETIC_IDENTIFIERS = {
  ownerEmail: 'ana.tutor.demo@ejemplo.invalid',
  vetEmail: 'clinica.alba.demo@ejemplo.invalid',
  syntheticPhone: '+573000000000',
  secondarySyntheticPhone: '+573000000001',
} as const;

function makeSyntheticTimestamp(iso: string): Clinic['createdAt'] {
  const ms = Date.parse(iso) || Date.now();
  const seconds = Math.floor(ms / 1000);
  return {
    seconds,
    nanoseconds: 0,
    toDate: () => new Date(ms),
    toMillis: () => ms,
    isEqual: () => false,
    toJSON: () => ({ seconds, nanoseconds: 0, type: 'timestamp' }),
    valueOf: () => String(ms),
  } as unknown as Clinic['createdAt'];
}

export function createIsolatedPilotDemoState(): IsolatedPilotDemoState {
  const demoOwnerUid = 'demo_owner_sintetico';
  const demoVetOwnerUid = 'demo_vet_sintetico';
  const demoClinicId = 'demo_clinic_alba';
  const today = getTodayLocalIso();
  const nextDemoVaccineDate = new Date();
  nextDemoVaccineDate.setDate(nextDemoVaccineDate.getDate() + 5);
  const nextDemoVaccine = [nextDemoVaccineDate.getFullYear(), nextDemoVaccineDate.getMonth() + 1, nextDemoVaccineDate.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-');
  const nextDemoFollowUp = '2027-12-20';
  const nowIso = new Date().toISOString();
  const tsNow = makeSyntheticTimestamp(nowIso);

  const petLuna: Pet = {
    id: 'demo_pet_luna',
    ownerId: demoOwnerUid,
    name: 'Luna Demo',
    species: 'Perro',
    breed: 'Mestizo mediano',
    sex: 'Hembra',
    neutered: true,
    birthDate: '2022-04-12',
    weightKg: 14.2,
    microchip: '900000000000101',
    photoUrl: '',
    emergencyContact: `Ana Tutor Demo · ${DEMO_SYNTHETIC_IDENTIFIERS.syntheticPhone}`,
    notes: 'Paciente sintético para recorrido guiado del piloto Zoovio Pet.',
    size: 'mediano',
    profileStatus: 'activo',
    habitualClinicId: demoClinicId,
    habitualClinicName: 'Clínica Veterinaria Alba Demo',
    createdAt: tsNow,
    updatedAt: tsNow,
  };

  const petMilo: Pet = {
    id: 'demo_pet_milo',
    ownerId: demoOwnerUid,
    name: 'Milo Demo',
    species: 'Gato',
    breed: 'Doméstico pelo corto',
    sex: 'Macho',
    neutered: true,
    birthDate: '2023-08-20',
    weightKg: 4.5,
    microchip: '900000000000202',
    photoUrl: '',
    emergencyContact: `Ana Tutor Demo · ${DEMO_SYNTHETIC_IDENTIFIERS.syntheticPhone}`,
    notes: 'Paciente felino sintético de demostración.',
    size: 'pequeno',
    profileStatus: 'activo',
    habitualClinicId: demoClinicId,
    habitualClinicName: 'Clínica Veterinaria Alba Demo',
    createdAt: tsNow,
    updatedAt: tsNow,
  };

  const demoClinic: Clinic = {
    id: demoClinicId,
    ownerId: demoVetOwnerUid,
    name: 'Clínica Veterinaria Alba Demo',
    specialty: 'Medicina preventiva, dermatología y vacunación',
    city: 'Ciudad Piloto',
    address: 'Avenida Central 100 · Sede Demostración',
    hours: 'Lun–Sáb 08:00 – 18:00',
    clinicContact: `${DEMO_SYNTHETIC_IDENTIFIERS.secondarySyntheticPhone} · ${DEMO_SYNTHETIC_IDENTIFIERS.vetEmail}`,
    phone: DEMO_SYNTHETIC_IDENTIFIERS.secondarySyntheticPhone,
    vetName: 'Dr. Mateo Demo · MV TP-0000',
    avatarUrl: '',
    isActive: true,
    verified: true,
    lat: 4.65,
    lng: -74.08,
    createdAt: tsNow,
    updatedAt: tsNow,
  };

  const lunaVisibility: QrPublicVisibility = {
    showPhoto: true,
    showPhysicalTraits: true,
    showEmergencyContact: true,
    showAllergies: true,
    showHabitualClinic: true,
    showLostBanner: false,
  };

  const miloVisibility: QrPublicVisibility = {
    showPhoto: true,
    showPhysicalTraits: false,
    showEmergencyContact: false,
    showAllergies: true,
    showHabitualClinic: true,
    showLostBanner: false,
  };

  const passportsByPetId: Record<string, PetPassport> = {
    [petLuna.id]: {
      petId: petLuna.id,
      ownerId: demoOwnerUid,
      passportCode: 'ZV-DEMO-LUNA-01',
      physicalTraits: 'Mestizo mediano pelaje dorado, collar turquesa (Demo)',
      allergies: ['Pollo procesado (sensibilidad leve)'],
      noKnownAllergies: false,
      chronicConditions: ['Control dermatológico estacional'],
      permanentMedications: ['Suplemento Omega-3 dermatológico (Demo)'],
      habitualClinicName: demoClinic.name,
      habitualClinicPhone: DEMO_SYNTHETIC_IDENTIFIERS.secondarySyntheticPhone,
      emergencyContactName: 'Ana Tutor Demo',
      emergencyContactRelation: 'Propietaria',
      emergencyContactPhone: DEMO_SYNTHETIC_IDENTIFIERS.syntheticPhone,
      authorizedContactNote: 'Contacto ficticio exclusivo del modo demostración.',
      ownerDisplayName: 'Ana Tutor Demo',
      publicVisibility: lunaVisibility,
      lastModifiedByUid: demoOwnerUid,
      lastModifiedByName: 'Ana Tutor Demo',
      updatedAtIso: '2026-09-10T10:00:00.000Z',
    },
    [petMilo.id]: {
      petId: petMilo.id,
      ownerId: demoOwnerUid,
      passportCode: 'ZV-DEMO-MILO-02',
      physicalTraits: 'Felino atigrado gris y blanco (Demo)',
      allergies: [],
      noKnownAllergies: true,
      chronicConditions: [],
      permanentMedications: [],
      habitualClinicName: demoClinic.name,
      habitualClinicPhone: DEMO_SYNTHETIC_IDENTIFIERS.secondarySyntheticPhone,
      emergencyContactName: 'Ana Tutor Demo',
      emergencyContactRelation: 'Propietaria',
      emergencyContactPhone: DEMO_SYNTHETIC_IDENTIFIERS.syntheticPhone,
      authorizedContactNote: 'Esquema preventivo felino de demostración.',
      ownerDisplayName: 'Ana Tutor Demo',
      publicVisibility: miloVisibility,
      lastModifiedByUid: demoOwnerUid,
      lastModifiedByName: 'Ana Tutor Demo',
      updatedAtIso: '2026-08-18T10:00:00.000Z',
    },
  };

  const recordsByPetId: Record<string, MedicalRecord[]> = {
    [petLuna.id]: [
      {
        id: 'demo_rec_1',
        petId: petLuna.id,
        ownerId: demoOwnerUid,
        category: 'vacuna',
        title: 'Control preventivo y refuerzo antirrábico',
        date: '2026-09-10',
        clinicOrVet: `${demoClinic.name} · Dr. Mateo Demo`,
        severityOrDose: '14.2 kg · Lote DEMO-RB-01',
        nextDueDate: nextDemoVaccine,
        status: 'vigente',
        notes: 'Signos vitales estables. Sin reacciones adversas posteriores.',
        clinicId: demoClinicId,
        clinicOwnerId: demoVetOwnerUid,
        creatorUid: demoVetOwnerUid,
        sourceType: 'clinic_emr',
        verificationStatus: 'registro_clinico_verificado',
        structuredType: 'vaccine',
        structuredPayloadJson: JSON.stringify({ weightKg: 14.2 }),
        createdAt: tsNow,
        updatedAt: tsNow,
      },
      {
        id: 'demo_rec_2',
        petId: petLuna.id,
        ownerId: demoOwnerUid,
        category: 'consulta',
        title: 'Evaluación dermatológica de seguimiento',
        date: '2026-06-05',
        clinicOrVet: `${demoClinic.name} · Dr. Mateo Demo`,
        severityOrDose: '13.9 kg · Control periódico',
        nextDueDate: nextDemoFollowUp,
        status: 'completado',
        notes: 'Mejoría cutánea con dieta hipoalergénica y baño medicado semanal.',
        clinicId: demoClinicId,
        clinicOwnerId: demoVetOwnerUid,
        creatorUid: demoVetOwnerUid,
        sourceType: 'clinic_emr',
        verificationStatus: 'registro_clinico_verificado',
        structuredType: 'vitals',
        structuredPayloadJson: JSON.stringify({ weightKg: 13.9 }),
        createdAt: tsNow,
        updatedAt: tsNow,
      },
    ],
    [petMilo.id]: [
      {
        id: 'demo_rec_3',
        petId: petMilo.id,
        ownerId: demoOwnerUid,
        category: 'vacuna',
        title: 'Control anual felino y triple felina',
        date: '2026-08-18',
        clinicOrVet: `${demoClinic.name} · Dr. Mateo Demo`,
        severityOrDose: '4.5 kg · Lote DEMO-TF-02',
        nextDueDate: '2027-08-18',
        status: 'vigente',
        notes: 'Mucosas rosadas, hidratación adecuada y peso ideal.',
        clinicId: demoClinicId,
        clinicOwnerId: demoVetOwnerUid,
        creatorUid: demoVetOwnerUid,
        sourceType: 'clinic_emr',
        verificationStatus: 'registro_clinico_verificado',
        structuredType: 'vaccine',
        structuredPayloadJson: JSON.stringify({ weightKg: 4.5 }),
        createdAt: tsNow,
        updatedAt: tsNow,
      },
    ],
  };

  const documentsByPetId: Record<string, PetDocument[]> = {
    [petLuna.id]: [
      {
        id: 'demo_doc_1',
        petId: petLuna.id,
        ownerId: demoOwnerUid,
        docType: 'carne_vacunas',
        availability: 'disponible',
        title: 'Certificado Vacuna Antirrábica (Demo)',
        date: '2026-09-10',
        clinicSource: `${demoClinic.name} · Dr. Mateo Demo`,
        fileName: 'certificado_antirrabica_demo.pdf',
        mimeType: 'application/pdf',
        fileDataUrl: '',
        notes: 'Documento sintético de ejemplo sin datos reales.',
        clinicId: demoClinicId,
        clinicOwnerId: demoVetOwnerUid,
        creatorUid: demoVetOwnerUid,
        sourceType: 'clinic_emr',
        verificationStatus: 'registro_clinico_verificado',
        createdAt: tsNow,
        updatedAt: tsNow,
      },
      {
        id: 'demo_doc_2',
        petId: petLuna.id,
        ownerId: demoOwnerUid,
        docType: 'laboratorio',
        availability: 'disponible',
        title: 'Perfil bioquímico básico (Demo)',
        date: '2026-06-05',
        clinicSource: `${demoClinic.name} · Dr. Mateo Demo`,
        fileName: 'perfil_bioquimico_demo.pdf',
        mimeType: 'application/pdf',
        fileDataUrl: '',
        notes: 'Parámetros hepáticos y renales dentro de rango de referencia.',
        clinicId: demoClinicId,
        clinicOwnerId: demoVetOwnerUid,
        creatorUid: demoVetOwnerUid,
        sourceType: 'clinic_emr',
        verificationStatus: 'registro_clinico_verificado',
        createdAt: tsNow,
        updatedAt: tsNow,
      },
    ],
    [petMilo.id]: [
      {
        id: 'demo_doc_3',
        petId: petMilo.id,
        ownerId: demoOwnerUid,
        docType: 'carne_vacunas',
        availability: 'disponible',
        title: 'Refuerzo Triple Felina (Demo)',
        date: '2026-08-18',
        clinicSource: `${demoClinic.name} · Dr. Mateo Demo`,
        fileName: 'triple_felina_demo.pdf',
        mimeType: 'application/pdf',
        fileDataUrl: '',
        notes: 'Ejemplo de carné digital de vacunación felina.',
        clinicId: demoClinicId,
        clinicOwnerId: demoVetOwnerUid,
        creatorUid: demoVetOwnerUid,
        sourceType: 'clinic_emr',
        verificationStatus: 'registro_clinico_verificado',
        createdAt: tsNow,
        updatedAt: tsNow,
      },
    ],
  };

  const ownerEntries: OwnerPetEntry[] = [
    {
      id: 'demo_entry_weight_1',
      petId: petLuna.id,
      ownerId: demoOwnerUid,
      entryType: 'owner_weight',
      entryDate: today,
      title: 'Pesaje en casa (báscula doméstica)',
      notes: 'Control semanal estable.',
      sourceOrigin: 'aporte_propietario',
      payloadJson: JSON.stringify({ weightKg: 14.3 }),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    {
      id: 'demo_entry_nutrition_1',
      petId: petLuna.id,
      ownerId: demoOwnerUid,
      entryType: 'nutrition_plan',
      entryDate: '2026-09-12',
      title: 'Dieta hidrolizada · 2 raciones',
      notes: 'Evitar premios con pollo.',
      sourceOrigin: 'aporte_propietario',
      payloadJson: JSON.stringify({
        foodBrand: 'Alimento hipoalergénico cordero',
        foodType: 'concentrado',
        gramsPerDay: 220,
        mealsPerDay: 2,
        waterTargetMl: 600,
        restrictions: ['Sin pollo procesado'],
        supplements: [],
        notes: 'Agua fresca permanente',
      }),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
  ];

  const clinicServices: ClinicService[] = [
    {
      id: 'demo_srv_1',
      clinicId: demoClinicId,
      ownerId: demoVetOwnerUid,
      category: 'consulta',
      name: 'Consulta médica general',
      description: 'Valoración física completa y plan preventivo.',
      durationMinutes: 30,
      priceCop: 65000,
      isActive: true,
    },
    {
      id: 'demo_srv_2',
      clinicId: demoClinicId,
      ownerId: demoVetOwnerUid,
      category: 'vacunacion',
      name: 'Refuerzo de vacunación',
      description: 'Incluye revisión previa y actualización del pasaporte.',
      durationMinutes: 20,
      priceCop: 55000,
      isActive: true,
    },
  ];

  const appointments: Appointment[] = [
    {
      id: 'demo_appt_1',
      ownerId: demoOwnerUid,
      ownerName: 'Ana Tutor Demo',
      petId: petLuna.id,
      petName: petLuna.name,
      petSpecies: petLuna.species,
      clinicId: demoClinicId,
      clinicName: demoClinic.name,
      clinicOwnerId: demoVetOwnerUid,
      packetId: '',
      branchId: 'demo_branch_main',
      assignedProfessionalId: 'demo_agenda_mateo',
      assignedProfessionalName: 'Dr. Mateo Demo',
      requestedDate: today,
      requestedTime: '15:30',
      reason: 'Control dermatológico preventivo (Demo)',
      status: 'confirmada',
      clinicNotes: 'Sala 1 · Dr. Mateo Demo',
      ownerNotes: 'Cita de ejemplo en entorno aislado.',
      durationMinutes: 30,
    },
  ];

  const medicationPlans: MedicationPlan[] = [
    {
      id: 'demo_plan_1',
      ownerId: demoOwnerUid,
      clinicOwnerId: demoVetOwnerUid,
      clinicId: demoClinicId,
      petId: petLuna.id,
      petName: petLuna.name,
      medicationName: 'Suplemento Omega-3 dermatológico (Demo)',
      dosage: '1 cápsula con alimento',
      timesPerDay: 1,
      dailyTimes: ['09:00'],
      startDate: today,
      durationDays: 30,
      instructions: 'Administrar junto con la ración de la mañana.',
      prescribedBy: 'Dr. Mateo Demo · Clínica Alba Demo',
      status: 'activo',
    },
  ];

  const chatThreads: ChatThread[] = [
    {
      id: 'demo_thread_1',
      ownerId: demoOwnerUid,
      ownerName: 'Ana Tutor Demo',
      petId: petLuna.id,
      petName: petLuna.name,
      clinicId: demoClinicId,
      clinicName: demoClinic.name,
      clinicOwnerId: demoVetOwnerUid,
      lastMessage: 'Bienvenida al canal directo de demostración de Clínica Alba Demo.',
      lastSenderRole: 'vet',
    },
  ];

  const messagesByThread: Record<string, ChatMessage[]> = {
    demo_thread_1: [
      {
        id: 'demo_msg_1',
        threadId: 'demo_thread_1',
        ownerId: demoOwnerUid,
        clinicOwnerId: demoVetOwnerUid,
        senderId: demoVetOwnerUid,
        senderName: 'Dr. Mateo Demo',
        senderRole: 'vet',
        messageType: 'texto',
        healthStatus: '',
        text: 'Bienvenida al canal directo de demostración. Aquí puedes probar mensajes sin afectar datos reales.',
        attachmentPacketId: '',
        attachmentTitle: '',
      },
    ],
  };

  const mainBranchPayload: VetClinicBranch = {
    id: 'demo_branch_main',
    clinicId: demoClinicId,
    clinicOwnerId: demoVetOwnerUid,
    name: 'Sede Principal Demo',
    city: 'Ciudad Piloto',
    address: demoClinic.address,
    phone: DEMO_SYNTHETIC_IDENTIFIERS.secondarySyntheticPhone,
    hours: demoClinic.hours,
    timezone: 'America/Bogota',
    isMain: true,
    isActive: true,
    createdAtIso: nowIso,
  };

  const triagePayload: VeterinaryTriageEntry = {
    id: 'demo_triage_1',
    clinicId: demoClinicId,
    clinicOwnerId: demoVetOwnerUid,
    branchId: 'demo_branch_main',
    petId: petLuna.id,
    petName: petLuna.name,
    species: 'Perro',
    arrivalAtIso: nowIso,
    chiefComplaint: 'Control de piel programado (Demo)',
    priority: 'electivo_IV',
    temperatureC: '38.4',
    heartRateBpm: '92',
    respiratoryRateRpm: '22',
    painFlag: false,
    status: 'en_espera',
    assignedProfessionalName: 'Dr. Mateo Demo',
    reassessments: [],
  };

  const otherBranch: VetClinicBranch = {
    ...mainBranchPayload,
    id: 'demo_branch_norte',
    name: 'Sede Norte Demo',
    isMain: false,
    address: 'Dirección ficticia · Sede Norte',
  };
  const agendaStaff: VetStaffMember[] = ([
    ['demo_agenda_mateo', 'Dr. Mateo Demo', 'medico_veterinario', 'Consulta general', mainBranchPayload.id],
    ['demo_agenda_sofia', 'Dra. Sofía Demo', 'especialista', 'Dermatología', otherBranch.id],
    ['demo_agenda_apoyo', 'Auxiliar Demo', 'auxiliar', '', mainBranchPayload.id],
  ] as const).map(([id, fullName, role, specialty, branchId]) => ({
    id, memberUid: id, clinicId: demoClinicId, clinicOwnerId: demoVetOwnerUid,
    fullName, email: '', role, specialty, professionalLicense: '', branchIds: [branchId],
    status: 'activo', createdAtIso: nowIso, updatedAtIso: nowIso,
  }));
  const clinicVetOps: ClinicVetOp[] = [
    ...[otherBranch, ...agendaStaff].map((entry): ClinicVetOp => ({
      id: 'demo_vetop_' + entry.id, clinicId: demoClinicId, clinicOwnerId: demoVetOwnerUid,
      branchId: 'role' in entry ? entry.branchIds[0] : entry.id,
      opType: 'role' in entry ? 'staff' : 'branch',
      opDate: today, title: 'role' in entry ? entry.fullName : entry.name, status: 'activo',
      actorUid: demoVetOwnerUid, actorName: 'Dr. Mateo Demo',
      payloadJson: JSON.stringify(entry), createdAtIso: nowIso, updatedAtIso: nowIso,
    })),
    {
      id: 'demo_vetop_branch_main',
      clinicId: demoClinicId,
      clinicOwnerId: demoVetOwnerUid,
      branchId: 'demo_branch_main',
      opType: 'branch',
      opDate: today,
      title: mainBranchPayload.name,
      status: 'activo',
      actorUid: demoVetOwnerUid,
      actorName: 'Dr. Mateo Demo',
      payloadJson: JSON.stringify(mainBranchPayload),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    {
      id: 'demo_vetop_triage_1',
      clinicId: demoClinicId,
      clinicOwnerId: demoVetOwnerUid,
      branchId: 'demo_branch_main',
      opType: 'triage',
      opDate: today,
      title: 'Triaje preventivo · Luna Demo',
      status: 'en_espera',
      petId: petLuna.id,
      ownerId: demoOwnerUid,
      actorUid: demoVetOwnerUid,
      actorName: 'Dr. Mateo Demo',
      payloadJson: JSON.stringify(triagePayload),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
  ];

  const publishedLegalDocs: LegalDocumentVersion[] = [
    {
      id: 'demo_legal_terms_v1',
      docType: 'terminos_uso',
      version: '1.0-piloto',
      title: 'Términos de Uso · Piloto Zoovio Pet',
      summary: 'Condiciones de participación en la fase piloto para tutores y clínicas independientes.',
      bodyMarkdown:
        'Documento de demostración para lectura del flujo legal en el piloto. No sustituye la versión publicada en Firestore.',
      status: 'publicado',
      requiresReacceptance: false,
      authorUid: 'admin_demo',
      reviewerUid: 'admin_demo',
      reviewerName: 'Revisión Legal Piloto',
      reviewNotes: 'Aprobado para visualización en entorno demo aislado.',
      reviewedAtIso: '2026-11-01T10:00:00.000Z',
      publishedByUid: 'admin_demo',
      publishedAtIso: '2026-11-01T10:05:00.000Z',
      createdAtIso: '2026-11-01T09:00:00.000Z',
      updatedAtIso: '2026-11-01T10:05:00.000Z',
    },
    {
      id: 'demo_legal_privacy_v1',
      docType: 'politica_privacidad',
      version: '1.0-piloto',
      title: 'Política de Privacidad y Protección de Datos · Piloto',
      summary: 'Reglas de minimización de datos, consentimiento informado y revocación de accesos.',
      bodyMarkdown:
        'En el modo demostración no se almacenan ni envían datos reales a servidores externos.',
      status: 'publicado',
      requiresReacceptance: false,
      authorUid: 'admin_demo',
      reviewerUid: 'admin_demo',
      reviewerName: 'Revisión Legal Piloto',
      reviewNotes: 'Aprobado para visualización en entorno demo aislado.',
      reviewedAtIso: '2026-11-01T10:00:00.000Z',
      publishedByUid: 'admin_demo',
      publishedAtIso: '2026-11-01T10:05:00.000Z',
      createdAtIso: '2026-11-01T09:00:00.000Z',
      updatedAtIso: '2026-11-01T10:05:00.000Z',
    },
  ];

  return {
    demoOwnerUid,
    demoOwnerName: 'Ana Tutor Demo',
    demoOwnerEmail: DEMO_SYNTHETIC_IDENTIFIERS.ownerEmail,
    demoVetOwnerUid,
    demoVetName: 'Dr. Mateo Demo',
    demoClinic,
    pets: [petLuna, petMilo],
    passportsByPetId,
    recordsByPetId,
    documentsByPetId,
    ownerEntries,
    privacySettings: {
      ownerId: demoOwnerUid,
      language: 'es',
      unitSystem: 'metric',
      themePreference: 'light',
      allowClinicalTimelineShareDefault: true,
      allowLostAlertOnQr: false,
      allowUsageAnalytics: false,
      updatedAtIso: nowIso,
    },
    clinics: [demoClinic],
    clinicServices,
    appointments,
    medicationPlans,
    doseLogsByPlan: {},
    ownerAdherenceLogsByPlan: {},
    chatThreads,
    messagesByThread,
    qrTokens: [
      {
        id: 'demo_qr_luna_1',
        tokenId: 'demo_qr_token_luna_sintetico_1234',
        petId: petLuna.id,
        ownerId: demoOwnerUid,
        passportCode: 'ZV-DEMO-LUNA-01',
        accessLevel: 'publico_limitado',
        recipientLabel: 'Vista previa QR (Demo)',
        revoked: false,
        expiresAtIso: '2027-12-31T23:59:59.000Z',
        petName: petLuna.name,
        petSpecies: petLuna.species,
        petBreed: petLuna.breed,
        petSex: petLuna.sex,
        petBirthDate: petLuna.birthDate,
        petWeightLabel: `${petLuna.weightKg} kg`,
        petPhotoUrl: '',
        physicalTraits: passportsByPetId[petLuna.id].physicalTraits,
        microchip: petLuna.microchip,
        habitualClinic: demoClinic.name,
        emergencyContactLine: petLuna.emergencyContact,
        allergiesSummary: passportsByPetId[petLuna.id].allergies,
        chronicSummary: passportsByPetId[petLuna.id].chronicConditions,
        medicationsSummary: passportsByPetId[petLuna.id].permanentMedications,
        vaccinesSummary: ['Antirrábica (2026-09-10)'],
        recentClinicalSummary: ['Control preventivo y refuerzo antirrábico (2026-09-10)'],
        publicVisibility: lunaVisibility,
        createdByName: 'Ana Tutor Demo',
        createdAtIso: nowIso,
      },
    ],
    sharedPackets: [],
    clinicVetOps,
    onboardingOwner: {
      uid: demoOwnerUid,
      roleContext: 'owner',
      completedSteps: ['perfil_mascota'],
      setupCompleted: false,
      tourCompleted: false,
      tourStep: 0,
      clinicNameHint: demoClinic.name,
      preferredReminderLead: '24h',
      emergencyContactHint: `Contacto Demo · ${DEMO_SYNTHETIC_IDENTIFIERS.syntheticPhone}`,
      updatedAtIso: nowIso,
    },
    onboardingVet: {
      uid: demoVetOwnerUid,
      roleContext: 'vet',
      completedSteps: ['datos_clinica'],
      setupCompleted: false,
      tourCompleted: false,
      tourStep: 0,
      clinicNameHint: demoClinic.name,
      preferredReminderLead: '08:00-18:00',
      emergencyContactHint: 'Urgencias de demostración',
      updatedAtIso: nowIso,
    },
    feedbackItems: [],
    publishedLegalDocs,
  };
}

export function createDemoAdminSummarySample(): {
  participants: PilotParticipant[];
} {
  return {
    participants: [],
  };
}
