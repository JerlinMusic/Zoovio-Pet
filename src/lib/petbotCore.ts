import type { PetBotRoleMode } from './petbot';
import type { PetBotAgentContext, PetBotTaskKind } from './petbotAgent';

/**
 * Evolución 8: Tres niveles formales de autonomía según el riesgo real de la operación.
 */
export type PetBotAutonomyLevel =
  | 'nivel_1_directo'      // Consultas, búsquedas, resúmenes, informes y auditorías solo lectura
  | 'nivel_2_aprobacion'   // Modificaciones relevantes, borradores clínicos, catálogo comercial
  | 'nivel_3_reforzado';   // Pagos, compras definitivas, eliminaciones, acciones irreversibles

/**
 * Evolución 1: Procedencia explícita de cada dato que PetBot utiliza o presenta.
 */
export type PetBotDataProvenance =
  | 'confirmado_plataforma'
  | 'proporcionado_usuario'
  | 'inferido'
  | 'pendiente_validacion';

export const PETBOT_PROVENANCE_LABELS: Record<PetBotDataProvenance, string> = {
  confirmado_plataforma: 'Confirmado en Zoovio',
  proporcionado_usuario: 'Indicado por el usuario',
  inferido: 'Inferido (revisar)',
  pendiente_validacion: 'Pendiente de validación',
};

export const PETBOT_AUTONOMY_LABELS: Record<PetBotAutonomyLevel, string> = {
  nivel_1_directo: 'Nivel 1 · Ejecución directa',
  nivel_2_aprobacion: 'Nivel 2 · Requiere aprobación',
  nivel_3_reforzado: 'Nivel 3 · Autorización reforzada',
};

export interface PetBotToolDefinition {
  id: PetBotTaskKind;
  roleMode: PetBotRoleMode;
  autonomyLevel: PetBotAutonomyLevel;
  description: string;
  idempotent: boolean;
  requiresBackendConfirmation: boolean;
  requiresClinicalSignOff: boolean;
  requiredParams: string[];
}

/**
 * Evolución 2 & 8: Catálogo único y tipado de herramientas autorizadas por rol.
 */
