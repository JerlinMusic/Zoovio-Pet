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
    | 'cuenta'
    | 'seguridad'
    | 'privacidad_piloto'
    | 'zoovio_pet'
    | 'zoovio_market'
    | 'petbot_ia'
    | 'zoovio_vet'
    | 'zoovio_admin';
  categoryLabel: string;
  question: string;
  answer: string;
  tags: string[];
}

export interface PilotHelpTopicCard {
  id: PilotFaqItem['category'];
  title: string;
  description: string;
  tone: 'teal' | 'amber' | 'emerald' | 'purple' | 'cyan' | 'violet' | 'blue' | 'slate';
}

export const PILOT_HELP_TOPIC_CARDS: PilotHelpTopicCard[] = [
  {
    id: 'cuenta',
    title: 'Configuración de la cuenta',
    description: 'Ajusta tu perfil, tus notificaciones, el tema claro u oscuro y tus preferencias.',
    tone: 'teal',
  },
  {
    id: 'seguridad',
    title: 'Inicio de sesión, recuperación y seguridad',
    description: 'Resuelve problemas de acceso, verificación de correo y restablecimiento de contraseña.',
    tone: 'amber',
  },
  {
    id: 'privacidad_piloto',
    title: 'Privacidad, reportes y normas',
    description: 'Protección de datos, consentimientos, reportes y normas de convivencia de la comunidad.',
    tone: 'emerald',
  },
  {
    id: 'zoovio_pet',
    title: 'Pet · Mis mascotas',
    description: 'Perfiles, vacunas, historial de salud, peso, alimentación, citas, QR y documentos.',
    tone: 'purple',
  },
  {
    id: 'zoovio_market',
    title: 'Zoovio Market',
    description: 'Compra comida, ropa y servicios, revisa tus pedidos o gestiona el inventario de tu tienda.',
    tone: 'cyan',
  },
  {
    id: 'petbot_ia',
    title: 'PetBot IA',
    description: 'Orientación informativa, resúmenes de cuidado y digitalización asistida de documentos.',
    tone: 'violet',
  },
  {
    id: 'zoovio_vet',
    title: 'Vet · Atención clínica',
    description: 'Agenda, pacientes, consultas, prescripciones, Kardex y chat para clínicas aprobadas.',
    tone: 'blue',
  },
  {
    id: 'zoovio_admin',
    title: 'Admin · Gestión de plataforma',
    description: 'Aprobaciones de clínicas, tiendas y propietarios, participantes, textos legales y equipo.',
    tone: 'slate',
  },
];

export const PILOT_FAQ_CATEGORIES: Array<{
  id: 'all' | PilotFaqItem['category'];
  label: string;
}> = [
  { id: 'all', label: 'Todos los temas' },
  { id: 'cuenta', label: 'Configuración de la cuenta' },
  { id: 'seguridad', label: 'Inicio de sesión y seguridad' },
  { id: 'privacidad_piloto', label: 'Privacidad' },
  { id: 'zoovio_pet', label: 'Pet' },
  { id: 'zoovio_market', label: 'Zoovio Market' },
  { id: 'petbot_ia', label: 'PetBot IA' },
  { id: 'zoovio_vet', label: 'Vet' },
  { id: 'zoovio_admin', label: 'Admin' },
];

export function helpCategoryForRole(role: 'owner' | 'vet' | 'store' | 'admin'): PilotFaqItem['category'] {
  if (role === 'vet') return 'zoovio_vet';
  if (role === 'store') return 'zoovio_market';
  if (role === 'admin') return 'zoovio_admin';
  return 'zoovio_pet';
}

