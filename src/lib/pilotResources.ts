import type {
  LegalDocumentStatus,
  LegalDocumentType,
  LegalDocumentVersion,
  PilotFeedbackCategory,
  PilotFeedbackSeverity,
} from '../types/zoovioPet';

export interface PilotTourStep {
  id: string;
  moduleId: string;
  moduleLabel: string;
  title: string;
  description: string;
  tip: string;
  targetSelector?: string;
}

export interface PilotSetupStepDef {
  id: string;
  title: string;
  description: string;
  required: boolean;
}

export interface PilotFaqItem {
  id: string;
  category:
    | 'primeros_pasos'
    | 'zoovio_pet'
    | 'zoovio_health'
    | 'zoovio_connect'
    | 'petbot_ia'
    | 'zoovio_vet'
    | 'privacidad_piloto';
  categoryLabel: string;
  question: string;
  answer: string;
  tags: string[];
}

export const PILOT_FAQ_CATEGORIES: Array<{
  id: 'all' | PilotFaqItem['category'];
  label: string;
}> = [
  { id: 'all', label: 'Todos los temas' },
  { id: 'primeros_pasos', label: 'Primeros pasos' },
  { id: 'zoovio_pet', label: 'Zoovio Pet' },
  { id: 'zoovio_health', label: 'Zoovio Health' },
  { id: 'zoovio_connect', label: 'Zoovio Connect' },
  { id: 'petbot_ia', label: 'PetBot IA' },
  { id: 'zoovio_vet', label: 'Zoovio Vet' },
  { id: 'privacidad_piloto', label: 'Privacidad y Piloto' },
];