export const PETBOT_TOOL_CATALOG: Readonly<Record<PetBotTaskKind, PetBotToolDefinition>> = {
  owner_pending_audit: {
    id: 'owner_pending_audit',
    roleMode: 'owner',
    autonomyLevel: 'nivel_1_directo',
    description: 'Audita campos faltantes, vacunas próximas y tareas de la mascota activa.',
    idempotent: true,
    requiresBackendConfirmation: false,
    requiresClinicalSignOff: false,
    requiredParams: [],
  },
  owner_market_search: {
    id: 'owner_market_search',
    roleMode: 'owner',
    autonomyLevel: 'nivel_1_directo',
    description: 'Busca productos y servicios publicados por tiendas aprobadas.',
    idempotent: true,
    requiresBackendConfirmation: false,
    requiresClinicalSignOff: false,
    requiredParams: [],
  },
  owner_update_pet: {
    id: 'owner_update_pet',
    roleMode: 'owner',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Actualiza características y clínica habitual de la mascota propia.',
    idempotent: true,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: ['petId'],
  },
  owner_create_reminder: {
    id: 'owner_create_reminder',
    roleMode: 'owner',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Programa un recordatorio de cuidado o evento .ics.',
    idempotent: false,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: ['petId', 'category', 'title', 'date'],
  },
  owner_request_appointment: {
    id: 'owner_request_appointment',
    roleMode: 'owner',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Prepara una solicitud de cita en Reservas para confirmación del tutor.',
    idempotent: false,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: ['clinicName', 'reason', 'date'],
  },
  owner_upload_document: {
    id: 'owner_upload_document',
    roleMode: 'owner',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Procesa documento clínico con OCR para revisión previa al guardado.',
    idempotent: false,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: [],
  },
  store_catalog_audit: {
    id: 'store_catalog_audit',
    roleMode: 'store',
    autonomyLevel: 'nivel_1_directo',
    description: 'Audita productos sin descripción, precio, stock bajo o en borrador.',
    idempotent: true,
    requiresBackendConfirmation: false,
    requiresClinicalSignOff: false,
    requiredParams: [],
  },
  store_create_product: {
    id: 'store_create_product',
    roleMode: 'store',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Crea un producto nuevo en borrador o solicitud de publicación.',
    idempotent: false,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: ['name', 'categoryId', 'priceCop', 'stock', 'publicationIntent'],
  },
  store_update_product: {
    id: 'store_update_product',
    roleMode: 'store',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Actualiza precio, stock, descripción o estado de publicación de un producto propio.',
    idempotent: true,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: ['productId'],
  },
  store_create_service: {
    id: 'store_create_service',
    roleMode: 'store',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Crea un servicio comercial de la tienda aprobada.',
    idempotent: false,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: ['name', 'priceCop', 'durationLabel', 'publicationIntent'],
  },
  store_update_profile: {
    id: 'store_update_profile',
    roleMode: 'store',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Actualiza información pública de la tienda en Zoovio Market.',
    idempotent: true,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: [],
  },
  store_upload_catalog: {
    id: 'store_upload_catalog',
    roleMode: 'store',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Importa catálogo desde CSV/TXT/TSV/JSON/PDF/imagen con revisión de duplicados.',
    idempotent: false,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: [],
  },
  vet_patient_summary: {
    id: 'vet_patient_summary',
    roleMode: 'vet',
    autonomyLevel: 'nivel_1_directo',
    description: 'Resume datos autorizados visibles del paciente activo sin enviar EMR a IA externa.',
    idempotent: true,
    requiresBackendConfirmation: false,
    requiresClinicalSignOff: false,
    requiredParams: [],
  },
  vet_pending_audit: {
    id: 'vet_pending_audit',
    roleMode: 'vet',
    autonomyLevel: 'nivel_1_directo',
    description: 'Revisa qué pacientes autorizados tienen campos pendientes visibles.',
    idempotent: true,
    requiresBackendConfirmation: false,
    requiresClinicalSignOff: false,
    requiredParams: [],
  },
  vet_draft_consultation: {
    id: 'vet_draft_consultation',
    roleMode: 'vet',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Prepara borrador de consulta sujeto a revisión y firma médica obligatoria.',
    idempotent: false,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: true,
    requiredParams: ['petId', 'consultationType', 'date', 'reason'],
  },
  vet_create_service: {
    id: 'vet_create_service',
    roleMode: 'vet',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Crea un servicio veterinario en el catálogo de la clínica.',
    idempotent: false,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: false,
    requiredParams: ['name', 'category', 'priceCop', 'durationMinutes'],
  },
  vet_upload_document: {
    id: 'vet_upload_document',
    roleMode: 'vet',
    autonomyLevel: 'nivel_2_aprobacion',
    description: 'Abre la carga segura de informes clínicos del paciente autorizado.',
    idempotent: true,
    requiresBackendConfirmation: true,
    requiresClinicalSignOff: true,
    requiredParams: [],
  },
};

export function getToolAutonomyLevel(kind: PetBotTaskKind): PetBotAutonomyLevel {
  return PETBOT_TOOL_CATALOG[kind]?.autonomyLevel || 'nivel_3_reforzado';
}

export function canExecuteToolInRole(kind: PetBotTaskKind, roleMode: PetBotRoleMode): boolean {
  const tool = PETBOT_TOOL_CATALOG[kind];
  return Boolean(tool && tool.roleMode === roleMode);
}

/**
 * Evolución 2 & 8: Control de idempotencia determinista para evitar ejecuciones duplicadas.
 */
