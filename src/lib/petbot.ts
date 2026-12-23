import type { TreatmentReminderCategory } from '../types/zoovioPet';

export type PetBotLanguage = 'es' | 'en' | 'pt' | 'fr';
export type PetBotRoleMode = 'owner' | 'vet';

export interface PetBotSourceLink {
  title: string;
  uri: string;
}

export interface PetBotChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isUrgency?: boolean;
  isVetDraft?: boolean;
  usedSearchGrounding?: boolean;
  sources?: PetBotSourceLink[];
  createdAtIso?: string;
}

export interface PetBotOcrExtraction {
  suggestedSaveType: 'documento' | 'consulta';
  docCategory: 'Vacuna' | 'Examen' | 'Fórmula' | 'Historia clínica' | 'Consulta';
  title: string;
  date: string;
  clinic: string;
  nextDueDate: string;
  weightKg: string;
  summary: string;
  medicationsOrVaccines: string[];
  warnings: string[];
}

export interface PetBotOcrSaveDraft extends PetBotOcrExtraction {
  petId: string;
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
}

export interface PetBotReminderDraft {
  petId: string;
  category: TreatmentReminderCategory;
  title: string;
  date: string;
  clinic: string;
  notes: string;
  exportIcs: boolean;
}

export interface PetBotOwnerPetOption {
  id: string;
  name: string;
  species: string;
}

export interface PetBotContextPayload {
  portalMode: PetBotRoleMode;
  activePet?: {
    id: string;
    name: string;
    species: string;
    breed: string;
    sex: string;
    age: string;
    weight: string;
    microchip: string;
    neutered: boolean;
    completenessPercent: number;
    missingFields: string[];
    allergies: string[];
    noKnownAllergies: boolean;
    chronicConditions: string[];
    permanentMedications: string[];
    vaccineAlerts: string[];
    passportCode: string;
    zoovioId?: string;
    allergiesStatus?: string;
    verifiedRecordsCount?: number;
    ownerSubmittedRecordsCount?: number;
    ocrPendingCount?: number;
    authorizedClinicsCount?: number;
    nutritionSummary?: string;
    homeWeightsSummary?: string;
    wellnessSummary?: string;
    personalRemindersCount?: number;
    insuranceCount?: number;
    collaboratorsCount?: number;
    lostAlertActive?: boolean;
    habitualClinic: string;
    recentEntries: string[];
  } | null;
  otherPets?: Array<{
    name: string;
    species: string;
    age: string;
    weight: string;
    vaccineAlerts: string[];
  }>;
  upcomingAppointments?: Array<{
    petName: string;
    clinicName: string;
    reason: string;
    date: string;
    time: string;
    status: string;
  }>;
  activeMedications?: Array<{
    petName: string;
    medicationName: string;
    dosage: string;
    timesPerDay: number;
    status: string;
  }>;
  vetClinic?: {
    clinicId?: string;
    branchId?: string;
    name: string;
    specialty: string;
    city: string;
    vetName: string;
    appointmentsCount: number;
    packetsCount: number;
    threadsCount: number;
    appointments: Array<{
      petName: string;
      petSpecies: string;
      ownerName: string;
      reason: string;
      date: string;
      time: string;
      status: string;
      notes: string;
    }>;
    packets: Array<{
      petName: string;
      petSpecies: string;
      petBreed: string;
      petWeightKg: number;
      reason: string;
      status: string;
      allergies: string[];
      medications: string[];
      vaccines: string[];
      summaryNotes: string;
      missingClinicalFields: string[];
    }>;
  } | null;
}

export type PetBotNavigationTarget = 'pasaporte' | 'timeline' | 'reservas' | 'tratamientos' | 'chat';

export const PETBOT_WELCOME_BY_LANG: Record<PetBotLanguage, string> = {
  es: '¡Hola! 🐾 Soy PetBot, tu asistente inteligente de Zoovio Pet. Puedo ayudarte con preguntas sobre salud y bienestar animal, historiales médicos, vacunas, documentos y servicios de nuestra plataforma. ¿En qué puedo ayudarte hoy?',
  en: 'Hello! 🐾 I am PetBot, your smart Zoovio Pet assistant. I can help you with animal health and wellness questions, medical records, vaccines, documents, and platform services. How can I help you today?',
  pt: 'Olá! 🐾 Sou o PetBot, seu assistente inteligente do Zoovio Pet. Posso ajudar com dúvidas sobre saúde e bem-estar animal, prontuários, vacinas, documentos e serviços da plataforma. Como posso ajudar hoje?',
  fr: 'Bonjour ! 🐾 Je suis PetBot, votre assistant intelligent Zoovio Pet. Je peux vous aider concernant la santé animale, les dossiers médicaux, les vaccins, les documents et les services de la plateforme. Comment puis-je vous aider aujourd’hui ?',
};

