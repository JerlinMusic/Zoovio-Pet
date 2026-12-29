import type { PetBotRoleMode } from './petbot';

export type PetBotTaskPhase =
  | 'entender'
  | 'consultar'
  | 'preguntar'
  | 'diligenciar'
  | 'validar'
  | 'ejecutar'
  | 'confirmar'
  | 'completado'
  | 'cancelado';

export type PetBotTaskRisk = 'read' | 'draft' | 'commercial' | 'clinical';

export type PetBotTaskKind =
  // Owner (Zoovio PET)
  | 'owner_update_pet'
  | 'owner_request_appointment'
  | 'owner_create_reminder'
  | 'owner_pending_audit'
  | 'owner_upload_document'
  | 'owner_market_search'
  // Store (Zoovio Market)
  | 'store_create_product'
  | 'store_update_product'
  | 'store_catalog_audit'
  | 'store_create_service'
  | 'store_update_profile'
  | 'store_upload_catalog'
  // Vet (Zoovio Vet)
  | 'vet_draft_consultation'
  | 'vet_patient_summary'
  | 'vet_pending_audit'
  | 'vet_create_service'
  | 'vet_upload_document';

export const PETBOT_PHASE_ORDER: readonly PetBotTaskPhase[] = [
  'entender',
  'consultar',
  'preguntar',
  'diligenciar',
  'validar',
  'ejecutar',
  'confirmar',
] as const;

export const PETBOT_PHASE_LABELS: Record<PetBotTaskPhase, string> = {
  entender: 'Entender',
  consultar: 'Consultar',
  preguntar: 'Preguntar',
  diligenciar: 'Diligenciar',
  validar: 'Validar',
  ejecutar: 'Ejecutar',
  confirmar: 'Confirmar',
  completado: 'Completado',
  cancelado: 'Cancelado',
};

export interface PetBotTaskFieldDef {
  key: string;
  label: string;
  prompt: string;
  required: boolean;
  type: 'text' | 'number' | 'date' | 'select' | 'multiline';
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
}

export interface PetBotTaskOwnerContext {
  activePetId?: string;
  activePetName?: string;
  pets?: Array<{
    id: string;
    name: string;
    species: string;
    breed?: string;
    weight?: string;
    microchip?: string;
    neutered?: boolean;
    habitualClinic?: string;
    missingFields?: string[];
    vaccineAlerts?: string[];
    allergies?: string[];
    completenessPercent?: number;
  }>;
  knownClinics?: string[];
  upcomingAppointmentsCount?: number;
  activeMedicationsCount?: number;
  pendingTasks?: Array<{ title: string; category: string; dueDate?: string }>;
}

export interface PetBotTaskStoreContext {
  providerId?: string;
  commercialName?: string;
  city?: string;
  categories?: Array<{ id: string; name: string }>;
  products?: Array<{
    id: string;
    name: string;
    categoryId: string;
    priceCop: number;
    stock: number;
    publicationStatus: string;
    description?: string;
  }>;
  services?: Array<{
    id: string;
    name: string;
    priceCop: number;
    durationLabel: string;
    publicationStatus: string;
  }>;
  pendingOrdersCount?: number;
  unshippedOrdersCount?: number;
}

export interface PetBotTaskVetContext {
  clinicId?: string;
  clinicName?: string;
  activePatientId?: string;
  patients?: Array<{
    petId: string;
    petName: string;
    species: string;
    breed?: string;
    weightKg?: number;
    zoovioId?: string;
    allergies?: string[];
    missingClinicalFields?: string[];
    canReadEmr?: boolean;
    canWriteConsultation?: boolean;
    canUploadLab?: boolean;
  }>;
  canCreateService?: boolean;
  canManageSchedule?: boolean;
  appointmentsCount?: number;
  packetsCount?: number;
}

export interface PetBotAgentContext {
  roleMode: PetBotRoleMode;
  owner?: PetBotTaskOwnerContext;
  store?: PetBotTaskStoreContext;
  vet?: PetBotTaskVetContext;
}

export interface PetBotAuditItem {
  id: string;
  title: string;
  detail: string;
  severity: 'alta' | 'media' | 'baja';
  actionKind?: PetBotTaskKind;
  actionSeedValues?: Record<string, string>;
  actionLabel?: string;
}

export interface PetBotActiveTask {
  id: string;
  kind: PetBotTaskKind;
  roleMode: PetBotRoleMode;
  risk: PetBotTaskRisk;
  title: string;
  description: string;
  phase: PetBotTaskPhase;
  fields: PetBotTaskFieldDef[];
  values: Record<string, string>;
  currentFieldKey: string | null;
  missingRequiredKeys: string[];
  validationErrors: string[];
  requiresConfirmation: boolean;
  requiresClinicalReview: boolean;
  auditItems?: PetBotAuditItem[];
  paused?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PetBotTaskStepResult {
  task: PetBotActiveTask;
  reply: string;
  readyToExecute: boolean;
  cancelled: boolean;
  openAttachmentPicker?: boolean;
  openMarketSearchQuery?: string;
  quickReplies?: string[];
}

export interface PetBotTaskExecutionOutcome {
  ok: boolean;
  summary: string;
  actionLabel?: string;
  onActionType?: 'owner_tab' | 'store_section' | 'vet_section';
  actionTarget?: string;
  targetPetId?: string;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function resolveIsoDateFromText(input: string, now: Date = new Date()): string | null {
  const raw = normalize(input);
  const isoMatch = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(raw);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const dmyMatch = /\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/.exec(raw);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    return `${dmyMatch[3]}-${month}-${day}`;
  }