export const PILOT_FAQ_ITEMS: PilotFaqItem[] = [
  {
    id: 'faq_demo_vs_real',
    category: 'primeros_pasos',
    categoryLabel: 'Primeros pasos',
    question: '¿El modo demostración modifica o mezcla datos reales?',
    answer:
      'No. El modo demostración utiliza un conjunto de datos sintéticos ejecutado exclusivamente en memoria local de la sesión. No lee ni escribe en Firebase Firestore ni afecta cuentas reales.',
    tags: ['demo', 'aislamiento', 'seguridad', 'piloto'],
  },
  {
    id: 'faq_invite_code',
    category: 'primeros_pasos',
    categoryLabel: 'Primeros pasos',
    question: '¿Cómo crear una cuenta de propietario, clínica o tienda?',
    answer:
      'El registro público no requiere código de invitación. Desde la pantalla de acceso selecciona Crear cuenta, elige Propietario, Clínica o Tienda, completa los datos solicitados, verifica el correo electrónico y acepta la Política de Tratamiento de Datos Personales. Las clínicas deben aportar la documentación del establecimiento y del profesional responsable; su acceso clínico se habilita únicamente tras la aprobación administrativa. Las tiendas pueden completar su perfil comercial, pero publicar productos o servicios también requiere aprobación.',
    tags: ['registro', 'propietario', 'clínica', 'tienda', 'correo verificado', 'privacidad'],
  },
  {
    id: 'faq_owner_vs_clinic_writes',
    category: 'zoovio_health',
    categoryLabel: 'Zoovio Health',
    question: '¿Qué información clínica puede editar el tutor vs. la clínica veterinaria?',
    answer:
      'El tutor administra su perfil, identificación QR, diario de bienestar, pesaje en casa, nutrición, adherencia en casa y bóveda personal. Las consultas clínicas oficiales, peso clínico, diagnósticos, prescripciones, Kardex y documentos clínicos firmados son exclusivos de clínicas aprobadas con autorización vigente.',
    tags: ['permisos', 'expediente', 'adenda', 'historia clínica'],
  },
  {
    id: 'faq_grants_revoke',
    category: 'zoovio_health',
    categoryLabel: 'Zoovio Health',
    question: '¿Cómo autorizo o revoco el acceso de una veterinaria al historial de mi mascota?',
    answer:
      'Desde Zoovio Health > Exportar / Autorizar puedes conceder acceso temporal a una clínica aprobada por categorías (vacunas, consultas, documentos) y revocar el permiso en cualquier momento con efecto inmediato.',
    tags: ['autorización', 'revocar', 'clínica', 'privacidad'],
  },
  {
    id: 'faq_pet_qr',
    category: 'zoovio_pet',
    categoryLabel: 'Zoovio Pet',
    question: '¿Qué muestra el código QR de la Identificación QR de Zoovio Pet?',
    answer:
      'El QR usa un token temporal revocable y respeta tu configuración de visibilidad pública (foto, alergias, vacunas o contacto de emergencia), manteniendo ocultos documentos privados y dirección exacta.',
    tags: ['pasaporte', 'qr', 'emergencia', 'extravío'],
  },
  {
    id: 'faq_connect_appointments',
    category: 'zoovio_connect',
    categoryLabel: 'Zoovio Connect',
    question: '¿Cómo funcionan las citas, recordatorios de dosis y el chat directo?',
    answer:
      'En Zoovio Connect puedes solicitar y confirmar citas en clínicas activas, exportar recordatorios (.ics), registrar la toma diaria de medicamentos prescritos y conversar en hilos directos por mascota.',
    tags: ['citas', 'chat', 'tratamientos', 'dosis'],
  },
  {
    id: 'faq_petbot_scope',
    category: 'petbot_ia',
    categoryLabel: 'PetBot IA',
    question: '¿PetBot IA reemplaza una consulta veterinaria?',
    answer:
      'No. PetBot IA ofrece orientación informativa, apoyo para resumir datos del perfil y digitalización asistida (OCR) pendiente de confirmación del usuario o profesional; nunca emite diagnósticos definitivos ni sustituye atención veterinaria presencial.',
    tags: ['petbot', 'ocr', 'ia', 'límites'],
  },
  {
    id: 'faq_vet_approval',
    category: 'zoovio_vet',
    categoryLabel: 'Zoovio Vet',
    question: '¿Qué requisitos necesita una clínica independiente para operar en Zoovio Vet?',
    answer:
      'Debe completar las 3 etapas de registro empresarial (NIT/identificación, responsable sanitario con tarjeta profesional y soportes documentales) y recibir aprobación administrativa antes de emitir registros clínicos.',
    tags: ['veterinaria', 'aprobación', 'credenciales', 'sedes'],
  },
  {
    id: 'faq_legal_versions',
    category: 'privacidad_piloto',
    categoryLabel: 'Privacidad y Piloto',
    question: '¿Cómo se aprueban y actualizan los términos, consentimientos y política de privacidad?',
    answer:
      'Todo texto legal sigue un flujo estricto en Zoovio Admin: Borrador → En revisión → Revisado y aprobado → Publicado. No es posible publicar un texto sin revisión aprobada previa, y cada aceptación queda registrada con su número de versión.',
    tags: ['términos', 'privacidad', 'consentimiento', 'versionado'],
  },
  {
    id: 'faq_feedback_channel',
    category: 'privacidad_piloto',
    categoryLabel: 'Privacidad y Piloto',
    question: '¿Cómo reporto un error o envío sugerencias durante el piloto?',
    answer:
      'Usa el botón «Reportar / Feedback» en el menú de usuario o en la barra de ayuda. Selecciona el módulo, la severidad y describe los pasos sin incluir contraseñas ni información sensible.',
    tags: ['error', 'bug', 'feedback', 'soporte'],
  },
];

