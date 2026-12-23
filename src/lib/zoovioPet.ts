import { isValidCareDate, type ClinicalFollowUp } from './intelligentContinuity';
import type {
  Appointment,
  LostPetReport,
  LostPetSighting,
  MedicationPlan,
  OwnerPetEntry,
  OwnerPrivacySettings,
  PetCollaborator,
  PetCollaboratorPermissions,
  PetCollaboratorRole,
  PetPassport,
  PetProfileStatus,
  PetSpecies,
} from '../types/zoovioPet';
import type { UpcomingVaccineAlertItem } from './vaccineAlerts';

export interface VetWeightReferencePoint {
  id: string;
  date: string;
  weightKg: number;
  sourceLabel?: string;
}

// =========================================================================
// 1. Strongly Typed Payloads for Unified /ownerPetEntries Collection
// =========================================================================

export interface NutritionPlanPayload {
  foodBrand: string;
  foodType: 'concentrado' | 'humedo' | 'natural_barf' | 'mixto' | 'dieta_prescrita';
  gramsPerDay: number;
  mealsPerDay: number;
  waterTargetMl: number;
  restrictions: string[];
  supplements: string[];
  notes: string;
}

export interface NutritionLogPayload {
  mealLabel: string;
  gramsServed: number;
  appetite: 'normal' | 'reducido' | 'sin_apetito' | 'ansioso';
  waterIntake: 'normal' | 'poca' | 'mucha';
  notes: string;
}

export interface OwnerWeightPayload {
  weightKg: number;
  context: 'basc_casa' | 'basc_tienda' | 'estimado';
  notes: string;
}

export type WellnessSymptomTag =
  | 'energia_baja'
  | 'vomito'
  | 'diarrea'
  | 'rascado'
  | 'tos'
  | 'cojera'
  | 'sin_sintomas';

export interface WellnessLogPayload {
  mood: 'activo' | 'tranquilo' | 'decaido' | 'ansioso';
  appetite: 'normal' | 'disminuido' | 'nulo';
  stoolQuality: 'normal' | 'blanda' | 'diarrea' | 'estrenimiento';
  activityMinutes: number;
  sleepHours: number;
  symptoms: WellnessSymptomTag[];
  observation: string;
}

export interface DewormingOwnerPayload {
  kind: 'interna' | 'externa' | 'mixta';
  productName: string;
  doseOrPresentation: string;
  nextDueDate: string;
  clinicOrSource: string;
  sourceOrigin: 'clinica_verificada' | 'aportado_propietario';
}

export interface PersonalReminderPayload {
  category: 'bano' | 'cuidado_dental' | 'uñas' | 'compra_alimento' | 'documento' | 'otro';
  dueDate: string;
  dueTime: string;
  repeatDays: number;
  completed: boolean;
  notes: string;
}

export interface InsurancePolicyPayload {
  insurerName: string;
  policyNumber: string;
  planName: string;
  status: 'vigente' | 'por_renovar' | 'vencida';
  validUntil: string;
  emergencyPhone: string;
  coverageSummary: string;
  documentEntryId?: string;
}

export interface IdCorrectionRequestPayload {
  field: 'nombre' | 'especie' | 'raza' | 'nacimiento' | 'microchip' | 'sexo' | 'otro';
  currentValue: string;
  requestedValue: string;
  reason: string;
  reviewStatus: 'pendiente_revision_clinica' | 'registrado_auditoria';
}

export interface OwnerDocumentPayload {
  category: 'carnet' | 'certificado_viaje' | 'poliza_seguro' | 'recibo' | 'resultado' | 'otro';
  storageMode: 'firebase_storage' | 'inline_data_url' | 'metadata_only';
  storagePath?: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileDataUrl?: string;
  expiresDate?: string;
  notes: string;
}