export function buildOperationIdempotencyKey(
  roleMode: PetBotRoleMode,
  kind: PetBotTaskKind,
  values: Record<string, string>,
  bucketMs: number = 60_000,
  nowMs: number = Date.now()
): string {
  const sortedEntries = Object.entries(values)
    .filter(([, v]) => Boolean(v && v.trim()))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v.trim().toLowerCase()}`)
    .join('&');
  const bucket = Math.floor(nowMs / bucketMs);
  return `idem:${roleMode}:${kind}:${bucket}:${sortedEntries.slice(0, 180)}`;
}

export class PetBotIdempotencyGuard {
  private readonly executed = new Map<string, number>();
  private readonly ttlMs: number;

  constructor(ttlMs: number = 120_000) {
    this.ttlMs = ttlMs;
  }

  hasExecuted(key: string, nowMs: number = Date.now()): boolean {
    const at = this.executed.get(key);
    if (at === undefined) return false;
    if (nowMs - at > this.ttlMs) {
      this.executed.delete(key);
      return false;
    }
    return true;
  }

  markExecuted(key: string, nowMs: number = Date.now()): void {
    this.executed.set(key, nowMs);
    if (this.executed.size > 100) {
      for (const [k, at] of this.executed.entries()) {
        if (nowMs - at > this.ttlMs) this.executed.delete(k);
      }
    }
  }
}

/**
 * Evolución 8: Registro de auditoría trazable de operaciones de PetBot.
 */
export interface PetBotAuditEntry {
  id: string;
  atIso: string;
  userId: string;
  roleMode: PetBotRoleMode;
  toolId: PetBotTaskKind | 'report_export' | 'voice_transcription' | 'catalog_import';
  autonomyLevel: PetBotAutonomyLevel;
  idempotencyKey?: string;
  outcome: 'ok' | 'blocked' | 'error' | 'cancelled';
  summary: string;
}

const AUDIT_STORAGE_PREFIX = 'zoovio:petbot-audit:v1:';

export function appendPetBotAuditEntry(entry: Omit<PetBotAuditEntry, 'id' | 'atIso'>): PetBotAuditEntry {
  const full: PetBotAuditEntry = {
    ...entry,
    id: `pbaud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    atIso: new Date().toISOString(),
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const key = `${AUDIT_STORAGE_PREFIX}${entry.userId || 'anon'}:${entry.roleMode}`;
      const existingRaw = window.localStorage.getItem(key);
      const existing: PetBotAuditEntry[] = existingRaw ? (JSON.parse(existingRaw) as PetBotAuditEntry[]) : [];
      const next = [full, ...Array.isArray(existing) ? existing : []].slice(0, 60);
      window.localStorage.setItem(key, JSON.stringify(next));
    }
  } catch {
    // Non-fatal storage error
  }
  return full;
}