export const PILOT_FAQ_ITEMS: PilotFaqItem[] = [
  {
    id: 'faq_account_settings',
    category: 'cuenta',
    categoryLabel: 'Cuenta',
    question: '¿Cómo actualizo mi perfil, notificaciones y preferencias de visualización?',
    answer:
      'Desde el menú de tu cuenta puedes acceder al asistente inicial, al recorrido guiado y a las preferencias de notificaciones. Para alternar entre tema claro y oscuro usa el botón de tema en la barra superior de la plataforma.',
    tags: ['cuenta', 'perfil', 'notificaciones', 'tema', 'preferencias'],
  },
  {
    id: 'faq_login_recovery_security',
    category: 'seguridad',
    categoryLabel: 'Seguridad',
    question: '¿Qué hago si olvidé mi contraseña, no recibo el correo de verificación o tengo problemas para entrar?',
    answer:
      'En la pantalla de acceso pulsa «¿Olvidaste tu contraseña?» para recibir un enlace seguro de restablecimiento en tu correo registrado. Si tu cuenta está pendiente de verificación, revisa la carpeta de spam o correo no deseado y reenvía el enlace. Cierra sesión siempre en equipos compartidos.',
    tags: ['contraseña', 'recuperar', 'acceso', 'verificación', 'seguridad', 'sesión'],
  },
  {
    id: 'faq_privacy_legal_reports',
    category: 'privacidad_piloto',
    categoryLabel: 'Privacidad',
    question: '¿Cómo funcionan la privacidad, los consentimientos, las normas de la comunidad y los reportes?',
    answer:
      'Tus datos e historiales clínicos permanecen privados y protegidos por rol: cada usuario solo accede a la información que le corresponde. Los términos y políticas se publican con control de versiones en la pestaña «Términos, privacidad y consentimientos». Usa siempre la plataforma con respeto, sin publicar datos sensibles de terceros ni suplantar identidad. Si detectas un error, incidente de privacidad o tienes una sugerencia, usa «Reportar error o feedback» en el menú de cuenta o en este centro sin incluir contraseñas.',
    tags: ['privacidad', 'términos', 'consentimiento', 'seguridad', 'normas', 'comunidad', 'reportar', 'error', 'feedback'],
  },
  {
    id: 'faq_owner_pet_clinical_access',
    category: 'zoovio_pet',
    categoryLabel: 'Pet',
    question: '¿Qué información puedo gestionar en Pet y cómo autorizo o revoco el acceso de una veterinaria?',
    answer:
      'En Pet administras el perfil de tus mascotas, identificación QR, diario de bienestar, pesaje en casa, nutrición, adherencia en casa, bóveda de documentos, citas y chat veterinario. Las consultas oficiales, diagnósticos, prescripciones, Kardex y documentos firmados son exclusivos de clínicas aprobadas con tu autorización vigente, la cual puedes otorgar o revocar en cualquier momento con efecto inmediato.',
    tags: ['mascotas', 'permisos', 'autorización', 'revocar', 'clínica', 'citas', 'chat', 'dosis'],
  },
  {
    id: 'faq_pet_qr',
    category: 'zoovio_pet',
    categoryLabel: 'Pet',
    question: '¿Qué muestra el código QR de identificación de mi mascota?',
    answer:
      'El código QR usa un token temporal revocable y respeta tu configuración de visibilidad pública (foto, alergias, vacunas o contacto de emergencia), manteniendo ocultos tus documentos privados y tu dirección exacta.',
    tags: ['pasaporte', 'qr', 'emergencia', 'extravío'],
  },
  {
    id: 'faq_market_orders_inventory',
    category: 'zoovio_market',
    categoryLabel: 'Zoovio Market',
    question: '¿Cómo compro productos, reviso mi historial de pedidos o gestiono el inventario de mi tienda?',
    answer:
      'Como propietario puedes explorar el catálogo de comida, ropa y servicios de tiendas aprobadas, completar pedidos y consultar el historial detallado de tus compras y facturas. Si administras una tienda registrada, desde tu espacio comercial gestionas perfil, productos, servicios e inventario con control de stock en tiempo real.',
    tags: ['market', 'tienda', 'pedidos', 'compras', 'facturas', 'inventario', 'stock', 'productos'],
  },
  {
    id: 'faq_petbot_scope',
    category: 'petbot_ia',
    categoryLabel: 'PetBot IA',
    question: '¿PetBot IA reemplaza una consulta veterinaria?',
    answer:
      'No. PetBot IA ofrece orientación informativa, apoyo para resumir datos del perfil y digitalización asistida (OCR) pendiente de confirmación del usuario o profesional; nunca emite diagnósticos definitivos ni sustituye atención veterinaria presencial.',
    tags: ['petbot', 'ocr', 'ia', 'límites', 'asistente'],
  },
  {
    id: 'faq_vet_approval',
    category: 'zoovio_vet',
    categoryLabel: 'Vet',
    question: '¿Qué requisitos necesita una clínica veterinaria para operar en Vet?',
    answer:
      'Debe completar las 3 etapas de registro empresarial (NIT/identificación, responsable sanitario con matrícula profesional y soportes documentales) y recibir aprobación administrativa antes de emitir registros clínicos o gestionar pacientes.',
    tags: ['veterinaria', 'aprobación', 'credenciales', 'sedes', 'kardex'],
  },
  {
    id: 'faq_admin_panel',
    category: 'zoovio_admin',
    categoryLabel: 'Admin',
    question: '¿Qué tareas se gestionan desde el módulo Admin?',
    answer:
      'El administrador principal y su equipo autorizado revisan y aprueban solicitudes de clínicas veterinarias, tiendas aliadas y propietarios, administran participantes, consultan métricas y reportes, publican textos legales versionados y gestionan roles en Equipo Zoovio Pet y permisos.',
    tags: ['admin', 'aprobaciones', 'tiendas', 'propietarios', 'equipo', 'permisos', 'legales'],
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
        tip: 'Si encuentras fricciones en la plataforma, usa «Reportar / Feedback» en cualquier momento.',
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
        description: 'Confirma el nombre visible de la clínica y la sede inicial para tu cuenta.',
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
        title: 'Revisión de términos y consentimiento',
        description: 'Confirma la lectura de las condiciones y política de privacidad de la plataforma.',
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
      title: 'Revisión de términos y consentimiento',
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