export const PETBOT_LANGUAGE_OPTIONS: Array<{ value: PetBotLanguage; label: string }> = [
  { value: 'es', label: 'ES' },
  { value: 'en', label: 'EN' },
  { value: 'pt', label: 'PT' },
  { value: 'fr', label: 'FR' },
];

export interface PetBotQuickPrompt {
  id: string;
  label: string;
  prompt: string;
}

export function getPetBotQuickPrompts(
  roleMode: PetBotRoleMode,
  language: PetBotLanguage,
  activePetName?: string
): PetBotQuickPrompt[] {
  const pet = activePetName || 'mi mascota';

  if (roleMode === 'vet') {
    if (language === 'en') {
      return [
        {
          id: 'vet-summary',
          label: 'Summarize shared packets',
          prompt: 'Summarize the shared clinical packets in my clinic and list any missing clinical fields.',
        },
        {
          id: 'vet-soap',
          label: 'Structure SOAP note',
          prompt: 'Draft an organized SOAP clinical consultation template and post-visit report for veterinary review.',
        },
        {
          id: 'vet-agenda',
          label: 'Review today agenda',
          prompt: 'Review my upcoming clinic appointments and highlight patients with critical alerts or allergies.',
        },
        {
          id: 'vet-wsava',
          label: 'WSAVA guidelines check',
          prompt: 'Summarize current WSAVA core vaccination interval recommendations for dogs and cats.',
        },
      ];
    }
    return [
      {
        id: 'vet-summary',
        label: 'Resumir fichas recibidas',
        prompt: 'Resume las fichas clínicas compartidas de esta clínica y señala qué campos clínicos faltan por completar.',
      },
      {
        id: 'vet-soap',
        label: 'Organizar nota SOAP',
        prompt: 'Genera un borrador estructurado de nota clínica SOAP y resumen post-consulta para validar en consulta.',
      },
      {
        id: 'vet-agenda',
        label: 'Revisar agenda clínica',
        prompt: 'Analiza las próximas citas de la clínica e identifica pacientes con alergias o seguimientos prioritarios.',
      },
      {
        id: 'vet-wsava',
        label: 'Guías WSAVA / AAHA',
        prompt: 'Resume recomendaciones vigentes de WSAVA sobre vacunación esencial en perros y gatos.',
      },
    ];
  }

  if (language === 'en') {
    return [
      {
        id: 'owner-history',
        label: `Review ${pet}'s record`,
        prompt: `Analyze ${pet}'s medical history, completeness gaps, allergies, and pending vaccines.`,
      },
      {
        id: 'owner-vaccines',
        label: 'Vaccines & prevention',
        prompt: `Based on WSAVA/AAHA evidence, what preventive checks and vaccines should I prioritize for ${pet}?`,
      },
      {
        id: 'owner-travel',
        label: 'Travel & passport prep',
        prompt: `What Zoovio Pet documents and official health requirements should I prepare to travel with ${pet}?`,
      },
      {
        id: 'owner-redflags',
        label: 'Emergency warning signs',
        prompt: 'What veterinary warning signs require going immediately to an emergency clinic?',
      },
    ];
  }

  return [
    {
      id: 'owner-history',
      label: `Revisar historial de ${pet}`,
      prompt: `Analiza el historial médico de ${pet}, qué vacunas están próximas o pendientes y qué datos faltan en su expediente.`,
    },
    {
      id: 'owner-vaccines',
      label: 'Vacunas y bienestar',
      prompt: `Según guías veterinarias (WSAVA/AAHA), ¿qué cuidados preventivos, vacunas y controles de peso recomiendas para ${pet}?`,
    },
    {
      id: 'owner-travel',
      label: 'Viaje y pasaporte',
      prompt: `¿Qué documentos de Zoovio Pet y requisitos sanitarios oficiales debo preparar si voy a viajar con ${pet}?`,
    },
    {
      id: 'owner-redflags',
      label: 'Signos de urgencia',
      prompt: '¿Qué síntomas en perros o gatos son banderas rojas que requieren acudir de inmediato a urgencias veterinarias?',
    },
  ];
}

export function isSafeHttpUrl(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