export function loadPetBotAuditEntries(userId: string, roleMode: PetBotRoleMode): PetBotAuditEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(`${AUDIT_STORAGE_PREFIX}${userId || 'anon'}:${roleMode}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Evolución 4: Asistencia proactiva unificada (anti-ruido, cero datos inventados).
 */
export type PetBotProactiveKind = 'recomendacion' | 'recordatorio' | 'accion_requerida';

export interface PetBotProactiveInsight {
  id: string;
  kind: PetBotProactiveKind;
  priority: 'alta' | 'media' | 'baja';
  title: string;
  detail: string;
  provenance: PetBotDataProvenance;
  suggestedTaskKind?: PetBotTaskKind;
  suggestedSeedValues?: Record<string, string>;
  actionLabel?: string;
}

export function buildProactiveInsights(
  context: PetBotAgentContext,
  dismissedIds: string[] = []
): PetBotProactiveInsight[] {
  const dismissed = new Set(dismissedIds);
  const insights: PetBotProactiveInsight[] = [];

  if (context.roleMode === 'owner') {
    const activePet =
      (context.owner?.pets || []).find((p) => p.id === context.owner?.activePetId) ||
      context.owner?.pets?.[0];
    if (activePet) {
      for (const alert of activePet.vaccineAlerts || []) {
        insights.push({
          id: `owner_vac_${activePet.id}_${alert.toLowerCase().slice(0, 24)}`,
          kind: 'recordatorio',
          priority: 'alta',
          title: `Vacuna pendiente · ${activePet.name}`,
          detail: alert,
          provenance: 'confirmado_plataforma',
          suggestedTaskKind: 'owner_request_appointment',
          suggestedSeedValues: { petId: activePet.id },
          actionLabel: 'Preparar cita',
        });
      }
      if ((activePet.missingFields || []).length > 0) {
        insights.push({
          id: `owner_missing_${activePet.id}`,
          kind: 'recomendacion',
          priority: 'media',
          title: `Ficha de ${activePet.name} por completar`,
          detail: `Faltan: ${(activePet.missingFields || []).slice(0, 3).join(', ')}.`,
          provenance: 'confirmado_plataforma',
          suggestedTaskKind: 'owner_update_pet',
          suggestedSeedValues: { petId: activePet.id },
          actionLabel: 'Completar ficha',
        });
      }
    }
    if ((context.owner?.upcomingAppointmentsCount || 0) > 0) {
      insights.push({
        id: 'owner_upcoming_appts',
        kind: 'recordatorio',
        priority: 'baja',
        title: `Tienes ${context.owner?.upcomingAppointmentsCount} cita(s) próxima(s)`,
        detail: 'Revisa los detalles o prepara el documento clínico de la mascota antes de asistir.',
        provenance: 'confirmado_plataforma',
      });
    }
  } else if (context.roleMode === 'store') {
    const products = context.store?.products || [];
    const outOfStock = products.filter((p) => p.stock <= 0);
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5);
    const incomplete = products.filter(
      (p) => !p.description || p.description.trim().length < 15 || p.priceCop <= 0
    );
    const drafts = products.filter((p) => p.publicationStatus === 'borrador');
    const pausedServices = (context.store?.services || []).filter(
      (s) => s.publicationStatus === 'pausado'
    );

    if ((context.store?.unshippedOrdersCount || 0) > 0) {
      insights.push({
        id: 'store_unshipped_orders',
        kind: 'accion_requerida',
        priority: 'alta',
        title: `${context.store?.unshippedOrdersCount} pedido(s) sin despacho`,
        detail: 'Hay pedidos pagados o en preparación sin guía de envío registrada.',
        provenance: 'confirmado_plataforma',
      });
    }
    if (outOfStock.length > 0) {
      insights.push({
        id: 'store_out_of_stock',
        kind: 'accion_requerida',
        priority: 'alta',
        title: `${outOfStock.length} producto(s) agotado(s)`,
        detail: `Ejemplo: ${outOfStock[0].name}. Actualiza stock o pausa la publicación.`,
        provenance: 'confirmado_plataforma',
        suggestedTaskKind: 'store_update_product',
        suggestedSeedValues: { productId: outOfStock[0].id },
        actionLabel: 'Reponer stock',
      });
    }
    if (lowStock.length > 0) {
      insights.push({
        id: 'store_low_stock',
        kind: 'recordatorio',
        priority: 'media',
        title: `${lowStock.length} producto(s) con stock bajo`,
        detail: `${lowStock.slice(0, 2).map((p) => `${p.name} (${p.stock})`).join(', ')}.`,
        provenance: 'confirmado_plataforma',
        suggestedTaskKind: 'store_update_product',
        suggestedSeedValues: { productId: lowStock[0].id },
        actionLabel: 'Ajustar stock',
      });
    }
    if (incomplete.length > 0) {
      insights.push({
        id: 'store_incomplete_catalog',
        kind: 'recomendacion',
        priority: 'media',
        title: `${incomplete.length} ficha(s) de producto incompleta(s)`,
        detail: 'Completa descripción comercial o precio para mejorar la conversión.',
        provenance: 'confirmado_plataforma',
        suggestedTaskKind: 'store_catalog_audit',
        actionLabel: 'Auditar catálogo',
      });
    }
    if (drafts.length > 0) {
      insights.push({
        id: 'store_drafts_pending',
        kind: 'recomendacion',
        priority: 'baja',
        title: `${drafts.length} borrador(es) sin enviar a revisión`,
        detail: 'Revísalos antes de solicitar publicación en Zoovio Market.',
        provenance: 'confirmado_plataforma',
      });
    }
    if (pausedServices.length > 0) {
      insights.push({
        id: 'store_paused_services',
        kind: 'recomendacion',
        priority: 'baja',
        title: `${pausedServices.length} servicio(s) pausado(s)`,
        detail: 'Verifica si deseas reactivarlos o actualizar sus tarifas.',
        provenance: 'confirmado_plataforma',
      });
    }
  } else if (context.roleMode === 'vet') {
    const patients = (context.vet?.patients || []).filter((p) => p.canReadEmr !== false);
    const incomplete = patients.filter(
      (p) => Array.isArray(p.missingClinicalFields) && p.missingClinicalFields.length > 0
    );
    if (incomplete.length > 0) {
      insights.push({
        id: 'vet_incomplete_patients',
        kind: 'accion_requerida',
        priority: 'media',
        title: `${incomplete.length} paciente(s) con datos pendientes`,
        detail: `Ejemplo: ${incomplete[0].petName} (${incomplete[0].missingClinicalFields?.join(', ')}).`,
        provenance: 'confirmado_plataforma',
        suggestedTaskKind: 'vet_pending_audit',
        actionLabel: 'Revisar pendientes',
      });
    }
    if ((context.vet?.appointmentsCount || 0) > 0) {
      insights.push({
        id: 'vet_appointments_today',
        kind: 'recordatorio',
        priority: 'media',
        title: `${context.vet?.appointmentsCount} cita(s) en agenda`,
        detail: 'Prepara los borradores de consulta con revisión médica obligatoria.',
        provenance: 'confirmado_plataforma',
      });
    }
  }

  return insights
    .filter((i) => !dismissed.has(i.id))
    .sort((a, b) => {
      const rank = { alta: 0, media: 1, baja: 2 };
      return rank[a.priority] - rank[b.priority];
    });
}