  const d = new Date(now.getTime());
  if (/\bpasado manana\b/.test(raw)) {
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  }
  if (/\bmanana\b/.test(raw)) {
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  }
  if (/\bhoy\b/.test(raw)) {
    return d.toISOString().slice(0, 10);
  }
  if (/\bproxima semana\b|\bla otra semana\b/.test(raw)) {
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

export function parseCopAmount(input: string): number | null {
  // Match explicit currency like $45.000, 45000 cop, 45 mil, precio 45000
  const milMatch = /\b(\d+(?:[.,]\d+)?)\s*mil\b/i.exec(input);
  if (milMatch) {
    const val = Number(milMatch[1].replace(',', '.')) * 1000;
    if (Number.isFinite(val) && val > 0 && val <= 100_000_000) return Math.round(val);
  }
  const explicitMatch = /(?:\$|cop\s*|precio(?:\s*de)?\s*|vale\s*|cuesta\s*)([\d.,]{3,12})/i.exec(input);
  if (explicitMatch) {
    const cleaned = explicitMatch[1].replace(/[.,]/g, '');
    const val = Number(cleaned);
    if (Number.isFinite(val) && val > 0 && val <= 100_000_000) return Math.round(val);
  }
  const plain = input.trim().replace(/[$\s]/g, '').replace(/[.,](?=\d{3}\b)/g, '');
  if (/^\d{3,9}$/.test(plain)) {
    const val = Number(plain);
    if (Number.isFinite(val) && val > 0 && val <= 100_000_000) return Math.round(val);
  }
  return null;
}

export function parseStockCount(input: string): number | null {
  const match = /(?:stock|unidades|und|cantidad|inventario|disponibles?)\s*(?:de|:|=)?\s*(\d{1,6})/i.exec(input);
  if (match) return Number(match[1]);
  const rev = /(\d{1,6})\s*(?:unidades|und|uds|en stock|disponibles?)/i.exec(input);
  if (rev) return Number(rev[1]);
  const trimmed = input.trim();
  if (/^\d{1,6}$/.test(trimmed)) return Number(trimmed);
  return null;
}

export function parseDurationMinutes(input: string): number | null {
  const hourMatch = /(\d+(?:[.,]\d+)?)\s*(?:hora|horas|h)\b/i.exec(input);
  if (hourMatch) {
    const mins = Math.round(Number(hourMatch[1].replace(',', '.')) * 60);
    if (mins >= 10 && mins <= 480) return mins;
  }
  const minMatch = /(\d{1,3})\s*(?:min|mins|minuto|minutos)\b/i.exec(input);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (mins >= 10 && mins <= 480) return mins;
  }
  if (/^\d{2,3}$/.test(input.trim())) {
    const mins = Number(input.trim());
    if (mins >= 10 && mins <= 480) return mins;
  }
  return null;
}

function getTaskMeta(kind: PetBotTaskKind): {
  roleMode: PetBotRoleMode;
  risk: PetBotTaskRisk;
  title: string;
  description: string;
  requiresConfirmation: boolean;
  requiresClinicalReview: boolean;
} {
  switch (kind) {
    case 'owner_update_pet':
      return {
        roleMode: 'owner',
        risk: 'draft',
        title: 'Actualizar ficha de mascota',
        description: 'Actualiza características y clínica habitual en tu expediente.',
        requiresConfirmation: true,
        requiresClinicalReview: false,
      };
    case 'owner_request_appointment':
      return {
        roleMode: 'owner',
        risk: 'commercial',
        title: 'Preparar solicitud de cita',
        description: 'Organiza los datos de la cita y te lleva a Reservas para enviarla.',
        requiresConfirmation: true,
        requiresClinicalReview: false,
      };
    case 'owner_create_reminder':
      return {
        roleMode: 'owner',
        risk: 'draft',
        title: 'Crear recordatorio de cuidado',
        description: 'Programa un recordatorio o evento .ics para tu mascota.',
        requiresConfirmation: true,
        requiresClinicalReview: false,
      };
    case 'owner_pending_audit':
      return {
        roleMode: 'owner',
        risk: 'read',
        title: 'Revisar pendientes de tu mascota',
        description: 'Consulta campos faltantes, alertas sanitarias y tareas próximas.',
        requiresConfirmation: false,
        requiresClinicalReview: false,
      };
    case 'owner_upload_document':
      return {
        roleMode: 'owner',
        risk: 'draft',
        title: 'Digitalizar documento clínico',
        description: 'Sube una imagen o PDF para extraer los datos y revisarlos antes de guardar.',
        requiresConfirmation: false,
        requiresClinicalReview: false,
      };
    case 'owner_market_search':
      return {
        roleMode: 'owner',
        risk: 'read',
        title: 'Buscar en Zoovio Market',
        description: 'Explora productos y servicios publicados por tiendas aprobadas.',
        requiresConfirmation: false,
        requiresClinicalReview: false,
      };
    case 'store_create_product':
      return {
        roleMode: 'store',
        risk: 'commercial',
        title: 'Crear producto en catálogo',
        description: 'Recopila los datos clave y crea un borrador o solicitud de publicación.',
        requiresConfirmation: true,
        requiresClinicalReview: false,
      };
    case 'store_update_product':
      return {
        roleMode: 'store',
        risk: 'commercial',
        title: 'Actualizar producto existente',
        description: 'Modifica precio, stock, descripción o estado de publicación.',
        requiresConfirmation: true,
        requiresClinicalReview: false,
      };
    case 'store_catalog_audit':
      return {
        roleMode: 'store',
        risk: 'read',
        title: 'Auditar catálogo incompleto',
        description: 'Detecta productos sin descripción, precio, stock o pendientes de revisión.',
        requiresConfirmation: false,
        requiresClinicalReview: false,
      };
    case 'store_create_service':
      return {
        roleMode: 'store',
        risk: 'commercial',
        title: 'Crear servicio comercial',
        description: 'Agrega un servicio de tu tienda como borrador o para revisión.',
        requiresConfirmation: true,
        requiresClinicalReview: false,
      };
    case 'store_update_profile':
      return {
        roleMode: 'store',
        risk: 'commercial',
        title: 'Actualizar perfil de tienda',
        description: 'Actualiza datos públicos de tu establecimiento en Zoovio Market.',
        requiresConfirmation: true,
        requiresClinicalReview: false,
      };
    case 'store_upload_catalog':
      return {
        roleMode: 'store',
        risk: 'commercial',
        title: 'Importar catálogo desde archivo',
        description: 'Carga un CSV, TXT, JSON, PDF o foto para previsualizar e importar borradores.',
        requiresConfirmation: true,
        requiresClinicalReview: false,
      };
    case 'vet_draft_consultation':
      return {
        roleMode: 'vet',
        risk: 'clinical',
        title: 'Preparar borrador de consulta',
        description: 'Organiza la nota clínica en borrador para revisión y firma obligatoria del veterinario.',
        requiresConfirmation: true,
        requiresClinicalReview: true,
      };
    case 'vet_patient_summary':
      return {
        roleMode: 'vet',
        risk: 'read',
        title: 'Resumen rápido de paciente',
        description: 'Consulta los datos autorizados visibles del paciente seleccionado.',
        requiresConfirmation: false,
        requiresClinicalReview: false,
      };
    case 'vet_pending_audit':
      return {
        roleMode: 'vet',
        risk: 'read',
        title: 'Revisar fichas incompletas y pendientes',
        description: 'Revisa qué pacientes autorizados tienen campos clínicos pendientes.',
        requiresConfirmation: false,
        requiresClinicalReview: false,
      };
    case 'vet_create_service':
      return {
        roleMode: 'vet',
        risk: 'commercial',
        title: 'Crear servicio veterinario',
        description: 'Agrega un nuevo servicio al catálogo de tu clínica.',
        requiresConfirmation: true,
        requiresClinicalReview: false,
      };
    case 'vet_upload_document':
      return {
        roleMode: 'vet',
        risk: 'clinical',
        title: 'Cargar documento o informe clínico',
        description: 'Abre la carga segura del paciente autorizado para revisión médica.',
        requiresConfirmation: false,
        requiresClinicalReview: true,
      };
  }
}

export function detectPetBotTaskIntent(
  input: string,
  roleMode: PetBotRoleMode,
  _context?: PetBotAgentContext
): PetBotTaskKind | null {
  const q = normalize(input);
  if (!q || q.length < 3) return null;

  if (roleMode === 'owner') {
    if (/(subir|cargar|adjuntar|escanear|digitalizar|ocr).*(documento|carne|examen|formula|receta|pdf|foto)/.test(q)) {
      return 'owner_upload_document';
    }
    if (/(crear|agregar|nuevo|poner|programar).*(recordatorio|alerta|alarma)|recordarme|recuerdame/.test(q)) {
      return 'owner_create_reminder';
    }
    if (/(agendar|solicitar|pedir|reservar|sacar|programar).*(cita|turno|consulta|control)/.test(q)) {
      return 'owner_request_appointment';
    }
    if (/(actualizar|editar|cambiar|completar|modificar).*(perfil|ficha|datos|clinica habitual|color|tamano|tamano)/.test(q)) {
      return 'owner_update_pet';
    }
    if (/(que\s+(le\s+)?falta|pendientes|incomplet|revisar ficha|auditar)/.test(q)) {
      return 'owner_pending_audit';
    }
    return null;
  }

  if (roleMode === 'store') {
    if (/(subir|cargar|importar|adjuntar).*(catalogo|csv|archivo|lista|excel|pdf|productos)/.test(q)) {
      return 'store_upload_catalog';
    }
    if (/(auditar|incomplet|sin descripcion|sin precio|que\s+falta|revisar catalogo|productos pendientes)/.test(q)) {
      return 'store_catalog_audit';
    }
    if (/(crear|agregar|nuevo|publicar|subir).*(servicio)/.test(q)) {
      return 'store_create_service';
    }
    if (/(actualizar|editar|cambiar|modificar|pausar|publicar|subir stock|bajar stock|reponer).*(producto|precio|stock|inventario|articulo|collar|alimento|juguete|comida)/.test(q)) {
      return 'store_update_product';
    }
    if (/(actualizar|editar|cambiar|modificar).*(perfil|tienda|nombre comercial|ciudad|direccion|horario|telefono|whatsapp)/.test(q)) {
      return 'store_update_profile';
    }
    if (/(crear|agregar|nuevo|registrar|publicar|añadir|anadir).*(producto|borrador|articulo|item)/.test(q)) {
      return 'store_create_product';
    }
    return null;
  }

  // roleMode === 'vet' (strict isolation — no store or owner tasks)
  if (/(subir|cargar|adjuntar|escanear).*(informe|examen|laboratorio|documento|pdf|radiografia|resultado)/.test(q)) {
    return 'vet_upload_document';
  }
  if (/(crear|agregar|nuevo|registrar).*(servicio|tarifa|procedimiento)/.test(q)) {
    return 'vet_create_service';
  }
  if (/(preparar|redactar|crear|iniciar|nueva|registrar|armar).*(consulta|nota\s+soap|soap|atencion|historia|borrador)/.test(q)) {
    return 'vet_draft_consultation';
  }
  if (/(pendientes|incomplet|faltan|auditar|campos faltantes)/.test(q)) {
    return 'vet_pending_audit';
  }
  if (/(resumen|resumir|datos de|ficha de|ver paciente|estado de)/.test(q)) {
    return 'vet_patient_summary';
  }
  return null;
}

function buildFieldsForTask(kind: PetBotTaskKind, context: PetBotAgentContext): PetBotTaskFieldDef[] {
  switch (kind) {
    case 'owner_update_pet': {
      const pets = context.owner?.pets || [];
      return [
        ...(pets.length > 1
          ? [{
              key: 'petId',
              label: 'Mascota',
              prompt: `¿Qué mascota deseas actualizar? (${pets.map((p) => p.name).join(', ')})`,
              required: true,
              type: 'select' as const,
              options: pets.map((p) => ({ value: p.id, label: `${p.name} (${p.species})` })),
            }]
          : []),
        {
          key: 'size',
          label: 'Tamaño',
          prompt: '¿Qué tamaño tiene tu mascota? (pequeño, mediano, grande o gigante — puedes escribir "omitir")',
          required: false,
          type: 'select',
          options: [
            { value: 'pequeno', label: 'Pequeño' },
            { value: 'mediano', label: 'Mediano' },
            { value: 'grande', label: 'Grande' },
            { value: 'gigante', label: 'Gigante' },
          ],
        },
        {
          key: 'color',
          label: 'Color / pelaje',
          prompt: '¿Cuál es el color o tipo de pelaje principal? (o escribe "omitir")',
          required: false,
          type: 'text',
          placeholder: 'Ej. Dorado, negro con blanco…',
        },
        {
          key: 'habitualClinicName',
          label: 'Clínica habitual',
          prompt: '¿Cuál es su clínica veterinaria habitual? (o escribe "omitir")',
          required: false,
          type: 'text',
          placeholder: 'Nombre de la clínica',
        },
      ];
    }
    case 'owner_request_appointment': {
      const pets = context.owner?.pets || [];
      const clinics = context.owner?.knownClinics || [];
      return [
        ...(pets.length > 1
          ? [{
              key: 'petId',
              label: 'Mascota',
              prompt: `¿Para qué mascota quieres solicitar la cita? (${pets.map((p) => p.name).join(', ')})`,
              required: true,
              type: 'select' as const,
              options: pets.map((p) => ({ value: p.id, label: `${p.name} (${p.species})` })),
            }]
          : []),
        {
          key: 'clinicName',
          label: 'Clínica',
          prompt: clinics.length > 0
            ? `¿En qué clínica deseas pedir la cita? Disponibles: ${clinics.slice(0, 5).join(', ')}`
            : '¿En qué clínica veterinaria deseas solicitar la cita?',
          required: true,
          type: 'text',
          options: clinics.slice(0, 8).map((c) => ({ value: c, label: c })),
        },
        {
          key: 'reason',
          label: 'Motivo',
          prompt: '¿Cuál es el motivo de la cita? (ej. Control anual, refuerzo de vacuna, revisión general)',
          required: true,
          type: 'text',
        },
        {
          key: 'date',
          label: 'Fecha preferida',
          prompt: '¿Para qué fecha la prefieres? (ej. mañana, 2026-12-31)',
          required: true,
          type: 'date',
        },
        {
          key: 'time',
          label: 'Hora aproximada',
          prompt: '¿Qué hora o jornada prefieres? (ej. 10:00, mañana, tarde — o "omitir")',
          required: false,
          type: 'text',
        },
      ];
    }
    case 'owner_create_reminder': {
      const pets = context.owner?.pets || [];
      return [
        ...(pets.length > 1
          ? [{
              key: 'petId',
              label: 'Mascota',
              prompt: `¿Para qué mascota es el recordatorio? (${pets.map((p) => p.name).join(', ')})`,
              required: true,
              type: 'select' as const,
              options: pets.map((p) => ({ value: p.id, label: `${p.name} (${p.species})` })),
            }]
          : []),
        {
          key: 'category',
          label: 'Categoría',
          prompt: '¿Qué tipo de recordatorio es? (vacuna, desparasitacion, control, medicamento o cita)',
          required: true,
          type: 'select',
          options: [
            { value: 'vacuna', label: 'Vacuna' },
            { value: 'desparasitacion', label: 'Desparasitación' },
            { value: 'control', label: 'Control médico' },
            { value: 'medicamento', label: 'Medicamento' },
            { value: 'cita', label: 'Cita' },
          ],
        },
        {
          key: 'title',
          label: 'Título',
          prompt: '¿Cuál es el título del recordatorio? (ej. Refuerzo antirrábica)',
          required: true,
          type: 'text',
        },
        {
          key: 'date',
          label: 'Fecha',
          prompt: '¿Para qué fecha quieres programarlo? (ej. mañana o YYYY-MM-DD)',
          required: true,
          type: 'date',
        },
        {
          key: 'notes',
          label: 'Notas',
          prompt: '¿Deseas agregar alguna nota adicional? (o escribe "omitir")',
          required: false,
          type: 'text',
        },
      ];
    }
    case 'store_create_product': {
      const categories = context.store?.categories?.length
        ? context.store.categories
        : [
            { id: 'alimentacion', name: 'Alimentación' },
            { id: 'higiene', name: 'Higiene y cuidado' },
            { id: 'accesorios', name: 'Accesorios' },
            { id: 'juguetes', name: 'Juguetes' },
            { id: 'bienestar', name: 'Bienestar' },
          ];
      return [
        {
          key: 'name',
          label: 'Nombre',
          prompt: '¿Cuál es el nombre comercial del producto?',
          required: true,
          type: 'text',
        },
        {
          key: 'categoryId',
          label: 'Categoría',
          prompt: `¿En qué categoría lo clasificamos? (${categories.map((c) => c.name).join(', ')})`,
          required: true,
          type: 'select',
          options: categories.map((c) => ({ value: c.id, label: c.name })),
        },
        {
          key: 'priceCop',
          label: 'Precio (COP)',
          prompt: '¿Cuál es el precio en COP? (ej. 45000)',
          required: true,
          type: 'number',
        },
        {
          key: 'stock',
          label: 'Stock inicial',
          prompt: '¿Cuántas unidades hay disponibles en stock?',
          required: true,
          type: 'number',
        },
        {
          key: 'species',
          label: 'Especie',
          prompt: '¿Para qué especie está dirigido? (perro, gato, aves, pequenos o todos)',
          required: false,
          type: 'select',
          options: [
            { value: 'perro', label: 'Perro' },
            { value: 'gato', label: 'Gato' },
            { value: 'aves', label: 'Aves' },
            { value: 'pequenos', label: 'Pequeños animales' },
            { value: 'todos', label: 'Todas las especies' },
          ],
        },
        {
          key: 'description',
          label: 'Descripción',
          prompt: 'Escribe una breve descripción comercial (beneficios, tamaño o uso).',
          required: false,
          type: 'multiline',
        },
        {
          key: 'publicationIntent',
          label: 'Estado',
          prompt: '¿Lo guardamos como "borrador" o lo enviamos a "publicar" (revisión)?',
          required: true,
          type: 'select',
          options: [
            { value: 'borrador', label: 'Guardar como borrador' },
            { value: 'publicar', label: 'Enviar a aprobación' },
          ],
        },
      ];
    }
    case 'store_update_product': {
      const products = context.store?.products || [];
      return [
        {
          key: 'productId',
          label: 'Producto',
          prompt: products.length > 0
            ? `¿Qué producto deseas actualizar? (${products.slice(0, 8).map((p) => p.name).join(', ')})`
            : 'Indica el nombre del producto a actualizar.',
          required: true,
          type: 'select',
          options: products.slice(0, 20).map((p) => ({ value: p.id, label: `${p.name} ($${p.priceCop.toLocaleString('es-CO')} · ${p.stock} und)` })),
        },
        {
          key: 'priceCop',
          label: 'Nuevo precio (COP)',
          prompt: '¿Cuál será el nuevo precio en COP? (escribe "omitir" para conservarlo)',
          required: false,
          type: 'number',
        },
        {
          key: 'stock',
          label: 'Nuevo stock',
          prompt: '¿Cuál es el nuevo stock disponible? (escribe "omitir" para conservarlo)',
          required: false,
          type: 'number',
        },
        {
          key: 'description',
          label: 'Descripción',
          prompt: '¿Deseas actualizar la descripción comercial? (escribe "omitir" para conservarla)',
          required: false,
          type: 'multiline',
        },
        {
          key: 'action',
          label: 'Estado de publicación',
          prompt: '¿Quieres dejarlo igual, "pausar", "borrador" o "publicar"? (escribe "omitir" para no cambiarlo)',
          required: false,
          type: 'select',
          options: [
            { value: 'borrador', label: 'Mover a borrador' },
            { value: 'publicar', label: 'Enviar a publicación' },
            { value: 'pausar', label: 'Pausar publicación' },
          ],
        },
      ];
    }
    case 'store_create_service':
      return [
        {
          key: 'name',
          label: 'Nombre del servicio',
          prompt: '¿Cuál es el nombre del servicio? (ej. Baño medicado para perros)',
          required: true,
          type: 'text',
        },
        {
          key: 'priceCop',
          label: 'Tarifa (COP)',
          prompt: '¿Cuál es el valor del servicio en COP?',
          required: true,
          type: 'number',
        },
        {
          key: 'durationLabel',
          label: 'Duración',
          prompt: '¿Cuánto dura aproximadamente? (ej. 45 min, 1 hora)',
          required: true,
          type: 'text',
        },
        {
          key: 'description',
          label: 'Descripción',
          prompt: 'Describe qué incluye el servicio (o escribe "omitir").',
          required: false,
          type: 'multiline',
        },
        {
          key: 'publicationIntent',
          label: 'Estado',
          prompt: '¿Lo guardamos como "borrador" o lo enviamos a "publicar"?',
          required: true,
          type: 'select',
          options: [
            { value: 'borrador', label: 'Guardar como borrador' },
            { value: 'publicar', label: 'Enviar a aprobación' },
          ],
        },
      ];
    case 'store_update_profile':
      return [
        {
          key: 'commercialName',
          label: 'Nombre comercial',
          prompt: '¿Cuál es el nuevo nombre comercial? (o escribe "omitir")',
          required: false,
          type: 'text',
        },
        {
          key: 'city',
          label: 'Ciudad',
          prompt: '¿En qué ciudad opera tu tienda? (o escribe "omitir")',
          required: false,
          type: 'text',
        },
        {
          key: 'phone',
          label: 'Teléfono / WhatsApp',
          prompt: '¿Cuál es el teléfono de contacto comercial? (o escribe "omitir")',
          required: false,
          type: 'text',
        },
        {
          key: 'description',
          label: 'Presentación',
          prompt: '¿Quieres actualizar la descripción pública de tu tienda? (o escribe "omitir")',
          required: false,
          type: 'multiline',
        },
      ];
    case 'vet_draft_consultation': {
      const patients = (context.vet?.patients || []).filter((p) => p.canWriteConsultation !== false);
      return [
        {
          key: 'petId',
          label: 'Paciente autorizado',
          prompt: patients.length > 0
            ? `¿Para qué paciente autorizado prepararemos el borrador? (${patients.slice(0, 6).map((p) => p.petName).join(', ')})`
            : 'No hay pacientes autorizados con permiso de escritura de consultas.',
          required: true,
          type: 'select',
          options: patients.map((p) => ({ value: p.petId, label: `${p.petName} · ${p.species}` })),
        },
        {
          key: 'consultationType',
          label: 'Tipo de atención',
          prompt: '¿Qué tipo de atención es? (atencion general, control, vacuna, urgencia o seguimiento)',
          required: true,
          type: 'select',
          options: [
            { value: 'consulta', label: 'Atención general' },
            { value: 'control', label: 'Control' },
            { value: 'vacuna', label: 'Vacunación' },
            { value: 'urgencia', label: 'Urgencia' },
            { value: 'seguimiento', label: 'Seguimiento' },
          ],
        },
        {
          key: 'date',
          label: 'Fecha',
          prompt: '¿Cuál es la fecha de la atención? (ej. hoy o YYYY-MM-DD)',
          required: true,
          type: 'date',
        },
        {
          key: 'reason',
          label: 'Motivo de consulta',
          prompt: '¿Cuál es el motivo de consulta reportado?',
          required: true,
          type: 'text',
        },
        {
          key: 'findings',
          label: 'Hallazgos / observaciones',
          prompt: 'Describe brevemente los hallazgos objetivos u observaciones del profesional.',
          required: false,
          type: 'multiline',
        },
        {
          key: 'plan',
          label: 'Plan / próximos pasos',
          prompt: '¿Qué plan o seguimiento deseas dejar anotado en el borrador? (o "omitir")',
          required: false,
          type: 'multiline',
        },
      ];
    }
    case 'vet_create_service':
      return [
        {
          key: 'name',
          label: 'Nombre del servicio',
          prompt: '¿Qué servicio veterinario deseas crear? (ej. Consulta dermatológica)',
          required: true,
          type: 'text',
        },
        {
          key: 'category',
          label: 'Categoría',
          prompt: '¿A qué categoría pertenece? (consulta, vacunacion, laboratorio, cirugia, estetica o urgencias)',
          required: true,
          type: 'select',
          options: [
            { value: 'consulta', label: 'Consulta' },
            { value: 'vacunacion', label: 'Vacunación' },
            { value: 'laboratorio', label: 'Laboratorio' },
            { value: 'cirugia', label: 'Cirugía' },
            { value: 'estetica', label: 'Estética' },
            { value: 'urgencias', label: 'Urgencias' },
          ],
        },
        {
          key: 'priceCop',
          label: 'Tarifa (COP)',
          prompt: '¿Cuál es la tarifa en COP?',
          required: true,
          type: 'number',
        },
        {
          key: 'durationMinutes',
          label: 'Duración (min)',
          prompt: '¿Cuántos minutos dura el servicio? (ej. 30)',
          required: true,
          type: 'number',
        },
        {
          key: 'description',
          label: 'Descripción',
          prompt: 'Agrega una descripción breve del servicio (o "omitir").',
          required: false,
          type: 'multiline',
        },
      ];
    default:
      return [];
  }
}

function extractInlineSlots(
  kind: PetBotTaskKind,
  input: string,
  context: PetBotAgentContext,
  fields: PetBotTaskFieldDef[]
): Record<string, string> {
  const values: Record<string, string> = {};
  const q = normalize(input);

  // Pre-fill active pet or single pet
  if (kind.startsWith('owner_')) {
    const pets = context.owner?.pets || [];
    const matchedPet = pets.find((p) => q.includes(normalize(p.name)));
    if (matchedPet) {
      values.petId = matchedPet.id;
    } else if (context.owner?.activePetId) {
      values.petId = context.owner.activePetId;
    } else if (pets.length === 1) {
      values.petId = pets[0].id;
    }
  }

  if (kind === 'owner_update_pet') {
    if (/\bpequen[oa]\b/.test(q)) values.size = 'pequeno';
    else if (/\bmedian[oa]\b/.test(q)) values.size = 'mediano';
    else if (/\bgrande\b/.test(q)) values.size = 'grande';
    else if (/\bgigante\b/.test(q)) values.size = 'gigante';

    const clinic = (context.owner?.knownClinics || []).find((c) => q.includes(normalize(c)));
    if (clinic) values.habitualClinicName = clinic;
  }

  if (kind === 'owner_request_appointment') {
    const date = resolveIsoDateFromText(input);
    if (date) values.date = date;
    const clinic = (context.owner?.knownClinics || []).find((c) => q.includes(normalize(c)));
    if (clinic) values.clinicName = clinic;
    const timeMatch = /\b(\d{1,2}:\d{2})\b/.exec(q);
    if (timeMatch) values.time = timeMatch[1];
  }

  if (kind === 'owner_create_reminder') {
    const date = resolveIsoDateFromText(input);
    if (date) values.date = date;
    if (/vacun|antirrab|rabia|refuerzo/.test(q)) values.category = 'vacuna';
    else if (/desparasit/.test(q)) values.category = 'desparasitacion';
    else if (/medicam|pastilla|dosis|jarabe/.test(q)) values.category = 'medicamento';
    else if (/cita/.test(q)) values.category = 'cita';
    else if (/control|chequeo|revision/.test(q)) values.category = 'control';
  }

  if (kind === 'store_create_product') {
    const price = parseCopAmount(input);
    if (price !== null) values.priceCop = String(price);
    const stock = parseStockCount(input);
    if (stock !== null && stock !== price) values.stock = String(stock);

    const cats = context.store?.categories || [];
    const matchedCat = cats.find((c) => q.includes(normalize(c.name)) || q.includes(normalize(c.id)));
    if (matchedCat) {
      values.categoryId = matchedCat.id;
    } else if (/alimento|concentrado|comida|snack|premio|dieta/.test(q)) {
      values.categoryId = 'alimentacion';
    } else if (/shampoo|champu|higiene|arena|aseo|jabon|cepill/.test(q)) {
      values.categoryId = 'higiene';
    } else if (/juguete|pelota|mordedor|rascador/.test(q)) {
      values.categoryId = 'juguetes';
    } else if (/collar|correa|cama|ropa|arnes|plato|comeder|accesor/.test(q)) {
      values.categoryId = 'accesorios';
    }

    if (/gato|felin/.test(q)) values.species = 'gato';
    else if (/perro|canin/.test(q)) values.species = 'perro';
    else if (/\bave|pajaro|loro/.test(q)) values.species = 'aves';
    else if (/todas|todos/.test(q)) values.species = 'todos';

    if (/borrador/.test(q)) values.publicationIntent = 'borrador';
    else if (/publicar|aprobacion|revision/.test(q)) values.publicationIntent = 'publicar';

    // Try extracting quoted product name: crear producto "Collar reflejante"
    const quoted = /["“]([^"”]{2,100})["”]/.exec(input);
    if (quoted) values.name = quoted[1].trim();
  }

  if (kind === 'store_update_product') {
    const matchedProd = (context.store?.products || []).find((p) =>
      q.includes(normalize(p.name))
    );
    if (matchedProd) values.productId = matchedProd.id;
    const price = parseCopAmount(input);
    if (price !== null) values.priceCop = String(price);
    const stock = parseStockCount(input);
    if (stock !== null && stock !== price) values.stock = String(stock);
    if (/\bpausar|pausa|desactivar|ocultar\b/.test(q)) values.action = 'pausar';
    else if (/\bpublicar|activar|reactivar\b/.test(q)) values.action = 'publicar';
    else if (/\bborrador\b/.test(q)) values.action = 'borrador';
  }

  if (kind === 'store_create_service') {
    const price = parseCopAmount(input);
    if (price !== null) values.priceCop = String(price);
    const mins = parseDurationMinutes(input);
    if (mins !== null) values.durationLabel = `${mins} min`;
    if (/borrador/.test(q)) values.publicationIntent = 'borrador';
    else if (/publicar|aprobacion/.test(q)) values.publicationIntent = 'publicar';
  }

  if (kind === 'vet_draft_consultation') {
    const patients = (context.vet?.patients || []).filter((p) => p.canWriteConsultation !== false);
    const matchedPatient = patients.find((p) => q.includes(normalize(p.petName)));
    if (matchedPatient) values.petId = matchedPatient.petId;
    else if (context.vet?.activePatientId && patients.some((p) => p.petId === context.vet?.activePatientId)) {
      values.petId = context.vet.activePatientId;
    }

    const date = resolveIsoDateFromText(input);
    if (date) values.date = date;

    if (/control/.test(q)) values.consultationType = 'control';
    else if (/vacun/.test(q)) values.consultationType = 'vacuna';
    else if (/urgencia|emergencia/.test(q)) values.consultationType = 'urgencia';
    else if (/seguimiento/.test(q)) values.consultationType = 'seguimiento';
    else if (/atencion general|consulta general/.test(q)) values.consultationType = 'consulta';
  }

  if (kind === 'vet_create_service') {
    const price = parseCopAmount(input);
    if (price !== null) values.priceCop = String(price);
    const mins = parseDurationMinutes(input);
    if (mins !== null) values.durationMinutes = String(mins);
    if (/vacun/.test(q)) values.category = 'vacunacion';
    else if (/lab|examen/.test(q)) values.category = 'laboratorio';
    else if (/cirug/.test(q)) values.category = 'cirugia';
    else if (/estetic|bano|peluquer/.test(q)) values.category = 'estetica';
    else if (/urgenc/.test(q)) values.category = 'urgencias';
    else if (/consulta/.test(q)) values.category = 'consulta';
  }

  // Keep only keys that belong to the task definition
  const validKeys = new Set(fields.map((f) => f.key));
  const filtered: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) {
    if (validKeys.has(k) && v.trim()) filtered[k] = v.trim();
  }
  return filtered;
}

export function buildAuditSummary(
  kind: 'owner_pending_audit' | 'store_catalog_audit' | 'vet_patient_summary' | 'vet_pending_audit',
  context: PetBotAgentContext
): { reply: string; items: PetBotAuditItem[] } {
  const items: PetBotAuditItem[] = [];

  if (kind === 'owner_pending_audit') {
    const pets = context.owner?.pets || [];
    const activePet = pets.find((p) => p.id === context.owner?.activePetId) || pets[0];
    if (!activePet) {
      return {
        reply: 'No encontré una mascota activa en este momento. Selecciona o crea una mascota para revisar sus pendientes.',
        items: [],
      };
    }
    for (const field of activePet.missingFields || []) {
      items.push({
        id: `missing_${field}`,
        title: `Campo pendiente: ${field}`,
        detail: `Completa ${field.toLowerCase()} en la ficha de ${activePet.name}.`,
        severity: 'media',
        actionKind: 'owner_update_pet',
        actionLabel: 'Actualizar ficha',
      });
    }
    for (const alert of activePet.vaccineAlerts || []) {
      items.push({
        id: `vac_${alert}`,
        title: `Alerta de vacuna: ${alert}`,
        detail: 'Programa un recordatorio o solicita cita en tu clínica.',
        severity: 'alta',
        actionKind: 'owner_request_appointment',
        actionLabel: 'Preparar cita',
      });
    }
    for (const task of context.owner?.pendingTasks || []) {
      items.push({
        id: `task_${task.title}`,
        title: task.title,
        detail: `${task.category}${task.dueDate ? ` · ${task.dueDate}` : ''}`,
        severity: 'baja',
      });
    }
    const header = `Revisé la ficha de **${activePet.name}** (${typeof activePet.completenessPercent === 'number' ? `${activePet.completenessPercent}% completa` : 'estado actual'}):`;
    const body = items.length === 0
      ? 'No se detectaron campos pendientes ni alertas activas.'
      : items.slice(0, 8).map((it) => `- **${it.title}**: ${it.detail}`).join('\n');
    return { reply: `${header}\n${body}`, items };
  }

  if (kind === 'store_catalog_audit') {
    const products = context.store?.products || [];
    for (const prod of products) {
      const missing: string[] = [];
      if (!prod.description || prod.description.trim().length < 15) missing.push('descripción comercial');
      if (!prod.priceCop || prod.priceCop <= 0) missing.push('precio válido');
      if (prod.stock <= 0) missing.push('stock (agotado)');
      else if (prod.stock <= 5) missing.push(`stock bajo (${prod.stock} und)`);
      if (prod.publicationStatus === 'borrador') missing.push('en borrador');
      if (prod.publicationStatus === 'pendiente_revision') missing.push('pendiente de aprobación');

      if (missing.length > 0) {
        items.push({
          id: prod.id,
          title: prod.name,
          detail: `Revisar: ${missing.join(', ')}.`,
          severity: prod.stock <= 0 || !prod.priceCop ? 'alta' : 'media',
          actionKind: 'store_update_product',
          actionSeedValues: { productId: prod.id },
          actionLabel: 'Corregir',
        });
      }
    }
    if (items.length === 0) {
      return {
        reply: `Revisé ${products.length} producto(s) de tu catálogo y todos cuentan con descripción, precio y stock saludable.`,
        items: [],
      };
    }
    const lines = [
      `Encontré **${items.length}** producto(s) con información por completar o revisar:`,
      ...items.slice(0, 8).map((it) => `- **${it.title}**: ${it.detail}`),
      '',
      'Pulsa **Corregir** en cualquiera para actualizarlo paso a paso sin perder los demás datos.',
    ];
    return { reply: lines.join('\n'), items };
  }

  if (kind === 'vet_patient_summary') {
    const patients = (context.vet?.patients || []).filter((p) => p.canReadEmr !== false);
    const active = patients.find((p) => p.petId === context.vet?.activePatientId) || patients[0];
    if (!active) {
      return {
        reply: 'No hay pacientes autorizados visibles para este perfil y sede.',
        items: [],
      };
    }
    const lines = [
      `Resumen autorizado de **${active.petName}** (${active.species}${active.breed ? ` · ${active.breed}` : ''}):`,
      `- Peso registrado: ${active.weightKg ? `${active.weightKg} kg` : 'No registrado'}`,
      `- Identificación: ${active.zoovioId || 'Sin código visible'}`,
      `- Alergias visibles: ${active.allergies && active.allergies.length > 0 ? active.allergies.join(', ') : 'Sin alergias visibles registradas'}`,
      ...(active.missingClinicalFields && active.missingClinicalFields.length > 0
        ? [`- Campos por completar: ${active.missingClinicalFields.join(', ')}`]
        : ['- Sin campos clínicos faltantes detectados en la vista actual.']),
    ];
    return { reply: lines.join('\n'), items: [] };
  }

  // vet_pending_audit
  const patients = (context.vet?.patients || []).filter((p) => p.canReadEmr !== false);
  for (const patient of patients) {
    if (patient.missingClinicalFields && patient.missingClinicalFields.length > 0) {
      items.push({
        id: patient.petId,
        title: `${patient.petName} · ${patient.species}`,
        detail: `Faltan: ${patient.missingClinicalFields.join(', ')}`,
        severity: 'media',
        actionKind: 'vet_draft_consultation',
        actionSeedValues: { petId: patient.petId },
        actionLabel: 'Preparar borrador',
      });
    }
  }
  if (items.length === 0) {
    return {
      reply: `Revisé ${patients.length} paciente(s) autorizado(s) y no hay campos faltantes visibles en la vista actual.`,
      items: [],
    };
  }
  return {
    reply: [
      `Hay **${items.length}** paciente(s) autorizado(s) con información por completar:`,
      ...items.slice(0, 8).map((it) => `- **${it.title}**: ${it.detail}`),
    ].join('\n'),
    items,
  };
}

function computeMissingAndPhase(task: PetBotActiveTask): PetBotActiveTask {
  const missing = task.fields
    .filter((f) => f.required && !(task.values[f.key] || '').trim())
    .map((f) => f.key);
  const nextOptional = task.fields.find(
    (f) => !f.required && task.values[f.key] === undefined
  );
  const nextFieldKey = missing[0] || nextOptional?.key || null;
  const nextPhase: PetBotTaskPhase =
    missing.length > 0 || nextOptional
      ? 'preguntar'
      : 'validar';

  return {
    ...task,
    missingRequiredKeys: missing,
    currentFieldKey: nextFieldKey,
    phase: nextPhase,
    updatedAtIso: new Date().toISOString(),
  };
}

function validateTaskValues(task: PetBotActiveTask): string[] {
  const errors: string[] = [];
  for (const field of task.fields) {
    const val = (task.values[field.key] || '').trim();
    if (field.required && !val) {
      errors.push(`Falta completar: ${field.label}.`);
      continue;
    }
    if (!val) continue;
    if (field.key === 'priceCop') {
      const n = Number(val);
      if (!Number.isFinite(n) || n <= 0) errors.push('El precio debe ser un número mayor a 0 COP.');
    }
    if (field.key === 'stock') {
      const n = Number(val);
      if (!Number.isFinite(n) || n < 0) errors.push('El stock no puede ser negativo.');
    }
    if (field.key === 'durationMinutes') {
      const n = Number(val);
      if (!Number.isFinite(n) || n < 10 || n > 480) errors.push('La duración debe estar entre 10 y 480 minutos.');
    }
    if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      errors.push(`${field.label} debe tener formato YYYY-MM-DD.`);
    }
  }
  if (task.kind === 'store_update_product') {
    const changed = ['priceCop', 'stock', 'description', 'action'].some(
      (k) => Boolean((task.values[k] || '').trim())
    );
    if (!changed) {
      errors.push('Indica al menos un cambio (precio, stock, descripción o estado).');
    }
  }
  if (task.kind === 'store_update_profile') {
    const changed = ['commercialName', 'city', 'phone', 'description'].some(
      (k) => Boolean((task.values[k] || '').trim())
    );
    if (!changed) {
      errors.push('Indica al menos un dato de la tienda para actualizar.');
    }
  }
  return errors;
}

