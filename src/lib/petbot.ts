import type { TreatmentReminderCategory } from '../types/zoovioPet';

export type PetBotLanguage = 'es' | 'en' | 'pt' | 'fr';
export type PetBotRoleMode = 'owner' | 'vet';

export interface PetBotSourceLink {
  title: string;
  uri: string;
}

export type PetBotTriageLevel = 'orientacion_general' | 'senal_alarma' | 'atencion_inmediata';

export interface PetBotChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isUrgency?: boolean;
  isVetDraft?: boolean;
  triageLevel?: PetBotTriageLevel;
  usedSearchGrounding?: boolean;
  usedAuthorizedHistory?: boolean;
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
  historyAuthorized?: boolean;
  userDisplayName?: string;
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
  es: '¡Hola! Soy PetBot IA, tu asistente contextual de Zoovio Pet. Con tu autorización puedo leer el historial de tu mascota para responder dudas específicas, explicar tratamientos y recordar controles. También diferencio orientación general, señales de alarma y urgencias inmediatas.',
  en: 'Hello! I am PetBot AI, your contextual Zoovio Pet assistant. With your authorization I can review your pet’s record to answer specific questions, explain treatments, and remind you about checkups. I also clearly distinguish general guidance, warning signs, and emergencies.',
  pt: 'Olá! Sou o PetBot IA, seu assistente contextual do Zoovio Pet. Com sua autorização posso consultar o histórico do seu pet para explicar tratamentos, lembrar controles e diferenciar orientação geral, sinais de alerta e emergências.',
  fr: 'Bonjour ! Je suis PetBot IA, votre assistant contextuel Zoovio Pet. Avec votre autorisation, je peux consulter le dossier de votre animal pour expliquer ses traitements, rappeler ses contrôles et distinguer conseils généraux, signes d’alerte et urgences.',
};

function cleanGreetingName(raw?: string): string {
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned.slice(0, 60);
}

function firstNameOnly(raw?: string): string {
  const cleaned = cleanGreetingName(raw);
  if (!cleaned) return '';
  const withoutEmail = cleaned.includes('@') ? cleaned.split('@')[0] : cleaned;
  const part = withoutEmail.split(/\s+/)[0] || '';
  return part.replace(/[.,;:!?]+$/, '');
}

export interface PersonalizedGreetingInput {
  roleMode: PetBotRoleMode;
  language: PetBotLanguage;
  context?: PetBotContextPayload | null;
  userDisplayName?: string;
  historyAuthorized?: boolean;
}