export function getPilotTourSteps(role: 'owner' | 'vet'): PilotTourStep[] {
  if (role === 'vet') {
    return [
      {
        id: 'vet_tour_dashboard',
        moduleId: 'zoovio_vet',
        moduleLabel: 'Zoovio Vet',
        title: '1. Dashboard clínico y triaje',
        description:
          'Visualiza la operación diaria, sala de espera por prioridad, citas confirmadas y sedes activas de tu clínica.',
        tip: 'Puedes alternar entre secciones desde las pestañas o el menú lateral de módulos.',
        targetSelector: '#vetOverviewTitle',
      },
      {
        id: 'vet_tour_patients',
        moduleId: 'zoovio_health',
        moduleLabel: 'Zoovio Health',
        title: '2. Pacientes e historia longitudinal',
        description:
          'Consulta pacientes vinculados por autorización ZV-PET o gestiona fichas provisionales antes de vincularlas con consentimiento del tutor.',
        tip: 'Toda consulta clínica finalizada queda trazable con opción de adenda clínica.',
        targetSelector: '#vetOverviewTitle',
      },
      {
        id: 'vet_tour_kardex',
        moduleId: 'zoovio_vet',
        moduleLabel: 'Zoovio Vet',
        title: '3. Prescripciones, Kardex y documentos legales',
        description:
          'Emite planes de medicación comparados con la adherencia en casa, administra turnos en hospitalización y genera consentimientos y certificados.',
        tip: 'Las acciones críticas cuentan con confirmación y auditoría por actor profesional.',
        targetSelector: '#vetOverviewTitle',
      },
      {
        id: 'vet_tour_connect_ai',
        moduleId: 'zoovio_connect',
        moduleLabel: 'Zoovio Connect · PetBot IA',
        title: '4. Agenda, chat directo y asistente',
        description:
          'Coordina reservas con tutores, responde hilos clínicos por mascota y apóyate en PetBot IA para síntesis informativa.',
        tip: 'Si encuentras fricciones durante el piloto, usa «Reportar / Feedback» en cualquier momento.',
      },
    ];
  }

  return [
    {
      id: 'owner_tour_pet',
      moduleId: 'zoovio_pet',
      moduleLabel: 'Zoovio Pet',
      title: '1. Perfil activo e Identificación QR',
      description:
        'Gestiona una o varias mascotas desde la tarjeta superior, actualiza su foto y configura qué muestra su QR de emergencia.',
      tip: 'Usa «Acceso Rápido» para generar un enlace temporal verificable y revocable.',
      targetSelector: '#activePetProfileSection',
    },
    {
      id: 'owner_tour_health',
      moduleId: 'zoovio_health',
      moduleLabel: 'Zoovio Health',
      title: '2. Expediente unificado y control de permisos',
      description:
        'Consulta vacunas, historial de salud, peso clínico vs. peso en casa y autoriza o revoca qué clínicas pueden ver el expediente.',
      tip: 'Los documentos personales de seguro o viaje viven en tu bóveda privada.',
      targetSelector: '#expedienteSection',
    },
    {
      id: 'owner_tour_connect',
      moduleId: 'zoovio_connect',
      moduleLabel: 'Zoovio Connect',
      title: '3. Citas, tratamientos y chat veterinario',
      description:
        'Reserva atención con clínicas activas, marca dosis administradas en casa y conversa directamente con tu veterinaria.',
      tip: 'La navegación superior y el menú lateral te permiten cambiar entre módulos al instante.',
      targetSelector: '#moduleSwitcherBar',
    },
    {
      id: 'owner_tour_ai_help',
      moduleId: 'petbot_ia',
      moduleLabel: 'PetBot IA · Centro de ayuda',
      title: '4. PetBot IA, ayuda y retroalimentación',
      description:
        'Resuelve dudas frecuentes en el Centro de Ayuda, consulta tus consentimientos vigentes y reporta mejoras o incidencias en segundos.',
      tip: 'Puedes reiniciar este recorrido guiado cuando lo necesites desde el menú de cuenta.',
    },
  ];
}

export function getPilotSetupChecklist(role: 'owner' | 'vet'): PilotSetupStepDef[] {
  if (role === 'vet') {
    return [
      {
        id: 'datos_clinica',
        title: 'Identidad operativa de la veterinaria',
        description: 'Confirma el nombre visible de la clínica y la sede inicial para el piloto.',
        required: true,
      },
      {
        id: 'horario_atencion',
        title: 'Horario de referencia y urgencias',
        description: 'Define la franja habitual de citas y el canal de contacto prioritario.',
        required: true,
      },
      {
        id: 'credenciales_responsable',
        title: 'Revisión de credenciales profesionales',
        description: 'Verifica que el responsable sanitario cuente con registro profesional vigente.',
        required: true,
      },
      {
        id: 'consentimiento_piloto',
        title: 'Revisión de términos y consentimiento piloto',
        description: 'Confirma la lectura de las condiciones y política de privacidad del piloto.',
        required: true,
      },
    ];
  }

  return [
    {
      id: 'perfil_mascota',
      title: 'Revisar perfil inicial de tu mascota',
      description: 'Verifica especie, fecha de nacimiento y alertas de alergias si existen.',
      required: true,
    },
    {
      id: 'clinica_habitual',
      title: 'Definir veterinaria habitual o de preferencia',
      description: 'Indica el nombre de tu clínica de confianza para agilizar reservas y permisos.',
      required: false,
    },
    {
      id: 'contacto_emergencia',
      title: 'Contacto de emergencia y recordatorios',
      description: 'Configura la anticipación preferida para avisos de vacunas y dosis.',
      required: true,
    },
    {
      id: 'consentimiento_piloto',
      title: 'Revisión de términos y consentimiento piloto',
      description: 'Confirma el uso de privacidad, datos mínimos y canales de soporte.',
      required: true,
    },
  ];
}