export function formatTaskSummaryLines(task: PetBotActiveTask): string[] {
  const lines: string[] = [];
  for (const field of task.fields) {
    const raw = (task.values[field.key] || '').trim();
    if (!raw) continue;
    const optionLabel = field.options?.find((o) => o.value === raw)?.label;
    const displayVal =
      field.key === 'priceCop'
        ? `$${Number(raw).toLocaleString('es-CO')} COP`
        : optionLabel || raw;
    lines.push(`- **${field.label}**: ${displayVal}`);
  }
  return lines;
}

export function startPetBotTask(
  kind: PetBotTaskKind,
  input: string,
  context: PetBotAgentContext,
  seedValues?: Record<string, string>
): PetBotTaskStepResult {
  const meta = getTaskMeta(kind);
  // Strict role isolation check
  if (meta.roleMode !== context.roleMode) {
    const cancelledTask: PetBotActiveTask = {
      id: `pbt_${Date.now()}`,
      kind,
      roleMode: context.roleMode,
      risk: 'read',
      title: meta.title,
      description: meta.description,
      phase: 'cancelado',
      fields: [],
      values: {},
      currentFieldKey: null,
      missingRequiredKeys: [],
      validationErrors: ['Esta operación no pertenece al módulo actual.'],
      requiresConfirmation: false,
      requiresClinicalReview: false,
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
    return {
      task: cancelledTask,
      reply: 'Esta acción no está disponible en tu perfil actual.',
      readyToExecute: false,
      cancelled: true,
    };
  }

  // Handle immediate read/navigation tasks
  if (
    kind === 'owner_pending_audit' ||
    kind === 'store_catalog_audit' ||
    kind === 'vet_patient_summary' ||
    kind === 'vet_pending_audit'
  ) {
    const audit = buildAuditSummary(kind, context);
    const task: PetBotActiveTask = {
      id: `pbt_${Date.now()}`,
      kind,
      roleMode: meta.roleMode,
      risk: meta.risk,
      title: meta.title,
      description: meta.description,
      phase: 'completado',
      fields: [],
      values: {},
      currentFieldKey: null,
      missingRequiredKeys: [],
      validationErrors: [],
      requiresConfirmation: false,
      requiresClinicalReview: false,
      auditItems: audit.items,
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
    return { task, reply: audit.reply, readyToExecute: false, cancelled: false };
  }

  if (kind === 'owner_upload_document' || kind === 'store_upload_catalog' || kind === 'vet_upload_document') {
    const task: PetBotActiveTask = {
      id: `pbt_${Date.now()}`,
      kind,
      roleMode: meta.roleMode,
      risk: meta.risk,
      title: meta.title,
      description: meta.description,
      phase: 'consultar',
      fields: [],
      values: seedValues ? { ...seedValues } : {},
      currentFieldKey: null,
      missingRequiredKeys: [],
      validationErrors: [],
      requiresConfirmation: meta.requiresConfirmation,
      requiresClinicalReview: meta.requiresClinicalReview,
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
    const reply =
      kind === 'store_upload_catalog'
        ? 'Listo. Adjunta un archivo **CSV, TXT, JSON, PDF o foto** de tu catálogo con el botón de clip. Revisaremos duplicados y campos faltantes antes de importar borradores.'
        : kind === 'vet_upload_document'
        ? 'Puedes cargar el informe o documento desde el expediente del paciente autorizado para que quede sujeto a revisión médica veterinaria.'
        : 'Adjunta la foto (JPG, PNG, WEBP) o PDF del documento clínico con el botón de clip. Podrás revisar los datos detectados antes de guardar.';
    return {
      task,
      reply,
      readyToExecute: false,
      cancelled: false,
      openAttachmentPicker: true,
    };
  }

  const fields = buildFieldsForTask(kind, context);
  const inline = extractInlineSlots(kind, input, context, fields);
  const mergedValues: Record<string, string> = { ...inline, ...(seedValues || {}) };
  const nowIso = new Date().toISOString();

  // Check empty authorized patient / service permissions in Vet mode
  if (kind === 'vet_draft_consultation' && (fields[0]?.options?.length || 0) === 0) {
    return {
      task: {
        id: `pbt_${Date.now()}`,
        kind,
        roleMode: meta.roleMode,
        risk: meta.risk,
        title: meta.title,
        description: meta.description,
        phase: 'cancelado',
        fields,
        values: {},
        currentFieldKey: null,
        missingRequiredKeys: ['petId'],
        validationErrors: ['No hay pacientes autorizados con permiso de escritura de consultas.'],
        requiresConfirmation: true,
        requiresClinicalReview: true,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      },
      reply: 'No tienes pacientes autorizados con permiso para redactar consultas en esta sede.',
      readyToExecute: false,
      cancelled: true,
    };
  }

  if (kind === 'vet_create_service' && context.vet?.canCreateService === false) {
    return {
      task: {
        id: `pbt_${Date.now()}`,
        kind,
        roleMode: meta.roleMode,
        risk: meta.risk,
        title: meta.title,
        description: meta.description,
        phase: 'cancelado',
        fields,
        values: {},
        currentFieldKey: null,
        missingRequiredKeys: [],
        validationErrors: ['Tu perfil no tiene permiso para crear servicios de clínica.'],
        requiresConfirmation: true,
        requiresClinicalReview: false,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      },
      reply: 'Tu perfil actual no tiene permiso para crear servicios en esta clínica.',
      readyToExecute: false,
      cancelled: true,
    };
  }

  const draftTask: PetBotActiveTask = {
    id: `pbt_${Date.now()}`,
    kind,
    roleMode: meta.roleMode,
    risk: meta.risk,
    title: meta.title,
    description: meta.description,
    phase: 'consultar',
    fields,
    values: mergedValues,
    currentFieldKey: null,
    missingRequiredKeys: [],
    validationErrors: [],
    requiresConfirmation: meta.requiresConfirmation,
    requiresClinicalReview: meta.requiresClinicalReview,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  const nextTask = computeMissingAndPhase(draftTask);
  if (nextTask.phase === 'validar') {
    const errors = validateTaskValues(nextTask);
    nextTask.validationErrors = errors;
    const summary = formatTaskSummaryLines(nextTask);
    return {
      task: nextTask,
      reply: [
        `Ya tengo los datos para **${nextTask.title}**:`,
        ...summary,
        '',
        nextTask.requiresClinicalReview
          ? 'Revisa este **borrador clínico** antes de enviarlo al formulario médico para firma veterinaria. Escribe **confirmar** o pulsa el botón.'
          : 'Revisa los datos. Si todo es correcto, escribe **confirmar** o pulsa el botón para ejecutar.',
      ].join('\n'),
      readyToExecute: false,
      cancelled: false,
      quickReplies: errors.length === 0 ? ['Confirmar', 'Editar', 'Cancelar'] : ['Cancelar'],
    };
  }

  const nextField = nextTask.fields.find((f) => f.key === nextTask.currentFieldKey);
  const prefilled = formatTaskSummaryLines(nextTask);
  const replyParts = [
    `Perfecto, iniciemos **${nextTask.title}**.`,
    ...(prefilled.length > 0 ? ['Datos detectados:', ...prefilled] : []),
    '',
    nextField ? nextField.prompt : '¿Deseas continuar o cancelar?',
  ];
  return {
    task: nextTask,
    reply: replyParts.join('\n'),
    readyToExecute: false,
    cancelled: false,
    quickReplies: nextField?.options?.slice(0, 4).map((o) => o.label),
  };
}

function parseFieldAnswer(field: PetBotTaskFieldDef, input: string): { value: string; error?: string } {
  const trimmed = input.trim();
  const q = normalize(trimmed);

  if (field.type === 'select' && field.options && field.options.length > 0) {
    const match = field.options.find(
      (opt) =>
        normalize(opt.value) === q ||
        normalize(opt.label) === q ||
        normalize(opt.label).includes(q) ||
        q.includes(normalize(opt.value))
    );
    if (match) return { value: match.value };
    // Try partial token match for long labels (e.g. product names)
    const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      const partial = field.options.find((opt) =>
        tokens.every((t) => normalize(opt.label).includes(t))
      );
      if (partial) return { value: partial.value };
    }
    if (field.required) {
      return {
        value: '',
        error: `Elige una opción válida para **${field.label}**: ${field.options.slice(0, 6).map((o) => o.label).join(', ')}.`,
      };
    }
  }

  if (field.key === 'priceCop') {
    const parsed = parseCopAmount(trimmed);
    if (parsed !== null) return { value: String(parsed) };
    return { value: '', error: 'Ingresa un precio válido en COP (por ejemplo, 45000).' };
  }

  if (field.key === 'stock') {
    const parsed = parseStockCount(trimmed);
    if (parsed !== null && parsed >= 0) return { value: String(parsed) };
    return { value: '', error: 'Ingresa un número válido de unidades en stock (0 o más).' };
  }

  if (field.key === 'durationMinutes') {
    const parsed = parseDurationMinutes(trimmed);
    if (parsed !== null) return { value: String(parsed) };
    return { value: '', error: 'Ingresa la duración en minutos (entre 10 y 480).' };
  }

  if (field.type === 'date') {
    const date = resolveIsoDateFromText(trimmed);
    if (date) return { value: date };
    return { value: '', error: 'Indica una fecha válida (por ejemplo: hoy, mañana o 2026-12-31).' };
  }

  return { value: trimmed.slice(0, field.type === 'multiline' ? 800 : 160) };
}

export function advancePetBotTask(
  task: PetBotActiveTask,
  userInput: string
): PetBotTaskStepResult {
  const trimmed = userInput.trim();
  const q = normalize(trimmed);

  // Cancel intent at any step — never persists incomplete data
  if (/^(cancelar|cancela|salir|detener|abortar|olvida(lo)?|no quiero)$/.test(q)) {
    const cancelled: PetBotActiveTask = {
      ...task,
      phase: 'cancelado',
      updatedAtIso: new Date().toISOString(),
    };
    return {
      task: cancelled,
      reply: `Entendido, cancelé **${task.title}**. No se guardó ningún cambio.`,
      readyToExecute: false,
      cancelled: true,
    };
  }

  // Edit / restart fields when in validation phase
  if (task.phase === 'validar' && /^(editar|cambiar|modificar|corregir|atras|volver)$/.test(q)) {
    const firstField = task.fields[0];
    const nextValues = { ...task.values };
    if (firstField) delete nextValues[firstField.key];
    const rewound = computeMissingAndPhase({
      ...task,
      values: nextValues,
      validationErrors: [],
    });
    return {
      task: rewound,
      reply: `Claro, ajustemos **${task.title}**. ${firstField?.prompt || ''}`,
      readyToExecute: false,
      cancelled: false,
      quickReplies: firstField?.options?.slice(0, 4).map((o) => o.label),
    };
  }

  // Confirm intent ONLY in validar phase
  if (task.phase === 'validar' && /^(confirmar|confirmo|si|sí|ok|dale|ejecutar|guardar|aplicar|aceptar|continuar)$/.test(q)) {
    const errors = validateTaskValues(task);
    if (errors.length > 0) {
      return {
        task: { ...task, validationErrors: errors, updatedAtIso: new Date().toISOString() },
        reply: `Antes de ejecutar, corrige esto:\n${errors.map((e) => `- ${e}`).join('\n')}`,
        readyToExecute: false,
        cancelled: false,
      };
    }
    const executingTask: PetBotActiveTask = {
      ...task,
      phase: 'ejecutar',
      validationErrors: [],
      updatedAtIso: new Date().toISOString(),
    };
    return {
      task: executingTask,
      reply: `Ejecutando **${task.title}**…`,
      readyToExecute: true,
      cancelled: false,
    };
  }

  // Handle field filling / skipping
  const currentField = task.fields.find((f) => f.key === task.currentFieldKey);
  if (!currentField) {
    const errors = validateTaskValues(task);
    return {
      task: { ...task, phase: 'validar', validationErrors: errors, updatedAtIso: new Date().toISOString() },
      reply: [
        `Revisa el resumen de **${task.title}**:`,
        ...formatTaskSummaryLines(task),
        ...(errors.length > 0 ? ['', ...errors.map((e) => `- ${e}`)] : ['', 'Escribe **confirmar** para ejecutar o **cancelar** para descartar.']),
      ].join('\n'),
      readyToExecute: false,
      cancelled: false,
    };
  }

  const isSkip = /^(omitir|saltar|ninguno|ninguna|no aplica|dejar igual|igual|-)$/.test(q);
  const nextValues = { ...task.values };

  if (isSkip) {
    if (currentField.required) {
      return {
        task,
        reply: `**${currentField.label}** es obligatorio para continuar. ${currentField.prompt}`,
        readyToExecute: false,
        cancelled: false,
      };
    }
    nextValues[currentField.key] = '';
  } else {
    const parsed = parseFieldAnswer(currentField, trimmed);
    if (parsed.error) {
      return {
        task,
        reply: parsed.error,
        readyToExecute: false,
        cancelled: false,
        quickReplies: currentField.options?.slice(0, 4).map((o) => o.label),
      };
    }
    nextValues[currentField.key] = parsed.value;
  }

  const updated = computeMissingAndPhase({
    ...task,
    values: nextValues,
    validationErrors: [],
  });

  if (updated.phase === 'validar') {
    const errors = validateTaskValues(updated);
    updated.validationErrors = errors;
    if (errors.length > 0) {
      return {
        task: updated,
        reply: [
          `Revisé los datos de **${updated.title}**, pero necesito ajustar:`,
          ...errors.map((e) => `- ${e}`),
          '',
          'Puedes pulsar **Editar** o escribir **cancelar**.',
        ].join('\n'),
        readyToExecute: false,
        cancelled: false,
        quickReplies: ['Editar', 'Cancelar'],
      };
    }
    return {
      task: updated,
      reply: [
        `Listo para validar **${updated.title}**:`,
        ...formatTaskSummaryLines(updated),
        '',
        updated.requiresClinicalReview
          ? 'Este es un **borrador clínico** que requiere revisión y firma del veterinario antes de convertirse en registro oficial. ¿Confirmas enviarlo al formulario?'
          : '¿Confirmas ejecutar esta acción?',
      ].join('\n'),
      readyToExecute: false,
      cancelled: false,
      quickReplies: ['Confirmar', 'Editar', 'Cancelar'],
    };
  }

  const nextField = updated.fields.find((f) => f.key === updated.currentFieldKey);
  return {
    task: updated,
    reply: nextField ? `Anotado. ${nextField.prompt}` : '¿Deseas confirmar o cancelar?',
    readyToExecute: false,
    cancelled: false,
    quickReplies: nextField?.options?.slice(0, 4).map((o) => o.label),
  };
}