export function parseEntryPayload<T>(entry: OwnerPetEntry | undefined | null, fallback: T): T {
  if (!entry || !entry.payloadJson) return fallback;
  try {
    const parsed = JSON.parse(entry.payloadJson) as Partial<T>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

export function serializeEntryPayload(payload: unknown): string {
  return JSON.stringify(payload).slice(0, 12000);
}

// =========================================================================
// 2. Duplicate Pet Detection & Universal Identity Audit (§6.2, §6.3)
// =========================================================================

export interface PetSummaryForDupCheck {
  id: string;
  name: string;
  species: PetSpecies;
  microchip?: string;
  birthDate?: string;
}

export interface DuplicateCandidateMatch {
  petId: string;
  petName: string;
  reasons: string[];
}

export function detectDuplicatePetCandidates(
  draft: {
    petId?: string;
    name: string;
    species: PetSpecies;
    microchip?: string;
    birthDate?: string;
  },
  existingPets: PetSummaryForDupCheck[]
): DuplicateCandidateMatch[] {
  const normName = draft.name.trim().toLocaleLowerCase('es');
  const normChip = (draft.microchip || '').trim().toUpperCase();
  const normBirth = (draft.birthDate || '').trim();
  const matches: DuplicateCandidateMatch[] = [];

  for (const pet of existingPets) {
    if (draft.petId && pet.id === draft.petId) continue;
    const reasons: string[] = [];
    if (normName && pet.name.trim().toLocaleLowerCase('es') === normName && pet.species === draft.species) {
      reasons.push(`mismo nombre y especie (${pet.species})`);
    }
    if (normChip && normChip.length >= 6 && (pet.microchip || '').trim().toUpperCase() === normChip) {
      reasons.push(`microchip idéntico (${normChip})`);
    }
    if (
      normName &&
      normBirth &&
      normBirth !== 'Sin fecha' &&
      pet.name.trim().toLocaleLowerCase('es') === normName &&
      (pet.birthDate || '').trim() === normBirth
    ) {
      reasons.push(`misma fecha de nacimiento (${normBirth})`);
    }
    if (reasons.length > 0) {
      matches.push({ petId: pet.id, petName: pet.name, reasons });
    }
  }
  return matches;
}

export const PET_PROFILE_STATUS_META: Record<
  PetProfileStatus,
  { label: string; description: string }
> = {
  activo: { label: 'Activo', description: 'Mascota bajo cuidado activo.' },
  extraviada: { label: 'Extraviada', description: 'Búsqueda y alerta de extravío habilitada.' },
  inactivo: { label: 'Inactivo', description: 'Perfil archivado temporalmente sin eliminar historial.' },
  fallecido: { label: 'Memorial / Fallecido', description: 'Conserva historial clínico y recuerdos en solo lectura.' },
};

export function buildUniversalIdentitySummary(params: {
  petId: string;
  petName: string;
  species: PetSpecies;
  microchip: string;
  passport?: PetPassport | null;
  correctionRequests: OwnerPetEntry[];
}) {
  const zoovioId = `ZV-PET-${params.petId}`;
  const passportCode = params.passport?.passportCode || 'Pendiente';
  const chip = params.microchip.trim() || 'No registrado';
  const requests = params.correctionRequests
    .filter((r) => r.entryType === 'id_correction_request' && r.petId === params.petId)
    .map((r) => ({
      id: r.id,
      date: r.entryDate,
      title: r.title,
      payload: parseEntryPayload<IdCorrectionRequestPayload>(r, {
        field: 'otro',
        currentValue: '',
        requestedValue: '',
        reason: '',
        reviewStatus: 'pendiente_revision_clinica',
      }),
    }));

  return {
    zoovioId,
    passportCode,
    microchip: chip,
    petName: params.petName,
    species: params.species,
    requests,
  };
}

// =========================================================================
// 3. Home Weight vs Clinical Weight Comparison Without Auto-Diagnosis (§6.11)
// =========================================================================

export interface CombinedWeightPoint {
  id: string;
  date: string;
  weightKg: number;
  displayWeight: number;
  unitLabel: 'kg' | 'lb';
  sourceOrigin: 'clinico_verificado' | 'aporte_propietario';
  sourceLabel: string;
  notes: string;
}

export function formatWeightInUnit(
  weightKg: number,
  unitSystem: 'metric' | 'imperial' = 'metric'
): { value: number; label: 'kg' | 'lb'; formatted: string } {
  if (unitSystem === 'imperial') {
    const lb = Number((weightKg * 2.20462).toFixed(2));
    return { value: lb, label: 'lb', formatted: `${lb} lb` };
  }
  const kg = Number(weightKg.toFixed(2));
  return { value: kg, label: 'kg', formatted: `${kg} kg` };
}

export function mergeOwnerAndVetWeights(params: {
  petId: string;
  vetPoints: VetWeightReferencePoint[];
  ownerEntries: OwnerPetEntry[];
  unitSystem?: 'metric' | 'imperial';
}): CombinedWeightPoint[] {
  const unitSystem = params.unitSystem || 'metric';
  const vetList: CombinedWeightPoint[] = params.vetPoints.map((pt) => {
    const conv = formatWeightInUnit(pt.weightKg, unitSystem);
    return {
      id: pt.id,
      date: pt.date,
      weightKg: pt.weightKg,
      displayWeight: conv.value,
      unitLabel: conv.label,
      sourceOrigin: 'clinico_verificado',
      sourceLabel: pt.sourceLabel || 'Control clínico veterinario',
      notes: 'Verificado por clínica veterinaria',
    };
  });

  const ownerList: CombinedWeightPoint[] = params.ownerEntries
    .filter((e) => e.petId === params.petId && e.entryType === 'owner_weight')
    .map((e) => {
      const payload = parseEntryPayload<OwnerWeightPayload>(e, {
        weightKg: 0,
        context: 'basc_casa',
        notes: '',
      });
      const conv = formatWeightInUnit(Number(payload.weightKg) || 0, unitSystem);
      return {
        id: e.id,
        date: e.entryDate,
        weightKg: Number(payload.weightKg) || 0,
        displayWeight: conv.value,
        unitLabel: conv.label,
        sourceOrigin: 'aporte_propietario' as const,
        sourceLabel:
          payload.context === 'basc_tienda'
            ? 'Báscula tienda / pet shop (tutor)'
            : payload.context === 'estimado'
            ? 'Estimado en casa (tutor)'
            : 'Báscula en casa (tutor)',
        notes: payload.notes || e.notes || 'Seguimiento doméstico (no reemplaza peso clínico)',
      };
    })
    .filter((p) => p.weightKg > 0 && p.weightKg <= 250);

  return [...vetList, ...ownerList].sort((a, b) => a.date.localeCompare(b.date));
}

export function calculateWeightComparisonSummary(points: CombinedWeightPoint[]) {
  const vetOnly = points.filter((p) => p.sourceOrigin === 'clinico_verificado');
  const ownerOnly = points.filter((p) => p.sourceOrigin === 'aporte_propietario');
  const latestVet = vetOnly[vetOnly.length - 1] || null;
  const latestOwner = ownerOnly[ownerOnly.length - 1] || null;

  let deltaKg: number | null = null;
  let deltaPercent: number | null = null;
  if (latestVet && latestOwner && latestVet.weightKg > 0) {
    deltaKg = Number((latestOwner.weightKg - latestVet.weightKg).toFixed(2));
    deltaPercent = Number((((latestOwner.weightKg - latestVet.weightKg) / latestVet.weightKg) * 100).toFixed(1));
  }

  return {
    latestVet,
    latestOwner,
    deltaKg,
    deltaPercent,
    hasSignificantVariation: deltaPercent !== null && Math.abs(deltaPercent) >= 10,
  };
}

// =========================================================================
// 4. Unified Care Calendar (Day / Week / Month + Provenance) (§6.13)
// =========================================================================

export type UnifiedCalendarProvenance = 'zoovio_connect' | 'zoovio_health' | 'zoovio_pet';
export type UnifiedCalendarCategory =
  | 'cita'
  | 'vacuna'
  | 'medicamento'
  | 'desparasitacion'
  | 'nutricion'
  | 'recordatorio_personal'
  | 'control_clinico';

export interface UnifiedCalendarItem {
  id: string;
  petId: string;
  petName: string;
  date: string;
  time: string;
  title: string;
  detail: string;
  category: UnifiedCalendarCategory;
  provenance: UnifiedCalendarProvenance;
  statusLabel: string;
  urgent: boolean;
}

export function buildUnifiedCareCalendar(params: {
  petId?: string;
  scopeAllPets?: boolean;
  petNamesById: Record<string, string>;
  appointments: Appointment[];
  vaccineAlerts: UpcomingVaccineAlertItem[];
  medicationPlans: MedicationPlan[];
  ownerEntries: OwnerPetEntry[];
  clinicalFollowUps?: readonly ClinicalFollowUp[];
  visibleDates?: readonly string[];
  todayIso: string;
}): UnifiedCalendarItem[] {
  const items: UnifiedCalendarItem[] = [];
  const matchPet = (id: string) => Boolean(params.scopeAllPets || !params.petId || id === params.petId);

  for (const ap of params.appointments) {
    if (!matchPet(ap.petId) || ap.status === 'cancelada') continue;
    items.push({
      id: `ap_${ap.id}`,
      petId: ap.petId,
      petName: ap.petName || params.petNamesById[ap.petId] || 'Mascota',
      date: ap.requestedDate,
      time: ap.requestedTime || '09:00',
      title: `Cita veterinaria: ${ap.reason}`,
      detail: `${ap.clinicName} · Estado: ${ap.status}`,
      category: 'cita',
      provenance: 'zoovio_connect',
      statusLabel: ap.status === 'confirmada' ? 'Confirmada' : ap.status === 'completada' ? 'Completada' : 'Solicitada',
      urgent: ap.requestedDate === params.todayIso && ap.status !== 'completada',
    });
  }

  for (const va of params.vaccineAlerts) {
    if (!matchPet(va.petId)) continue;
    items.push({
      id: `vac_${va.recordId}`,
      petId: va.petId,
      petName: va.petName || params.petNamesById[va.petId] || 'Mascota',
      date: va.nextDueDate,
      time: '09:00',
      title: `Refuerzo vacuna: ${va.vaccineTitle}`,
      detail: va.clinicOrVet || 'Esquema clínico preventivo',
      category: 'vacuna',
      provenance: 'zoovio_health',
      statusLabel: va.daysRemaining < 0 ? 'Vencida' : va.daysRemaining === 0 ? 'Hoy' : `En ${va.daysRemaining} d`,
      urgent: va.daysRemaining <= 7,
    });
  }

  for (const followUp of params.clinicalFollowUps || []) {
    if (!matchPet(followUp.petId) || !Object.prototype.hasOwnProperty.call(params.petNamesById, followUp.petId)) continue;
    items.push({
      id: 'control_' + followUp.id,
      petId: followUp.petId,
      petName: params.petNamesById[followUp.petId],
      date: followUp.date,
      time: '',
      title: 'Control indicado: ' + followUp.title,
      detail: [followUp.clinic, 'Fecha registrada en la historia clínica; no es una cita reservada.'].filter(Boolean).join(' · '),
      category: 'control_clinico',
      provenance: 'zoovio_health',
      statusLabel: 'Fecha clínica indicada',
      urgent: false,
    });
  }

  // Project only scheduled days in the displayed range, never invent adherence.
  const visibleDates = [...new Set(params.visibleDates || [params.todayIso])].filter(isValidCareDate).slice(0, 31);
  for (const mp of params.medicationPlans) {
    if (!matchPet(mp.petId) || mp.status !== 'activo' || !isValidCareDate(mp.startDate) ||
        !Number.isInteger(mp.durationDays) || mp.durationDays < 1) continue;
    const start = Date.parse(mp.startDate + 'T00:00:00Z');
    for (const date of visibleDates) {
      const offset = (Date.parse(date + 'T00:00:00Z') - start) / 86400000;
      if (offset < 0 || offset >= mp.durationDays) continue;
      for (const [slotIndex, slotTime] of mp.dailyTimes.entries()) {
        items.push({
          id: `med_${mp.id}_${date}_${slotIndex}`,
          petId: mp.petId,
          petName: mp.petName || params.petNamesById[mp.petId] || 'Mascota',
          date,
          time: slotTime,
          title: `Dosis: ${mp.medicationName} (${mp.dosage})`,
          detail: mp.prescribedBy ? `Prescrito por ${mp.prescribedBy} · Consulta el registro de dosis para verificar la administración.` : 'Tratamiento activo · Consulta el registro de dosis.',
          category: 'medicamento',
          provenance: 'zoovio_health',
          statusLabel: date === params.todayIso ? 'Hoy · Programada' : 'Programada',
          urgent: date === params.todayIso,
        });
      }
    }
  }

  for (const entry of params.ownerEntries) {
    if (!matchPet(entry.petId)) continue;
    const petName = params.petNamesById[entry.petId] || 'Mascota';
    if (entry.entryType === 'deworming_owner') {
      const p = parseEntryPayload<DewormingOwnerPayload>(entry, {
        kind: 'interna',
        productName: entry.title,
        doseOrPresentation: '',
        nextDueDate: '',
        clinicOrSource: '',
        sourceOrigin: 'aportado_propietario',
      });
      const targetDate = p.nextDueDate || entry.entryDate;
      items.push({
        id: `dew_${entry.id}`,
        petId: entry.petId,
        petName,
        date: targetDate,
        time: '09:00',
        title: `Desparasitación (${p.kind}): ${p.productName || entry.title}`,
        detail: p.nextDueDate ? `Próxima dosis · ${p.clinicOrSource || 'Registro tutor'}` : 'Aplicada',
        category: 'desparasitacion',
        provenance: p.sourceOrigin === 'clinica_verificada' ? 'zoovio_health' : 'zoovio_pet',
        statusLabel: targetDate <= params.todayIso && p.nextDueDate ? 'Por aplicar' : 'Programada',
        urgent: Boolean(p.nextDueDate && p.nextDueDate <= params.todayIso),
      });
    } else if (entry.entryType === 'personal_reminder') {
      const p = parseEntryPayload<PersonalReminderPayload>(entry, {
        category: 'otro',
        dueDate: entry.entryDate,
        dueTime: '10:00',
        repeatDays: 0,
        completed: false,
        notes: entry.notes || '',
      });
      if (p.completed) continue;
      items.push({
        id: `rem_${entry.id}`,
        petId: entry.petId,
        petName,
        date: p.dueDate || entry.entryDate,
        time: p.dueTime || '10:00',
        title: entry.title,
        detail: p.notes || 'Recordatorio personal del propietario',
        category: 'recordatorio_personal',
        provenance: 'zoovio_pet',
        statusLabel: (p.dueDate || entry.entryDate) <= params.todayIso ? 'Pendiente' : 'Programado',
        urgent: (p.dueDate || entry.entryDate) <= params.todayIso,
      });
    }
  }

  return items.sort((a, b) => {
    const dc = a.date.localeCompare(b.date);
    return dc !== 0 ? dc : a.time.localeCompare(b.time);
  });
}

// =========================================================================
// 5. Smart Prioritized Owner Notifications (§6.14)
// =========================================================================

export interface SmartOwnerNotification {
  id: string;
  priority: 'alta' | 'media' | 'baja';
  category:
    | 'vacuna'
    | 'medicamento'
    | 'cita'
    | 'desparasitacion'
    | 'recordatorio'
    | 'seguro'
    | 'extraviada'
    | 'colaborador'
    | 'expediente';
  title: string;
  description: string;
  petId?: string;
  actionSection: 'prevencion' | 'tratamientos' | 'reservas_chat' | 'calendario' | 'documentos_seguros' | 'extraviada' | 'mascotas' | 'expediente';
  actionLabel: string;
}

export function buildSmartOwnerNotifications(params: {
  activePetId: string;
  activePetName: string;
  completenessPercent: number;
  vaccineAlerts: UpcomingVaccineAlertItem[];
  appointments: Appointment[];
  medicationPlans: MedicationPlan[];
  ownerEntries: OwnerPetEntry[];
  lostReports: LostPetReport[];
  pendingCollaboratorInvitesCount: number;
  todayIso: string;
}): SmartOwnerNotification[] {
  const list: SmartOwnerNotification[] = [];

  for (const rep of params.lostReports) {
    if (rep.status === 'activo') {
      list.push({
        id: `notif_lost_${rep.id}`,
        priority: 'alta',
        category: 'extraviada',
        title: `Alerta de extravío activa: ${rep.petName}`,
        description: `Zona reportada: ${rep.lastSeenZone}. Revisa posibles avistamientos y comparte el cartel seguro.`,
        petId: rep.petId,
        actionSection: 'extraviada',
        actionLabel: 'Gestionar búsqueda',
      });
    }
  }

  if (params.pendingCollaboratorInvitesCount > 0) {
    list.push({
      id: 'notif_collab_pending',
      priority: 'alta',
      category: 'colaborador',
      title: `Tienes ${params.pendingCollaboratorInvitesCount} invitación(es) como colaborador`,
      description: 'Acepta o rechaza el acceso compartido a perfiles de mascota.',
      actionSection: 'mascotas',
      actionLabel: 'Revisar invitaciones',
    });
  }

  for (const va of params.vaccineAlerts.filter((v) => v.daysRemaining <= 14)) {
    list.push({
      id: `notif_vac_${va.recordId}`,
      priority: va.daysRemaining <= 0 ? 'alta' : 'media',
      category: 'vacuna',
      title:
        va.daysRemaining < 0
          ? `Vacuna vencida (${va.vaccineTitle}) · ${va.petName}`
          : `Refuerzo próximo (${va.vaccineTitle}) · ${va.petName}`,
      description:
        va.daysRemaining < 0
          ? `Venció hace ${Math.abs(va.daysRemaining)} día(s). Agenda cita con tu veterinaria.`
          : `Programada para el ${va.nextDueDate}.`,
      petId: va.petId,
      actionSection: 'prevencion',
      actionLabel: 'Ver vacunas',
    });
  }

  for (const mp of params.medicationPlans.filter((m) => m.status === 'activo')) {
    list.push({
      id: `notif_med_${mp.id}`,
      priority: 'media',
      category: 'medicamento',
      title: `Tratamiento en curso: ${mp.medicationName} (${mp.petName})`,
      description: `Dosis ${mp.dosage} · Horarios: ${mp.dailyTimes.join(', ')}.`,
      petId: mp.petId,
      actionSection: 'tratamientos',
      actionLabel: 'Registrar dosis',
    });
  }

  for (const ap of params.appointments.filter(
    (a) => (a.status === 'solicitada' || a.status === 'confirmada') && a.requestedDate >= params.todayIso
  )) {
    list.push({
      id: `notif_ap_${ap.id}`,
      priority: ap.requestedDate === params.todayIso ? 'alta' : 'media',
      category: 'cita',
      title: `Cita ${ap.status}: ${ap.clinicName}`,
      description: `${ap.requestedDate} ${ap.requestedTime} · ${ap.petName} (${ap.reason})`,
      petId: ap.petId,
      actionSection: 'reservas_chat',
      actionLabel: 'Ver cita',
    });
  }

  for (const entry of params.ownerEntries) {
    if (entry.entryType === 'insurance_policy') {
      const p = parseEntryPayload<InsurancePolicyPayload>(entry, {
        insurerName: entry.title,
        policyNumber: '',
        planName: '',
        status: 'vigente',
        validUntil: '',
        emergencyPhone: '',
        coverageSummary: '',
      });
      if (p.status === 'por_renovar' || p.status === 'vencida') {
        list.push({
          id: `notif_ins_${entry.id}`,
          priority: p.status === 'vencida' ? 'alta' : 'media',
          category: 'seguro',
          title: `Póliza ${p.status === 'vencida' ? 'vencida' : 'por renovar'}: ${p.insurerName}`,
          description: `Vencimiento: ${p.validUntil || 'Sin fecha'} · Ref. ${p.policyNumber || 'N/A'}`,
          petId: entry.petId,
          actionSection: 'documentos_seguros',
          actionLabel: 'Ver seguro',
        });
      }
    } else if (entry.entryType === 'personal_reminder') {
      const p = parseEntryPayload<PersonalReminderPayload>(entry, {
        category: 'otro',
        dueDate: entry.entryDate,
        dueTime: '10:00',
        repeatDays: 0,
        completed: false,
        notes: '',
      });
      if (!p.completed && p.dueDate <= params.todayIso) {
        list.push({
          id: `notif_rem_${entry.id}`,
          priority: 'media',
          category: 'recordatorio',
          title: `Recordatorio pendiente: ${entry.title}`,
          description: `Fecha objetivo: ${p.dueDate} ${p.dueTime}`,
          petId: entry.petId,
          actionSection: 'calendario',
          actionLabel: 'Ir al calendario',
        });
      }
    }
  }

  if (params.completenessPercent < 70 && params.activePetId) {
    list.push({
      id: `notif_comp_${params.activePetId}`,
      priority: 'baja',
      category: 'expediente',
      title: `Completa la ficha de ${params.activePetName} (${params.completenessPercent}%)`,
      description: 'Añade microchip, señas físicas y contacto de emergencia para agilizar atenciones.',
      petId: params.activePetId,
      actionSection: 'expediente',
      actionLabel: 'Completar datos',
    });
  }

  const order = { alta: 0, media: 1, baja: 2 };
  return list.sort((a, b) => order[a.priority] - order[b.priority]);
}

// =========================================================================
// 6. Collaborator Role Matrix & Expiry Guard (§6.15)
// =========================================================================

export const COLLABORATOR_ROLE_DEFAULTS: Record<
  Exclude<PetCollaboratorRole, 'propietario_principal'>,
  {
    label: string;
    description: string;
    permissions: PetCollaboratorPermissions;
  }
> = {
  copropietario: {
    label: 'Copropietario autorizado',
    description: 'Puede consultar ficha, registrar bienestar y adherencia en casa, y agendar citas.',
    permissions: {
      viewHealthSummary: true,
      logWellnessAndMeals: true,
      manageAppointments: true,
      shareQrEmergency: true,
    },
  },
  cuidador: {
    label: 'Cuidador / paseador / guardería',
    description: 'Puede registrar alimentación, paseos y medicación en casa sin modificar identidad ni historial.',
    permissions: {
      viewHealthSummary: true,
      logWellnessAndMeals: true,
      manageAppointments: false,
      shareQrEmergency: true,
    },
  },
  consulta: {
    label: 'Solo consulta temporal',
    description: 'Lectura del resumen general, alergias y contactos de emergencia por tiempo limitado.',
    permissions: {
      viewHealthSummary: true,
      logWellnessAndMeals: false,
      manageAppointments: false,
      shareQrEmergency: false,
    },
  },
};

export function evaluateCollaboratorAccess(
  collab: PetCollaborator,
  nowMs: number = Date.now()
): {
  isActive: boolean;
  reason?: string;
  canModifyClinicalRecords: false;
  canModifyClinicalWeight: false;
  canEscalateToPrincipalOwner: false;
} {
  if (collab.status === 'revocado' || collab.status === 'rechazado') {
    return {
      isActive: false,
      reason: `Acceso ${collab.status}.`,
      canModifyClinicalRecords: false,
      canModifyClinicalWeight: false,
      canEscalateToPrincipalOwner: false,
    };
  }
  if (collab.status === 'pendiente') {
    return {
      isActive: false,
      reason: 'Invitación pendiente de aceptación.',
      canModifyClinicalRecords: false,
      canModifyClinicalWeight: false,
      canEscalateToPrincipalOwner: false,
    };
  }
  if (collab.expiresAtIso) {
    const expMs = new Date(collab.expiresAtIso).getTime();
    if (Number.isFinite(expMs) && expMs <= nowMs) {
      return {
        isActive: false,
        reason: 'Acceso temporal expirado.',
        canModifyClinicalRecords: false,
        canModifyClinicalWeight: false,
        canEscalateToPrincipalOwner: false,
      };
    }
  }
  return {
    isActive: true,
    canModifyClinicalRecords: false,
    canModifyClinicalWeight: false,
    canEscalateToPrincipalOwner: false,
  };
}

// =========================================================================
// 7. Lost Pet Public Privacy Projection & Sighting Validation (§6.16)
// =========================================================================

export function sanitizeLostPetPublicCard(report: LostPetReport) {
  return {
    id: report.id,
    petName: report.petName,
    species: report.species,
    breed: report.breed,
    photoUrl: report.photoUrl,
    physicalTraits: report.physicalTraits,
    lostDate: report.lostDate,
    lastSeenZone: report.lastSeenZone,
    contactPhone: report.contactPhone,
    rewardNote: report.rewardNote,
    status: report.status,
  };
}

export function validateLostSightingInput(draft: {
  reporterName: string;
  reporterContact: string;
  zone: string;
  notes: string;
}): { valid: boolean; error?: string } {
  if (!draft.zone.trim() || draft.zone.trim().length < 3) {
    return { valid: false, error: 'Indica el barrio o zona aproximada donde viste a la mascota.' };
  }
  if (!draft.notes.trim() || draft.notes.trim().length < 6) {
    return { valid: false, error: 'Agrega una breve descripción del avistamiento o dirección de referencia.' };
  }
  if (!draft.reporterContact.trim()) {
    return { valid: false, error: 'Incluye un teléfono o medio de contacto para que el propietario te ubique.' };
  }
  return { valid: true };
}

export function formatSightingSummaryLine(s: LostPetSighting): string {
  return `${s.observedAtIso.slice(0, 10)} · ${s.zone} (${s.reporterName}): ${s.notes}`;
}

// =========================================================================
// 8. Wellness Summary for Clinic Chat (§6.12 -> Zoovio Connect)
// =========================================================================

export function buildWellnessSummaryForClinicChat(params: {
  petName: string;
  latestClinicalWeightLabel: string;
  latestHomeWeightLabel: string;
  nutritionPlan?: NutritionPlanPayload | null;
  recentWellnessLogs: Array<{ date: string; payload: WellnessLogPayload }>;
}): string {
  const lines: string[] = [
    `Resumen de bienestar en casa compartido desde Zoovio Pet — Paciente: ${params.petName}`,
    `• Peso clínico verificado más reciente: ${params.latestClinicalWeightLabel || 'Sin dato clínico'}`,
    `• Último peso en báscula en casa (tutor): ${params.latestHomeWeightLabel || 'Sin pesaje reciente en casa'}`,
  ];

  if (params.nutritionPlan?.foodBrand) {
    lines.push(
      `• Dieta actual: ${params.nutritionPlan.foodBrand} (${params.nutritionPlan.gramsPerDay} g/día en ${params.nutritionPlan.mealsPerDay} raciones)${
        params.nutritionPlan.restrictions.length > 0
          ? ` · Restricciones: ${params.nutritionPlan.restrictions.join(', ')}`
          : ''
      }`
    );
  }

  if (params.recentWellnessLogs.length > 0) {
    lines.push('• Últimos registros del diario de bienestar (reportado por propietario):');
    for (const item of params.recentWellnessLogs.slice(0, 5)) {
      const sym =
        item.payload.symptoms.filter((s) => s !== 'sin_sintomas').join(', ') || 'sin síntomas reportados';
      lines.push(
        `  - ${item.date}: ánimo ${item.payload.mood}, apetito ${item.payload.appetite}, heces ${item.payload.stoolQuality}, signos: ${sym}${
          item.payload.observation ? ` (${item.payload.observation})` : ''
        }`
      );
    }
  } else {
    lines.push('• Diario de bienestar: sin observaciones recientes registradas.');
  }

  lines.push(
    'Nota: Información complementaria aportada por el propietario para orientar la consulta; no sustituye valoración médica presencial.'
  );
  return lines.join('\n');
}

// =========================================================================
// 9. Default Owner Privacy Settings & JSON Portability (§6.20)
// =========================================================================

export function createDefaultOwnerPrivacySettings(ownerId: string): OwnerPrivacySettings {
  return {
    ownerId,
    language: 'es',
    unitSystem: 'metric',
    themePreference: 'system',
    allowClinicalTimelineShareDefault: true,
    allowLostAlertOnQr: true,
    allowUsageAnalytics: false,
    updatedAtIso: new Date().toISOString(),
  };
}

export interface UnifiedVaultFilterItem {
  id: string;
  source: 'zoovio_health' | 'zoovio_pet_vault';
  title: string;
  categoryLabel: string;
  date: string;
  expiresDate?: string;
  mimeType: string;
  fileName: string;
  fileSizeBytes?: number;
  storagePath?: string;
  fileDataUrl?: string;
  verificationLabel: string;
  petId: string;
  entryId?: string;
}

export function filterUnifiedVaultItems(
  items: UnifiedVaultFilterItem[],
  query: string,
  sourceFilter: 'all' | 'zoovio_health' | 'zoovio_pet_vault'
): UnifiedVaultFilterItem[] {
  const q = query.trim().toLocaleLowerCase('es');
  return items
    .filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.categoryLabel} ${item.fileName} ${item.verificationLabel}`.toLocaleLowerCase(
        'es'
      );
      return haystack.includes(q);
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