export function buildPersonalizedPetBotGreeting({
  roleMode,
  language,
  context,
  userDisplayName,
  historyAuthorized,
}: PersonalizedGreetingInput): string {
  const canReadHistory = historyAuthorized ?? context?.historyAuthorized ?? false;
  const resolvedOwnerName = firstNameOnly(userDisplayName || context?.userDisplayName);

  if (roleMode === 'vet') {
    const clinic = context?.vetClinic;
    const vetName = cleanGreetingName(clinic?.vetName || userDisplayName || context?.userDisplayName);
    const clinicName = cleanGreetingName(clinic?.name);
    const specialty = cleanGreetingName(clinic?.specialty);
    const city = cleanGreetingName(clinic?.city);
    const appointmentsCount = Number(clinic?.appointmentsCount || 0);
    const packetsCount = Number(clinic?.packetsCount || 0);
    const threadsCount = Number(clinic?.threadsCount || 0);

    const hasCounts = appointmentsCount > 0 || packetsCount > 0 || threadsCount > 0;

    if (language === 'en') {
      const hello = vetName ? `Hello, ${vetName}!` : clinicName ? `Hello, ${clinicName} team!` : 'Hello!';
      const clinicBits = [clinicName, specialty, city].filter(Boolean).join(' · ');
      const contextLine = clinicBits
        ? ` I'm PetBot AI, your clinical copilot for ${clinicBits}.`
        : " I'm PetBot AI, your clinical copilot at Zoovio Pet.";
      const statsLine = hasCounts
        ? ` Right now I see ${appointmentsCount} appointment(s), ${packetsCount} shared packet(s), and ${threadsCount} active thread(s) in your workspace.`
        : ' I can help summarize authorized packets, draft SOAP notes for your review, and flag missing clinical fields.';
      return `${hello}${contextLine}${statsLine}`;
    }

    if (language === 'pt') {
      const hello = vetName ? `Olá, ${vetName}!` : clinicName ? `Olá, equipe ${clinicName}!` : 'Olá!';
      const clinicBits = [clinicName, specialty, city].filter(Boolean).join(' · ');
      const contextLine = clinicBits
        ? ` Sou o PetBot IA, seu copiloto clínico em ${clinicBits}.`
        : ' Sou o PetBot IA, seu copiloto clínico no Zoovio Pet.';
      const statsLine = hasCounts
        ? ` No momento vejo ${appointmentsCount} agendamento(s), ${packetsCount} ficha(s) compartilhada(s) e ${threadsCount} conversa(s) ativa(s).`
        : ' Posso ajudar a resumir fichas autorizadas, estruturar notas SOAP e destacar dados clínicos pendentes.';
      return `${hello}${contextLine}${statsLine}`;
    }

    if (language === 'fr') {
      const hello = vetName ? `Bonjour ${vetName} !` : clinicName ? `Bonjour l’équipe ${clinicName} !` : 'Bonjour !';
      const clinicBits = [clinicName, specialty, city].filter(Boolean).join(' · ');
      const contextLine = clinicBits
        ? ` Je suis PetBot IA, votre copilote clinique pour ${clinicBits}.`
        : ' Je suis PetBot IA, votre copilote clinique sur Zoovio Pet.';
      const statsLine = hasCounts
        ? ` Je vois actuellement ${appointmentsCount} rendez-vous, ${packetsCount} dossier(s) partagé(s) et ${threadsCount} échange(s) actif(s).`
        : ' Je peux résumer les dossiers autorisés, structurer des notes SOAP et signaler les champs manquants.';
      return `${hello}${contextLine}${statsLine}`;
    }

    const hello = vetName
      ? `¡Hola, ${vetName}!`
      : clinicName
        ? `¡Hola, equipo de ${clinicName}!`
        : '¡Hola!';
    const clinicBits = [clinicName, specialty, city].filter(Boolean).join(' · ');
    const contextLine = clinicBits
      ? ` Soy PetBot IA, tu copiloto clínico en ${clinicBits}.`
      : ' Soy PetBot IA, tu copiloto clínico en Zoovio Pet.';
    const statsLine = hasCounts
      ? ` Actualmente tienes ${appointmentsCount} cita(s), ${packetsCount} ficha(s) clínica(s) compartida(s) y ${threadsCount} conversación(es) activa(s).`
      : ' Puedo ayudarte a resumir fichas autorizadas, estructurar borradores SOAP para tu revisión y detectar campos clínicos faltantes.';
    return `${hello}${contextLine}${statsLine}`;
  }

  const pet = context?.activePet;
  const petName = cleanGreetingName(pet?.name);
  const petSpecies = cleanGreetingName(pet?.species);
  const petBreed = cleanGreetingName(pet?.breed);
  const vaccineAlerts = Array.isArray(pet?.vaccineAlerts) ? pet.vaccineAlerts.filter(Boolean) : [];
  const activeMeds = Array.isArray(context?.activeMedications) ? context.activeMedications.filter(Boolean) : [];
  const upcomingAppts = Array.isArray(context?.upcomingAppointments) ? context.upcomingAppointments.filter(Boolean) : [];
  const nextAppt = upcomingAppts[0];
  const petDesc = [petSpecies, petBreed].filter(Boolean).join(' · ');

  if (language === 'en') {
    const hello = resolvedOwnerName ? `Hello, ${resolvedOwnerName}!` : 'Hello!';
    const intro = petName
      ? ` I'm PetBot AI, here to help you with ${petName}${petDesc ? ` (${petDesc})` : ''}.`
      : " I'm PetBot AI, your Zoovio Pet assistant.";
    if (!canReadHistory || !petName) {
      return `${hello}${intro} Enable history access if you'd like me to explain treatments, check upcoming vaccines, and personalize checkup reminders.`;
    }
    const highlights: string[] = [];
    if (vaccineAlerts.length > 0) highlights.push(`${vaccineAlerts.length} vaccine alert(s)`);
    if (activeMeds.length > 0) highlights.push(`${activeMeds.length} active treatment(s)`);
    if (nextAppt?.date) highlights.push(`next appointment on ${nextAppt.date}`);
    const summary = highlights.length > 0
      ? ` I have ${petName}'s record ready: ${highlights.join(', ')}.`
      : ` I have ${petName}'s authorized record ready to answer questions and track checkups.`;
    return `${hello}${intro}${summary}`;
  }

  if (language === 'pt') {
    const hello = resolvedOwnerName ? `Olá, ${resolvedOwnerName}!` : 'Olá!';
    const intro = petName
      ? ` Sou o PetBot IA, pronto para ajudar você com ${petName}${petDesc ? ` (${petDesc})` : ''}.`
      : ' Sou o PetBot IA, seu assistente no Zoovio Pet.';
    if (!canReadHistory || !petName) {
      return `${hello}${intro} Com sua autorização posso consultar o histórico para explicar tratamentos, revisar vacinas e lembrar controles.`;
    }
    const highlights: string[] = [];
    if (vaccineAlerts.length > 0) highlights.push(`${vaccineAlerts.length} alerta(s) de vacina`);
    if (activeMeds.length > 0) highlights.push(`${activeMeds.length} tratamento(s) ativo(s)`);
    if (nextAppt?.date) highlights.push(`próxima consulta em ${nextAppt.date}`);
    const summary = highlights.length > 0
      ? ` Já estou com o histórico autorizado de ${petName}: ${highlights.join(', ')}.`
      : ` Estou com o histórico autorizado de ${petName} pronto para tirar dúvidas e acompanhar controles.`;
    return `${hello}${intro}${summary}`;
  }

  if (language === 'fr') {
    const hello = resolvedOwnerName ? `Bonjour ${resolvedOwnerName} !` : 'Bonjour !';
    const intro = petName
      ? ` Je suis PetBot IA, prêt à vous accompagner pour ${petName}${petDesc ? ` (${petDesc})` : ''}.`
      : ' Je suis PetBot IA, votre assistant Zoovio Pet.';
    if (!canReadHistory || !petName) {
      return `${hello}${intro} Avec votre autorisation, je peux consulter son dossier pour expliquer ses traitements et suivre ses contrôles.`;
    }
    const highlights: string[] = [];
    if (vaccineAlerts.length > 0) highlights.push(`${vaccineAlerts.length} alerte(s) vaccinale(s)`);
    if (activeMeds.length > 0) highlights.push(`${activeMeds.length} traitement(s) actif(s)`);
    if (nextAppt?.date) highlights.push(`prochain rendez-vous le ${nextAppt.date}`);
    const summary = highlights.length > 0
      ? ` J’ai chargé le dossier autorisé de ${petName} : ${highlights.join(', ')}.`
      : ` Le dossier autorisé de ${petName} est prêt pour répondre à vos questions.`;
    return `${hello}${intro}${summary}`;
  }

  const hello = resolvedOwnerName ? `¡Hola, ${resolvedOwnerName}!` : '¡Hola!';
  const intro = petName
    ? ` Soy PetBot IA y estoy listo para ayudarte con ${petName}${petDesc ? ` (${petDesc})` : ''}.`
    : ' Soy PetBot IA, tu asistente contextual de Zoovio Pet.';
  if (!canReadHistory || !petName) {
    return `${hello}${intro} Activa la autorización de historial si quieres que explique tratamientos, revise vacunas pendientes y personalice los recordatorios de control.`;
  }
  const highlights: string[] = [];
  if (vaccineAlerts.length > 0) {
    highlights.push(`${vaccineAlerts.length} alerta(s) de vacunación`);
  }
  if (activeMeds.length > 0) {
    highlights.push(`${activeMeds.length} tratamiento(s) activo(s)`);
  }
  if (nextAppt?.date) {
    highlights.push(`próxima cita el ${nextAppt.date}${nextAppt.clinicName ? ` en ${nextAppt.clinicName}` : ''}`);
  }
  const summary = highlights.length > 0
    ? ` Con el historial autorizado de ${petName} tengo a la vista: ${highlights.join(', ')}. ¿En qué te ayudo hoy?`
    : ` Tengo listo el historial autorizado de ${petName} para explicar tratamientos, revisar controles y orientarte con claridad. ¿Qué deseas consultar?`;
  return `${hello}${intro}${summary}`;
}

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
      id: 'owner-treatments',
      label: `Explicar tratamientos de ${pet}`,
      prompt: `Explica en lenguaje sencillo los tratamientos activos o recientes de ${pet}, para qué sirven y qué cuidados debo vigilar.`,
    },
    {
      id: 'owner-controls',
      label: 'Próximos controles y vacunas',
      prompt: `Según el historial autorizado de ${pet}, ¿qué vacunas, controles o seguimientos están próximos o vencidos?`,
    },
    {
      id: 'owner-history',
      label: `Revisar historial de ${pet}`,
      prompt: `Resume el historial clínico de ${pet}, alergias registradas y datos que convenga completar antes de la próxima consulta.`,
    },
    {
      id: 'owner-redflags',
      label: '¿Cuándo es urgencia?',
      prompt: 'Diferencia entre síntomas que permiten orientación general, señales de alarma para consulta pronta y emergencias veterinarias inmediatas.',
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