export const LEGAL_DOC_TYPE_LABELS: Record<LegalDocumentType, string> = {
  terminos_uso: 'Términos de Uso',
  politica_privacidad: 'Política de Privacidad',
  consentimiento_piloto: 'Consentimiento Informado del Piloto',
};

export const LEGAL_DOC_STATUS_LABELS: Record<LegalDocumentStatus, string> = {
  borrador: 'Borrador',
  en_revision: 'En revisión',
  aprobado: 'Aprobado (listo para publicar)',
  publicado: 'Publicado vigente',
  archivado: 'Archivado',
};

export const FEEDBACK_CATEGORY_LABELS: Record<PilotFeedbackCategory, string> = {
  error: 'Error técnico / Bug',
  usabilidad: 'Usabilidad / UX',
  sugerencia: 'Sugerencia de mejora',
  contenido: 'Texto o guía poco clara',
  rendimiento: 'Lentitud o carga',
};

export const FEEDBACK_SEVERITY_LABELS: Record<PilotFeedbackSeverity, string> = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
  critica: 'Crítica (bloquea flujo)',
};

export function validateLegalReviewApproval(params: {
  doc: LegalDocumentVersion;
  reviewerUid: string;
  reviewNotes: string;
}): { ok: boolean; error?: string } {
  if (params.doc.status !== 'en_revision') {
    return {
      ok: false,
      error: 'Solo un documento en estado «En revisión» puede recibir aprobación de revisión.',
    };
  }
  if (!params.reviewerUid.trim()) {
    return {
      ok: false,
      error: 'Se requiere identificar al revisor autenticado.',
    };
  }
  if (params.reviewNotes.trim().length < 5) {
    return {
      ok: false,
      error: 'Registra una nota breve de revisión (mínimo 5 caracteres) antes de aprobar.',
    };
  }
  return { ok: true };
}

export function validateLegalPublish(doc: LegalDocumentVersion): { ok: boolean; error?: string } {
  if (doc.status !== 'aprobado') {
    return {
      ok: false,
      error:
        'Bloqueado por control legal: el documento debe pasar primero por «En revisión» y quedar «Aprobado» antes de publicarse.',
    };
  }
  if (!doc.reviewerUid || !doc.reviewedAtIso || (doc.reviewNotes || '').trim().length < 3) {
    return {
      ok: false,
      error:
        'Falta registro completo de revisión previa (revisor, fecha y notas) para autorizar la publicación.',
    };
  }
  if (!doc.title.trim() || !doc.version.trim() || doc.bodyMarkdown.trim().length < 20) {
    return {
      ok: false,
      error: 'El documento debe incluir título, versión y contenido completo antes de publicarse.',
    };
  }
  return { ok: true };
}

export function canTransitionLegalStatus(
  from: LegalDocumentStatus,
  to: LegalDocumentStatus
): boolean {
  if (from === to) return true;
  switch (from) {
    case 'borrador':
      return to === 'en_revision' || to === 'archivado';
    case 'en_revision':
      return to === 'borrador' || to === 'aprobado' || to === 'archivado';
    case 'aprobado':
      return to === 'publicado' || to === 'en_revision' || to === 'archivado';
    case 'publicado':
      return to === 'archivado';
    case 'archivado':
      return false;
  }
}

export function getPendingPublishedLegalDocsForUser(
  publishedDocs: LegalDocumentVersion[],
  acceptances: Array<{ docId: string; uid: string }>,
  uid: string
): LegalDocumentVersion[] {
  if (!uid) return [];
  const acceptedDocIds = new Set(acceptances.filter((a) => a.uid === uid).map((a) => a.docId));
  return publishedDocs.filter(
    (docItem) =>
      docItem.status === 'publicado' &&
      docItem.requiresReacceptance &&
      !acceptedDocIds.has(docItem.id)
  );
}
